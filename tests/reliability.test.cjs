const test = require('node:test');
const assert = require('node:assert/strict');
const load = (name) => require(process.env.CHAT_STREAM_TEST_MODULES + '/' + name);
const r = load('chat/reliability');
test('length and premature EOF need recovery', () => {
  assert.equal(r.isComplete('length', true), false);
  assert.equal(r.isComplete(null, false), false);
  assert.equal(r.isComplete(null, true), true);
  assert.equal(r.isComplete('stop', false), true);
});
test('only cited passage IDs get cards', () => {
  const c = [{ chunkId: '1' }, { chunkId: '2' }];
  assert.deepEqual(r.citedPassages('Fact [Passage: 2] [Passage: 9]', c), [c[1]]);
  assert.deepEqual(r.citedPassages('unsupported', c), []);
});
test('failed models move behind healthy fallbacks', () => {
  r.observeModel('a', 300, false);
  assert.deepEqual(r.rankModels(['a', 'b', 'a']), ['b', 'a']);
  assert.ok(r.retrievalDepth('compare chapters') > r.retrievalDepth('define velocity'));
});
test('guest trial counts through 20 to zero without resetting', () => {
  const store = new Map();
  global.window = {};
  global.localStorage = { getItem: (k) => store.get(k), setItem: (k, v) => store.set(k, v) };
  try {
    const credits = load('credits');
    for (let i = 49; i >= 0; i--) assert.equal(credits.spendGuestCredit(), i);
  } finally {
    delete global.window;
    delete global.localStorage;
  }
});
const w = load('chat/studyWorkflow');
test('multi-part study workflow surfaces missing sections and unknown sources', async () => {
  const plan = await w.runStudyWorkflow(
    'Create a quiz and flashcards',
    async () => [],
    async () => [{ url: 'https://example.com/' }]
  );
  const notes = w.verifyStudyAnswer('## Quiz\n[Web: 1] [Web: 2]', plan);
  assert.match(notes, /Flashcards/);
  assert.match(notes, /example.com/);
  assert.match(notes, /Unrecognized/);
});
test('search failure does not invent sources', async () => {
  const plan = await w.runStudyWorkflow(
    'test',
    async () => [],
    async () => {
      throw Error();
    }
  );
  assert.equal(plan.sources.length, 0);
  assert.match(plan.instructions, /could not be verified/);
});
test('review queue uses persisted recall and due dates', () => {
  const queue = w.revisionQueue(
    [
      {
        deck_id: 'a',
        card_ratings: {
          a: { rating: 'again', reviewedAt: '2026-01-01' },
          b: { rating: 'easy', reviewedAt: '2026-01-01' },
        },
      },
    ],
    [{ id: 'a', title: 'Math' }],
    Date.parse('2026-01-02')
  );
  assert.deepEqual(queue, [{ title: 'Math', due: 1, weak: 1 }]);
});
test('web results are deduplicated and restricted to HTTPS', async (t) => {
  t.mock.method(global, 'fetch', async () =>
    Response.json({
      web: {
        results: ['https://example.org', 'https://example.org', 'http://invalid.com'].map(
          (url) => ({ title: 'Source', description: '<b>Example</b>', url })
        ),
      },
    })
  );
  const rows = await w.research('topic', 'fixture', new AbortController().signal);
  assert.deepEqual(rows, [{ url: 'https://example.org/', title: 'Source', excerpt: 'Example' }]);
});
