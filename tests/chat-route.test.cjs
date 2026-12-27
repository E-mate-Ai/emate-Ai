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
