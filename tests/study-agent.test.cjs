const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load-typescript.cjs');
const { planRequest, validPack } = load({}, '@/lib/study-agent/plan');
const { executePlan, matchEvidence } = load({}, '@/lib/study-agent/execute');
const pack = {
  title: 'Physics',
  answer: 'Light travels through vacuum.',
  cards: [{ front: '=2+2', back: '4' }],
  questions: [
    {
      question: 'Double two?',
      options: ['3', '4', '5', '6'],
      correctAnswer: 1,
      explanation: 'Two plus two is four.',
    },
  ],
  days: ['Review optics', 'Practice'],
};
const plan = planRequest('Create 1 flashcard, 1 quiz and a 2-day study plan as PDF and DOCX');
const fixture = {
  ...pack,
  formats: ['md', 'pdf', 'pptx', 'docx', 'csv', 'xls'],
  review: 'Unverified draft.',
  sources: [],
};
const options = {
  plan,
  prompt: 'Physics',
  context: [],
  models: ['paid', 'primary:free', 'review:free', 'backup:free'],
  evidence: [],
  headers: {},
  signal: new AbortController().signal,
  remaining: () => 40000,
  status: async () => {},
};
function mock(t, values) {
  const calls = [];
  t.mock.method(global, 'fetch', async (url, opts) => {
    const model = JSON.parse(opts.body).model;
    calls.push(model);
    const next = values.shift();
    if (!next) return new Response(null, { status: 429 });
    return Response.json({
      model,
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(next) } }],
    });
  });
  return calls;
}
test('only coordinated requests or explicit commands enter the agent', () => {
  assert.equal(planRequest('Create flashcards on orbit'), null);
  assert.equal(planRequest('How do I create a quiz and flashcards?'), null);
  assert.equal(planRequest('Create a quiz from this PDF'), null);
  assert.equal(planRequest('/verify check my last answer').verifyOnly, true);
  assert.deepEqual(plan, {
    verifyOnly: false,
    cards: 1,
    questions: 1,
    days: 2,
    formats: ['pdf', 'docx'],
  });
  assert.ok(validPack(pack, plan));
  assert.ok(!validPack({ ...pack, questions: [{ ...pack.questions[0], correctAnswer: 4 }] }, plan));
  assert.ok(!validPack({ ...pack, cards: [...pack.cards, ...pack.cards] }));
});
test('retries malformed work, revises a wrong answer, then checks again', async (t) => {
  const calls = mock(t, [
    {},
    pack,
    { verdict: 'revise', corrected: { ...pack, answer: 'Corrected.' } },
    { verdict: 'pass' },
  ]);
  const result = await executePlan(options);
  assert.equal(result.answer, 'Corrected.');
  assert.match(result.review, /Corrected/);
  assert.equal(calls.length, 4);
  assert.ok(calls.every((x) => x.endsWith(':free')));
  assert.notEqual(calls[2], calls[3]);
});
test('unresolved contradictions block generated files', async (t) => {
  mock(t, [pack, { verdict: 'revise' }]);
  const result = await executePlan(options);
  assert.deepEqual(result.formats, []);
  assert.deepEqual(result.questions, []);
});
test('evidence must match an actual source, not just a model verdict', async (t) => {
  const evidence = [{ source: 'Example', text: pack.answer }];
  mock(t, [pack, { verdict: 'pass', quotes: [{ id: 1, quote: 'This is invented.' }] }]);
  const result = await executePlan({ ...options, evidence });
  assert.equal(result.sources.length, 0);
  assert.match(result.review, /Unconfirmed/);
  assert.equal(matchEvidence(evidence, [{ id: 1, quote: pack.answer }]).length, 1);
});
test('cancellation and deadline prevent new work', async (t) => {
  const calls = mock(t, []);
  await assert.rejects(executePlan({ ...options, signal: AbortSignal.abort() }));
  await assert.rejects(executePlan({ ...options, remaining: () => 0 }));
  assert.equal(calls.length, 0);
});
test('real file outputs can be opened, including Office archives and PDF', async (t) => {
  const { makeFile } = load({}, '@/lib/study-agent/files');
  const { POST } = load({}, '@/app/api/export-document/route');
  t.mock.method(global, 'fetch', async (path, opts) =>
    POST(new Request('http://localhost' + path, opts))
  );
  const { PDFDocument } = require('pdf-lib');
  const pdf = await makeFile(fixture, 'pdf');
  assert.ok((await PDFDocument.load(await pdf.arrayBuffer())).getPageCount() > 0);
  const zip = require('jszip');
  for (const [format, entry] of [
    ['docx', 'word/document.xml'],
    ['pptx', 'ppt/slides/slide2.xml'],
  ]) {
    const blob = await makeFile(fixture, format);
    const archive = await zip.loadAsync(await blob.arrayBuffer());
    assert.match(await archive.file(entry).async('string'), /Light travels/);
  }
  assert.match(await (await makeFile(fixture, 'csv')).text(), /"'=2\+2"/);
  assert.match(await (await makeFile(fixture, 'xls')).text(), /Workbook/);
  assert.match(await (await makeFile(fixture, 'md')).text(), /Answer key/);
});
test('materials persist in Library, quiz, Flashcards and Planner without replacing an existing plan', async (t) => {
  const store = new Map();
  global.indexedDB = require('fake-indexeddb').indexedDB;
  global.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };
  global.window = { localStorage: global.localStorage, dispatchEvent: () => true };
  t.after(() => {
    delete global.window;
    delete global.indexedDB;
    delete global.localStorage;
  });
  t.mock.method(global, 'fetch', async () => new Response(null, { status: 401 }));
  const { materialize } = load({}, '@/lib/study-agent/materialize');
  const controller = new AbortController();
  const make = (id) =>
    materialize({ ...fixture, formats: ['md', 'csv'] }, id, 'Physics', controller.signal);
  const result = await make('m1');
  assert.equal(result.studyFiles.length, 2);
  assert.equal(result.quiz.questions.length, 1);
  assert.equal(result.flashcardDeck.cards.length, 1);
  assert.equal(JSON.parse(store.get('nk-library-items')).length, 2);
  const original = store.get('emate-study-plan');
  assert.equal(JSON.parse(original).structured.weeklyRoadmap.length, 2);
  const next = await make('m2');
  assert.equal(store.get('emate-study-plan'), original);
  assert.match(next.studyNotice, /kept/);
  controller.abort();
  assert.deepEqual(await make('m3'), {});
});
test('quiz history prioritizes recent misses within subject and deduplicates persisted turns', () => {
  const { quizPriorities } = load({}, '@/lib/study-agent/learning');
  const turn = {
    quiz: {
      id: 'a',
      subject: 'Physics',
      questions: [{ id: 'a1', topicTag: 'Optics', correctAnswer: 2 }],
    },
    quizSubmission: { quizId: 'a', answers: { a1: 1 } },
  };
  assert.deepEqual(quizPriorities([[turn], [turn]], ['physics']), [
    { topic: 'Optics', missed: 1, attempts: 1 },
  ]);
  assert.deepEqual(quizPriorities([[turn]], ['chemistry']), []);
});
test('a real chat route emits one validated study event and consumes one guest turn', async (t) => {
  process.env.OPENROUTER_SERVER_FREE_KEY = 'fixture';
  process.env.EMATE_GUEST_LEDGER = 'true';
  const settled = [];
  const { POST } = load({
    '@/lib/adminSettings': { getAdminSettings: async () => ({ flags: [], modelConfig: {} }) },
    '@/lib/supabase/server': {
      createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
    },
    '@/lib/chat/guestUsage': {
      reserveGuestChat: async () => ({
        remaining: 2,
        headers: {},
        settle: async (success) => settled.push(success),
      }),
    },
    '@/lib/tools': { toolRegistry: { execute: async () => ({ success: true, data: [] }) } },
    '@/lib/visionIntegration': {},
    '@/lib/multimodal/orchestrator': { classifyTask: () => ({ taskType: 'general_chat' }) },
    '@/lib/neural-brain': { orchestrateNeuralBrain: () => ({ analysis: {}, directive: '' }) },
    '@/lib/openrouter': {},
  });
  const calls = mock(t, [pack, { verdict: 'pass' }]);
  const response = await POST(
    new Request('http://localhost/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        agentRun: true,
        isGeneralChat: true,
        messages: [
          {
            role: 'user',
            content: 'Create 1 flashcard, 1 quiz and a 2-day study plan as PDF and DOCX',
          },
        ],
      }),
    })
  );
  const text = await response.text();
  const { parseChatStreamEvent } = load({}, '@/lib/chat/streamProtocol');
  const events = text
    .split('\n')
    .filter((l) => l.startsWith('data: '))
    .map((l) => parseChatStreamEvent(l.slice(6)))
    .filter(Boolean);
  assert.equal(events.filter((e) => e.type === 'study_pack').length, 1, text);
  assert.match(events.find((e) => e.type === 'content').text, /Day 2/);
  assert.equal(calls.length, 2);
  assert.deepEqual(settled, [true]);
});

test('a large deck is split across generations and reviewed as one output', async (t) => {
  const cards = Array.from({ length: 13 }, (_, i) => ({ front: 'Card ' + i, back: String(i) }));
  const calls = mock(t, [
    { ...pack, cards: cards.slice(0, 12) },
    { ...pack, cards: cards.slice(12), days: [], questions: [] },
    { verdict: 'pass' },
  ]);
  const result = await executePlan({ ...options, plan: { ...plan, cards: 13 } });
  assert.equal(result.cards.length, 13);
  assert.equal(result.questions.length, 1);
  assert.equal(calls.length, 3);
});
test('a reviewer outage labels the output and never claims verification', async (t) => {
  mock(t, [pack]);
  const result = await executePlan(options);
  assert.match(result.review, /Unverified/);
});
test('bad event shapes and unsupported formats cannot trigger an export', () => {
  const { parseChatStreamEvent } = load({}, '@/lib/chat/streamProtocol');
  for (const result of [
    null,
    { ...fixture, formats: ['exe'] },
    { ...fixture, questions: [{ ...pack.questions[0], options: ['a', 'a', 'c', 'd'] }] },
  ]) {
    assert.equal(parseChatStreamEvent(JSON.stringify({ type: 'study_pack', result })), null);
  }
});
test('failed Office export falls back to a readable file, deletion clears stored data', async (t) => {
  const store = new Map();
  global.indexedDB = new (require('fake-indexeddb').IDBFactory)();
  Object.defineProperty(global, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
  });
  global.window = { localStorage: global.localStorage, dispatchEvent: () => true };
  t.after(() => {
    delete global.window;
    delete global.indexedDB;
    delete global.localStorage;
  });
  t.mock.method(global, 'fetch', async () => new Response('unavailable', { status: 503 }));
  const { saveFiles } = load({}, '@/lib/study-agent/materialize');
  const { files, notices } = await saveFiles(
    { ...fixture, formats: ['pptx'] },
    'fallback',
    new AbortController().signal
  );
  assert.match(notices.join(' '), /PPTX/);
  assert.equal(files[0].name, 'Physics.md');
  const { removeFile, downloadStored } = load({}, '@/lib/study-agent/fileStore');
  await removeFile(files[0].id);
  await assert.rejects(downloadStored(files[0]), /unavailable/);
});

test('quiz routing separates learning questions from quiz generation', () => {
  const { isQuizRequest, cleanQuizTopic } = load({}, '@/app/ai-topper-chat/components/quizIntent');
  assert.equal(isQuizRequest('How do I create a quiz in Python?'), false);
  assert.equal(isQuizRequest('Quiz me on photosynthesis'), true);
  assert.equal(isQuizRequest('Summarize photosynthesis'), false);
  assert.equal(cleanQuizTopic('/quiz on linear algebra'), 'linear algebra');
});

test('image directives override defaults and stay out of the model prompt', () => {
  const { getImageRequestOptions } = load({}, '@/app/ai-topper-chat/components/imageRequest');
  assert.deepEqual(getImageRequestOptions('portrait --ar 4:3 --resolution=2k'), {
    prompt: 'portrait',
    aspectRatio: '4:3',
    resolution: '2K',
  });
  assert.equal(getImageRequestOptions('blue sky', '5:4').aspectRatio, '5:4');
  assert.equal(getImageRequestOptions('phone wallpaper').aspectRatio, '9:16');
});

test('model connection accepts only same-origin success messages with a key', () => {
  const { readOpenRouterKey } = load({}, '@/lib/openRouterMessage');
  const origin = 'http://localhost:41291';
  const data = { type: 'OPENROUTER_AUTH_SUCCESS', key: 'fixture-key' };
  assert.equal(readOpenRouterKey({ origin, data }, origin), data.key);
  assert.equal(readOpenRouterKey({ origin: 'https://example.invalid', data }, origin), null);
  for (const key of [null, {}, '', '  ']) {
    assert.equal(readOpenRouterKey({ origin, data: { ...data, key } }, origin), null);
  }
});

test('model callback keeps credentials and return navigation on the app origin', async (t) => {
  const { GET } = load({}, '@/app/api/auth/openrouter/callback/route');
  const { NextRequest } = require('next/server');
  t.mock.method(global, 'fetch', async () => Response.json({ key: 'fixture-key' }));
  for (const [page, expected] of [
    ['/ai-study-planner', '/ai-study-planner'],
    ['https://example.invalid/', '/ai-topper-chat'],
    ['//example.invalid/', '/ai-topper-chat'],
  ]) {
    const req = new NextRequest('https://app.invalid/api/auth/openrouter/callback?code=fixture');
    req.cookies.set('openrouter_verifier', 'test');
    req.cookies.set('last_visited_page', encodeURIComponent(page));
    const res = await GET(req);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const html = await res.text();
    assert.ok(html.includes(JSON.stringify({ key: 'fixture-key', lastPage: expected })));
    assert.ok(html.includes('window.location.origin'));
    assert.ok(!html.includes('example.invalid'));
  }
});
