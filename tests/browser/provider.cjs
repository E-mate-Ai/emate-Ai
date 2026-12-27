const orig = global.fetch;
global.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (url.startsWith('http://127.0.0.1:54321/rest/v1/rpc/match_document_chunks')) {
    return Response.json([]);
  }
  if (url.startsWith('https://openrouter.ai/api/v1/chat/completions')) {
    const body = init?.body ? JSON.parse(init.body) : await input.json();
    const reviewing = body.messages[0].content?.includes?.('Independently solve');
    const verify = body.messages.at(-1).content?.includes?.('Evaluate the claim');
    const value = reviewing
      ? { verdict: 'pass', quotes: [] }
      : {
          title: 'Optics',
          answer: verify ? 'This answer was checked.' : 'Light travels in a vacuum.',
          cards: verify ? [] : [{ front: 'Name the unit of frequency.', back: 'Hertz' }],
          questions: verify
            ? []
            : [
                {
                  question: 'Which is a wave?',
                  options: ['Light', 'Dust', 'Sand', 'Stone'],
                  correctAnswer: 0,
                  explanation: 'Light is an electromagnetic wave.',
                },
              ],
          days: verify ? [] : ['Practice lenses', 'Review reflection'],
        };
    console.log('Fixture model', body.model, reviewing ? 'review' : 'generate');
    return Response.json({
      model: body.model,
      choices: [{ message: { content: JSON.stringify(value) }, finish_reason: 'stop' }],
    });
  }
  if (url.startsWith('http://127.0.0.1:41291') || url.startsWith('http://localhost:41291'))
    return orig(input, init);
  return new Response('{}', { status: 503 });
};
