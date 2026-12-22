import { openRouterCompletion, type OpenRouterError } from '@/lib/openrouter';
import {
  IMAGE_ANALYSIS_SYSTEM_PROMPT,
  VISION_FALLBACK_MODELS,
  buildImageAnalysisUserPrompt,
  discoverLiveVisionModels,
} from '@/lib/visionIntegration';

export const dynamic = 'force-dynamic';

/** Parse a specific cookie value from a raw Cookie header string */
function getCookie(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const match = cookieHeader.split(';').find((c) => c.trim().startsWith(`${name}=`));
  return match ? decodeURIComponent(match.trim().slice(name.length + 1)) : undefined;
}

export async function POST(req: Request) {
  try {
    const { imageDataUrl, prompt } = await req.json().catch(() => ({}));

    // Validate inputs
    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
      return new Response(
        JSON.stringify({ error: 'Image data URL is required.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (!prompt || typeof prompt !== 'string') {
      return new Response(
        JSON.stringify({ error: 'A prompt is required to explain the image.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const cookieHeader = req.headers.get('cookie');
    const userKey = getCookie(cookieHeader, 'user_openrouter_key');
    const apiKey =
      userKey || process.env.OPENROUTER_SERVER_FREE_KEY || process.env.OPENROUTER_API_KEY;

    if (!apiKey || apiKey === 'your-openrouter-api-key-here') {
      return new Response(
        JSON.stringify({
          error: 'OpenRouter API key is missing.',
          code: 'no_api_key',
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const messages = [
      {
        role: 'system' as const,
        content: IMAGE_ANALYSIS_SYSTEM_PROMPT,
      },
      {
        role: 'user' as const,
        content: [
          {
            type: 'text',
            text: buildImageAnalysisUserPrompt(prompt, 1),
          },
          {
            type: 'image_url',
            image_url: {
              url: imageDataUrl, // Accepts base64 data URIs or HTTPS URLs
            },
          },
        ],
      },
    ];

    const liveVisionModels = await discoverLiveVisionModels(apiKey, VISION_FALLBACK_MODELS);
    const visionCascade = [...VISION_FALLBACK_MODELS, ...liveVisionModels].filter(
      (id, idx, arr) => id && !id.startsWith('~') && arr.indexOf(id) === idx
    );

    let response: Record<string, unknown> | null = null;
    let modelUsed = visionCascade[0];
    let lastError: OpenRouterError | null = null;

    for (const candidate of visionCascade) {
      try {
        response = await openRouterCompletion(apiKey, {
          model: candidate,
          fallbackModels: [],
          messages,
          temperature: 0.2,
          max_tokens: 1800,
        });
        modelUsed = candidate;
        break;
      } catch (err) {
        const oe = err as OpenRouterError;
        lastError = oe;
        if (oe.status === 401) throw oe;
      }
    }

    if (!response) {
      throw lastError || new Error('No vision-capable model is currently available to analyze this image.');
    }

    const choices = response?.choices as Array<{ message?: { content?: unknown } }> | undefined;
    const explanation = choices?.[0]?.message?.content;

    if (!explanation) {
      return new Response(
        JSON.stringify({ error: 'No explanation generated from image.' }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        model: modelUsed,
        explanation:
          typeof explanation === 'string'
            ? explanation
            : Array.isArray(explanation)
              ? explanation
                  .filter((p: any) => p.type === 'text')
                  .map((p: any) => p.text)
                  .join('')
              : String(explanation),
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    const oe = err as OpenRouterError;
    const status = oe?.status || 500;
    const message =
      oe?.message ||
      (err?.message as string) ||
      'Failed to explain image. Try again later.';

    console.error('[explain-image] Error:', {
      status,
      message,
      raw: (err as any)?.raw,
    });

    return new Response(
      JSON.stringify({ error: message }),
      { status, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
