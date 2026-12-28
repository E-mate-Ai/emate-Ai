const test = require('node:test');
const assert = require('node:assert/strict');
const route = require('./load-typescript.cjs');
test('chat request reserves a guest turn, recovers truncated output and settles once', async (t) => {
  process.env.EMATE_GUEST_LEDGER = 'true';
  process.env.OPENROUTER_SERVER_FREE_KEY = 'fixture';
  const settled = [];
  let remaining = 3;
  let upstream = 0;
  const { POST: handler } = route({
    '@/lib/adminSettings': { getAdminSettings: async () => ({ flags: [], modelConfig: {} }) },
    '@/lib/supabase/server': {
      createClient: async () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }),
    },
    '@/lib/chat/guestUsage': {
      reserveGuestChat: async () => ({
        remaining,
        headers: { 'X-Guest-Remaining': String(remaining) },
        settle: async (ok) => settled.push(ok),
      }),
    },
    '@/lib/tools': { toolRegistry: { execute: async () => ({ success: true, data: [] }) } },
    '@/lib/visionIntegration': {},
    '@/lib/multimodal/orchestrator': { classifyTask: () => ({ taskType: 'general_chat' }) },
    '@/lib/neural-brain': { orchestrateNeuralBrain: () => ({ analysis: {}, directive: '' }) },
    '@/lib/openrouter': {
      openRouterCompletionStream: async () => {
        upstream++;
        return new Response(
          'data: ' +
            JSON.stringify({
              choices: [
                {
                  delta: { content: upstream === 1 ? 'A complete' : '## Quiz\nQuestion one' },
                  finish_reason: upstream === 1 ? 'length' : 'stop',
                },
              ],
            }) +
            '\n\ndata: [DONE]\n\n'
        );
      },
    },
  });
  t.mock.method(global, 'fetch', async (url) =>
    String(url).endsWith('/models')
      ? Response.json({ data: [] })
      : Response.json({
          choices: [
            {
              message: { content: upstream === 1 ? 'answer.' : '## Flashcards\nCard one' },
              finish_reason: 'stop',
            },
          ],
        })
  );
  const ask = (content = 'Hello there') =>
    handler(
      new Request('http://localhost/api/chat', {
        method: 'POST',
        body: JSON.stringify({
          isGeneralChat: true,
          messages: [{ role: 'user', content }],
        }),
      })
    );
  const res = await ask();
  const body = await res.text();
  assert.equal(res.status, 200, body);
  assert.match(body, /A complete/);
  assert.match(body, /answer\./);
  assert.deepEqual(settled, [true]);
  process.env.EMATE_STUDY_REPAIR = 'true';
  const repaired = await (await ask('Create a quiz and flashcards')).text();
  assert.match(repaired, /Flashcards/);
  assert.match(repaired, /Card one/);
  assert.deepEqual(settled, [true, true]);
  remaining = -1;
  assert.equal((await ask()).status, 402);
  assert.equal(upstream, 2);
});
test('mixed-provider retrieval discards incompatible document vectors', async () => {
  const { searchSimilarChunks } = route(
    { '@/lib/supabase/server': {} },
    '@/lib/retrieval/vectorSearch'
  );
  const rows = ['local_fallback', 'gemini'].map((provider) => ({
    id: provider,
    metadata: { embeddingProvider: provider },
    similarity: 0.9,
  }));
  const result = await searchSimilarChunks({
    queryEmbedding: Array(768).fill(0),
    provider: 'gemini',
    supabaseClient: { rpc: async () => ({ data: rows }) },
  });
  assert.deepEqual(
    result.map((r) => r.id),
    ['gemini']
  );
});
test('temporary and notebook ingestion extract the same text', async () => {
  const { readDocument } = route({}, '@/lib/ingestion/readDocument');
  const args = {
    fileName: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('A long example about gravity and acceleration. '.repeat(100)),
  };
  const temporary = await readDocument(args, false);
  const notebook = await readDocument(args, true);
  assert.equal(temporary.parsedDoc.extractedText, notebook.parsedDoc.extractedText);
  assert.equal(temporary.chunkResult, undefined);
  assert.ok(notebook.chunkResult.chunks.length);
});

test('model catalog includes publisher logos for curated, live and offline models', async (t) => {
  const { GET } = route(
    {
      '@/lib/adminSettings': {
        getAdminSettings: async () => ({
          flags: [],
          modelConfig: {
            enabledModelIds: ['emate', 'google/gemma-4-31b-it:free', 'new-brand/example:free'],
          },
        }),
      },
    },
    '@/app/api/models/route'
  );
  const upstream = t.mock.method(global, 'fetch', async () =>
    Response.json({
      data: [
        { id: 'google/gemma-4-31b-it:free', pricing: { prompt: '0', completion: '0' } },
        {
          id: 'new-brand/example:free',
          name: 'Example',
          pricing: { prompt: '0', completion: '0' },
        },
      ],
    })
  );
  const logos = async () =>
    Object.fromEntries((await (await GET()).json()).models.map((m) => [m.id, m.logoUrl]));
  const live = await logos();
  assert.equal(live.emate, '/asset/images/e.svg');
  assert.equal(
    live['google/gemma-4-31b-it:free'],
    'https://openrouter.ai/images/icons/brands/google.svg'
  );
  assert.equal(
    live['new-brand/example:free'],
    'https://openrouter.ai/images/icons/brands/new-brand.svg'
  );
  upstream.mock.mockImplementation(async () => {
    throw new Error('offline');
  });
  const offline = await logos();
  assert.equal(offline['google/gemma-4-31b-it:free'], live['google/gemma-4-31b-it:free']);
});

test('live model refresh removes retired or paid models and honors visibility controls', async (t) => {
  const { GET } = route(
    {
      '@/lib/adminSettings': {
        getAdminSettings: async () => ({ flags: [], modelConfig: { enabledModelIds: [] } }),
      },
    },
    '@/app/api/runtime-config/route'
  );
  const pricing = { prompt: '0', completion: '0' };
  const first = { id: '~brand/latest:free', name: 'Latest', pricing };
  let data = [
    first,
    first,
    { id: 'cost/request', pricing: { ...pricing, request: '0.1' } },
    { id: 'cost/fake:free', pricing: { ...pricing, completion: '1' } },
    { id: 'audio/only', pricing, architecture: { output_modalities: ['audio'] } },
    { id: 'brand/experimental:free', pricing },
    { id: 'bad/incomplete:free' },
  ];
  t.mock.method(global, 'fetch', async (url) =>
    url.endsWith('/models')
      ? Response.json({ data })
      : Response.json({
          data: [{ slug: 'brand', icon: { url: '/images/icons/brands/brand.svg?v=2' } }],
        })
  );
  const list = async () => (await (await GET()).json()).modelConfig.models;
  const initial = await list();
  assert.deepEqual(
    initial.map((m) => m.id),
    ['emate', first.id]
  );
  assert.equal(initial[1].logoUrl, 'https://openrouter.ai/images/icons/brands/brand.svg?v=2');
  data = [{ id: 'brand/next', name: 'New', pricing }];
  assert.deepEqual(
    (await list()).map((m) => m.id),
    ['emate', 'brand/next']
  );
});

test('default model lists discover new publishers while custom allowlists remain restricted', () => {
  const { enabledModels, parseFreeModels } = route({}, '@/lib/freeModelCatalog');
  const { ALL_FREE_MODELS } = route({}, '@/lib/modelConfig');
  const catalog = parseFreeModels(
    ['a/one', 'b/two'].map((id) => ({ id, name: 'Same', pricing: { prompt: 0, completion: 0 } }))
  );
  assert.equal(new Set(catalog.map((m) => m.name)).size, 3);
  assert.equal(
    enabledModels(catalog, { enabledModelIds: ALL_FREE_MODELS.map((m) => m.id) }).length,
    3
  );
  assert.deepEqual(
    enabledModels(catalog, { enabledModelIds: ['b/two'] }).map((m) => m.id),
    ['emate', 'b/two']
  );
});
