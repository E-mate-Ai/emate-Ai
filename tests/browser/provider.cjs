const orig = global.fetch;
global.fetch = async (input, init) => {
  const url = String(input?.url || input);
  if (url.startsWith('http://127.0.0.1:54321/rest/v1/rpc/match_document_chunks')) {
    return Response.json([]);
  }
  if (url === 'https://openrouter.ai/api/v1/models') {
    return Response.json({
      data: [
        {
          id: 'sample/new:free',
          name: 'Sample New (free)',
          pricing: { prompt: '0', completion: '0' },
        },
        {
          id: 'sample/paid',
          name: 'Sample Paid',
          pricing: { prompt: '0', completion: '0', request: '0.1' },
        },
      ],
    });
  }
  if (url === 'https://openrouter.ai/api/frontend/v1/all-providers') {
    return Response.json({
      data: [{ slug: 'sample', icon: { url: '/images/icons/brands/sample.svg' } }],
    });
  }
  if (url.startsWith('https://openrouter.ai/api/v1/chat/completions')) {
    const body = init?.body ? JSON.parse(init.body) : await input.json();
    const parts = body.messages.at(-1).content;
    const extracted = JSON.stringify(parts);
    const documentAnswer =
      body.model === 'sample/new:free' && extracted.includes('Catalog fixture')
        ? 'New model reached.'
        : /Optical science notes/i.test(extracted)
          ? extracted.includes('Prism reference 817')
            ? 'PDF text verified.'
            : 'Scanned PDF verified.'
          : extracted.includes('Optics marker 462') && extracted.includes('Refraction note 394')
            ? 'Word and text verified.'
            : null;
    if (
      documentAnswer ||
      (Array.isArray(parts) &&
        parts.some(
          (part) => part.type === 'image_url' && part.image_url.url.startsWith('data:image/')
        ) &&
        parts.some(
          (part) => part.type === 'text' && part.text.includes('Analyze the attached image')
        ))
    ) {
      const frame = {
        choices: [
          {
            delta: { content: documentAnswer || 'Image received by the vision fixture.' },
            finish_reason: 'stop',
          },
        ],
      };
      return new Response('data: ' + JSON.stringify(frame) + '\n\ndata: [DONE]\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }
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
