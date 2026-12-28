import { getFreeModels, visibleModels, isFreeChatModel } from '@/lib/freeModelCatalog';
import { quizPriorities } from '@/lib/study-agent/learning';
import { planRequest, markdown } from '@/lib/study-agent/plan';
import { executePlan } from '@/lib/study-agent/execute';
import {
  runStudyWorkflow,
  research,
  verifyStudyAnswer,
  missingSections,
} from '@/lib/chat/studyWorkflow';
import { loadRevisionQueue } from '@/lib/chat/revisionMemory';
import {
  isComplete,
  retrievalDepth,
  rankModels,
  observeModel,
  citedPassages,
} from '@/lib/chat/reliability';
import { reserveGuestChat } from '@/lib/chat/guestUsage';
import { openRouterCompletionStream, type OpenRouterError } from '@/lib/openrouter';
import { getFreeModelCascade } from '@/lib/modelConfig';
import { getAdminSettings } from '@/lib/adminSettings';
import { createClient as createSupabaseServer } from '@/lib/supabase/server';
import { toolRegistry, evaluateRetrievalConfidence } from '@/lib/tools';
import { buildChatPrompt } from '@/lib/prompts';
import { buildRecurringUserPatternContext, sanitizeUserPatternContext } from '@/lib/chatMemory';
import { classifyTask } from '@/lib/multimodal/orchestrator';
import { getModelMetadata, resolveModelForTask } from '@/lib/multimodal/registry';
import { resolveSkillForRequest } from '@/lib/agent-skills/registry';
import { executeSkillTool } from '@/lib/agent-skills/tools';
import { resolveOpenRouterKey } from '@/lib/agent-skills/openrouter-key';
import { isSkillPermitted, type SkillPermissionPreferences } from '@/lib/agent-skills/core';
import {
  couldBeInternalModelOutputPrefix,
  isInternalModelOutputPrefix,
  stripLeadingSafetyMetadata,
} from '@/lib/chat/streamProtocol';
import {
  IMAGE_ANALYSIS_SYSTEM_PROMPT,
  VISION_FALLBACK_MODELS,
  buildImageAnalysisUserPrompt,
  discoverLiveVisionModels,
} from '@/lib/visionIntegration';
import { orchestrateNeuralBrain } from '@/lib/neural-brain';

const MAX_CHAT_RESPONSE_TOKENS = 4096;
// Low temperature keeps explanations consistent, factual, and referential across repeated queries.
const CHAT_TEMPERATURE = 0.2;

// Fastest free model — always works for guests using the server key with zero credits needed
const PRIMARY_MODEL = 'openrouter/free';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/** Parse a specific cookie value from a raw Cookie header string */
async function getLiveFreeFallbackModels(
  apiKey: string,
  excludedModels: string[],
  requireVision = false
): Promise<string[]> {
  try {
    const response = await fetch('https://openrouter.ai/api/v1/models', {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'HTTP-Referer':
          process.env.NEXT_PUBLIC_SITE_URL ||
          process.env.NEXT_PUBLIC_APP_URL ||
          'https://emate.live',
        'X-Title': 'e-Mate AI',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(6_000),
    });
    if (!response.ok) return [];

    const data = (await response.json()) as {
      data?: Array<{
        id?: string;
        context_length?: number;
        pricing?: { prompt?: string | null; completion?: string | null };
        architecture?: { input_modalities?: string[]; output_modalities?: string[] };
      }>;
    };
    const excluded = new Set(excludedModels);
    const bestFreeModels = (data.data || [])
      .filter((candidate) => {
        const inputModalities = candidate.architecture?.input_modalities;
        const outputModalities = candidate.architecture?.output_modalities;
        return Boolean(
          candidate.id &&
          !excluded.has(candidate.id) &&
          !candidate.id.startsWith('~') &&
          candidate.id !== 'openrouter/auto' &&
          isFreeChatModel(candidate) &&
          (!inputModalities ||
            (inputModalities.includes('text') &&
              (!requireVision || inputModalities.includes('image')))) &&
          (!outputModalities || outputModalities.includes('text'))
        );
      })
      .sort((a, b) => (b.context_length || 0) - (a.context_length || 0))
      .slice(0, 8);

    // Keep fallback selection deterministic (largest context first) for stable answers.
    return bestFreeModels.slice(0, 6).flatMap((candidate) => (candidate.id ? [candidate.id] : []));
  } catch {
    return [];
  }
}

function extractStreamText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) {
    if (content && typeof content === 'object' && 'text' in content) {
      const text = (content as { text?: unknown }).text;
      return typeof text === 'string' ? text : '';
    }
    return '';
  }

  return content
    .map((part) => {
      if (typeof part === 'string') return part;
      if (part && typeof part === 'object' && 'text' in part) {
        const text = (part as { text?: unknown }).text;
        return typeof text === 'string' ? text : '';
      }
      return '';
    })
    .join('');
}

export async function POST(req: Request) {
  try {
    const requestStartMs = Date.now();
    // Fetch runtime settings and authenticated user in parallel to cut pre-stream latency.
    const [runtimeSettings, authResult] = await Promise.all([
      getAdminSettings(),
      (async () => {
        try {
          const supabase = await createSupabaseServer();
          const {
            data: { user },
          } = await supabase.auth.getUser();
          return { supabase, userId: user?.id ?? null };
        } catch {
          return { supabase: null, userId: null };
        }
      })(),
    ]);

    const maintenanceMode = runtimeSettings.flags.find(
      (flag) => flag.id === 'maintenanceMode'
    )?.enabled;
    if (maintenanceMode) {
      return new Response(
        JSON.stringify({
          error: 'e-Mate is temporarily unavailable while maintenance is in progress.',
          code: 'maintenance_mode',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json', 'Retry-After': '300' } }
      );
    }

    const {
      messages,
      agentRun,
      mode,
      subject,
      unit,
      model,
      notebookContext,
      isGeneralChat,
      studyPlanContext,
      attachments,
      credits,
      userApiKey,
      userPatterns,
      chatId,
      skillPermissions,
    } = await req.json();

    // ── Extract authenticated user context from Supabase session ──────────
    const authenticatedSupabase = authResult.supabase;
    const authenticatedUserId = authResult.userId;

    // Signed-in users get a preference memory built from their own RLS-scoped
    // transcripts. Guests use only the locally derived profile sent by client.
    let learningGroups = [Array.isArray(messages) ? messages : []];
    let userPatternContext = sanitizeUserPatternContext(userPatterns);
    if (authenticatedSupabase && authenticatedUserId) {
      try {
        const { data: priorTranscripts, error } = await authenticatedSupabase
          .from('chat_transcripts')
          .select('id, messages')
          .eq('user_id', authenticatedUserId)
          .order('updated_at', { ascending: false })
          .limit(30);
        if (!error && priorTranscripts) {
          learningGroups = learningGroups.concat(priorTranscripts.map((row) => row.messages));
          userPatternContext = buildRecurringUserPatternContext(
            priorTranscripts.map((row) => ({
              id: row.id,
              messages: Array.isArray(row.messages) ? row.messages : [],
            })),
            typeof chatId === 'string' ? chatId : undefined
          );
        }
      } catch (error) {
        console.warn('[Chat memory] Could not load cross-chat preferences:', error);
      }
    }

    const serverKey = process.env.OPENROUTER_SERVER_FREE_KEY || process.env.OPENROUTER_API_KEY;
    const userKey = resolveOpenRouterKey({
      userApiKey,
      cookieHeader: req.headers.get('cookie'),
      authorizationHeader: req.headers.get('authorization'),
      xOpenRouterKey: req.headers.get('x-openrouter-key'),
    });
    const apiKey = userKey || serverKey;

    // No key at all — tell the user exactly what to do
    if (!apiKey || apiKey === 'your-openrouter-api-key-here') {
      const isLoggedIn = Boolean(authenticatedUserId);
      return new Response(
        JSON.stringify({
          error: isLoggedIn
            ? 'No OpenRouter API key configured. Please connect your OpenRouter account in Settings → API Key to start chatting.'
            : 'OpenRouter API key is missing. Please sign up and connect your OpenRouter account to unlock unlimited access.',
          code: 'no_api_key',
        }),
        { status: 402, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const isGuest = !userKey && !authenticatedUserId;

    const enforceTrial = isGuest && process.env.EMATE_GUEST_LEDGER === 'true';
    if (!enforceTrial && isGuest && typeof credits === 'number' && credits <= 0) {
      return new Response(
        JSON.stringify({
          error: 'Oops! No credits left. Sign up and connect your OpenRouter key to continue.',
          code: 'trial_exhausted',
        }),
        { status: 402, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Only accept explicit free selections from the server-verified catalog.
    const choice =
      typeof model === 'string' &&
      model.includes('/') &&
      runtimeSettings.modelConfig.modelSelectorEnabled !== false
        ? visibleModels(
            await getFreeModels(),
            runtimeSettings.modelConfig,
            runtimeSettings.flags.some((f) => f.id === 'experimentalAI' && f.enabled)
          ).find((m) => m.id === model)
        : undefined;
    const isUsingServerKey = !userKey;
    const activeEngine = runtimeSettings.modelConfig.activeEngineForEmate || PRIMARY_MODEL;

    // Auto (Task-Aware) model selection: classify prompt and pick the best capable model
    let selectedModel: string;
    if (choice) {
      selectedModel = choice.id;
    } else if (model === 'auto' || (isUsingServerKey && activeEngine === PRIMARY_MODEL)) {
      const lastUserText = (() => {
        const lastMsg = (messages as Array<{ role: string; content: unknown }>)
          .filter((m) => m.role === 'user')
          .pop();
        if (!lastMsg) return '';
        if (typeof lastMsg.content === 'string') return lastMsg.content;
        if (Array.isArray(lastMsg.content)) {
          return (lastMsg.content as Array<{ type?: string; text?: string }>)
            .filter((p) => p.type === 'text')
            .map((p) => p.text || '')
            .join(' ');
        }
        return '';
      })();
      const hasVisionAttachment =
        Array.isArray(attachments) &&
        (attachments as Array<{ mimeType?: string; fileName?: string }>).some(
          (att) =>
            att.mimeType?.startsWith('image/') ||
            /\.(png|jpe?g|webp|gif)$/i.test(att.fileName || '')
        );
      const { taskType } = classifyTask(lastUserText, attachments, undefined);
      const resolution = resolveModelForTask(undefined, taskType, hasVisionAttachment);
      selectedModel =
        isUsingServerKey && (!resolution.model.isFree || !resolution.model.id.endsWith(':free'))
          ? activeEngine
          : resolution.model.id;
    } else if (
      isGuest ||
      isUsingServerKey ||
      !model ||
      model === 'emate' ||
      String(model).startsWith('~')
    ) {
      selectedModel = activeEngine;
    } else {
      selectedModel = model;
    }

    // Capability compatibility: keep the selected model when it can process the
    // supplied image; if metadata explicitly says it cannot, use the configured
    // vision-capable OpenRouter route for this request.
    const requestAttachments = Array.isArray(attachments) ? attachments : [];

    // Extract text from any document attachments (PDF, DOCX, etc.) if not already present
    for (const att of requestAttachments) {
      if (!att.text?.trim() && typeof att.data === 'string') {
        const isImage =
          Boolean(att.mimeType?.startsWith('image/')) ||
          att.data.startsWith('data:image/') ||
          /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(att.fileName || '');
        if (!isImage) {
          try {
            const { readDocument } = await import('@/lib/ingestion/readDocument');
            const cleanBase64 = att.data.includes(',') ? att.data.split(',')[1] : att.data;
            const buffer = Buffer.from(cleanBase64, 'base64');
            if (buffer.length > 0) {
              const { parsedDoc: parsed } = await readDocument(
                {
                  buffer,
                  fileName: att.fileName || 'document.pdf',
                  mimeType: att.mimeType,
                },
                false
              );
              if (parsed?.extractedText) {
                att.text = parsed.extractedText;
              }
            }
          } catch (err) {
            console.warn(
              '[Chat] Could not extract text from document attachment:',
              att.fileName,
              err
            );
          }
          if (!att.text?.trim()) {
            return Response.json(
              {
                error:
                  'Could not read the attachment. Try a clearer scan (up to 10 scanned pages per PDF), searchable PDF, DOCX or plain text file.',
              },
              { status: 422 }
            );
          }
        }
      }
    }

    const containsImage = requestAttachments.some(
      (attachment) =>
        attachment?.mimeType?.startsWith('image/') ||
        /^data:image\//i.test(typeof attachment?.data === 'string' ? attachment.data : '')
    );
    const selectedMetadata = getModelMetadata(selectedModel);
    if (containsImage && selectedMetadata && !selectedMetadata.capabilities.supportsVisionInput) {
      selectedModel = resolveModelForTask(undefined, 'general_chat', true).model.id;
    }

    // ── Semantic RAG Retrieval & Re-ranking via Tool-Calling Layer ──────────
    const lastUserMessageObj = messages.filter((m) => m.role === 'user').pop();
    const lastUserMessage = lastUserMessageObj?.content || '';

    let retrievedChunks: import('@/lib/retrieval/topKRetrieval').TopKRetrievalResult['chunks'] = [];
    let isGroundingWeak = false;

    if (!isGeneralChat && lastUserMessage.trim().length > 3) {
      try {
        const retResult = await toolRegistry.execute<
          unknown,
          import('@/lib/retrieval/topKRetrieval').TopKRetrievalResult
        >('retrieval_tool', {
          query: lastUserMessage,
          k: retrievalDepth(lastUserMessage),
          filterSubject: subject,
          filterUserId: authenticatedUserId || undefined,
          similarityThreshold: 0.15,
        });
        if (retResult.success && retResult.data) {
          const guardrailEval = evaluateRetrievalConfidence(retResult.data);
          if (guardrailEval.isConfident) {
            retrievedChunks = retResult.data.chunks;
          } else {
            // Guardrail triggered: discard weakly relevant chunks and instruct ungrounded fallback
            retrievedChunks = [];
            // If the user provided attachments directly, grounding is not weak
            isGroundingWeak = requestAttachments.length === 0;
          }
        }
      } catch (err) {
        console.warn('[Chat RAG] Retrieval tool failed, proceeding with notebook context:', err);
      }
    }

    // ── Filter out failed/error assistant bubbles from history so the model
    // never treats a previous provider error as conversation context. ───────
    const isErrorBubble = (msg: { content?: unknown; role?: string }): boolean => {
      if (msg?.role !== 'assistant' || typeof msg?.content !== 'string') return false;
      const text = msg.content.trim().toLowerCase();
      return (
        text.startsWith('upstream model provider is currently experiencing issues') ||
        text.startsWith('selected model id ') ||
        text.startsWith('openrouter is temporarily unavailable') ||
        text.startsWith('no available model returned an answer') ||
        text.startsWith('the ai providers are temporarily busy') ||
        text.startsWith('the selected model is currently unavailable') ||
        text.startsWith('could not analyze this image right now') ||
        text.startsWith('the model response was interrupted') ||
        text.startsWith('the chat request failed') ||
        text.startsWith('invalid openrouter api key') ||
        text.startsWith('oops! no credits left') ||
        text.startsWith('network error reaching openrouter')
      );
    };

    const rawHistory = messages.slice(0, -1);
    const cleanedHistory: { role: 'user' | 'assistant'; content: string }[] = [];
    for (let idx = 0; idx < rawHistory.length; idx++) {
      const m = rawHistory[idx];
      if (isErrorBubble(m)) {
        // Drop the failed assistant turn (and keep the user turn only if it wasn't just a failed retry)
        continue;
      }
      if (typeof m?.content === 'string' && m.content.trim().length > 0) {
        cleanedHistory.push({ role: m.role, content: m.content });
      }
    }

    // ── Build Structured Prompt via Unified Harness Prompt Engine ───────────
    const chatPromptPayload = buildChatPrompt({
      subject,
      unit,
      mode: mode === 'sprint' ? 'sprint' : 'deep-dive',
      notebookContext,
      retrievedChunks,
      isGeneralChat,
      studyPlanContext: isGeneralChat ? undefined : studyPlanContext,
      isGroundingWeak,
      userPatternContext,
      historyMessages: cleanedHistory,
      currentUserMessage: lastUserMessage,
    });

    const requestText = typeof lastUserMessage === 'string' ? lastUserMessage : '';
    const studyRequest =
      agentRun === true || /^\/(agent|verify)\b/i.test(requestText)
        ? planRequest(requestText)
        : null;
    const matchedSkill = resolveSkillForRequest(requestText, requestAttachments);
    const permissionPreferences =
      skillPermissions && typeof skillPermissions === 'object'
        ? (skillPermissions as SkillPermissionPreferences)
        : undefined;
    let skillToolStatus: { toolName: string; success: boolean; error?: string } | null = null;
    let skillContext = '';
    let activeSkillName: string | null = null;
    let skillNotice: string | null = null;
    if (matchedSkill) {
      const modelMetadata = getModelMetadata(selectedModel);
      const suppliedDocumentText = requestAttachments
        .filter((attachment) => typeof attachment?.text === 'string')
        .map((attachment) => attachment.text)
        .join('\n\n');
      const estimatedContextTokens = Math.ceil(
        (
          chatPromptPayload.messages
            .map((message) => (typeof message.content === 'string' ? message.content : ''))
            .join('\n') +
          suppliedDocumentText +
          matchedSkill.instructions
        ).length / 4
      );
      const contextFits =
        !modelMetadata?.contextLength ||
        estimatedContextTokens + MAX_CHAT_RESPONSE_TOKENS + 512 < modelMetadata.contextLength;
      const modelCanUseSkill =
        isSkillPermitted(matchedSkill, permissionPreferences) &&
        contextFits &&
        (matchedSkill.id !== 'image-understanding' ||
          modelMetadata?.capabilities.supportsVisionInput === true) &&
        (!modelMetadata || modelMetadata.capabilities.supportsText);
      if (modelCanUseSkill) {
        activeSkillName = matchedSkill.name;
        skillContext = `\n\n<active_skill name="${matchedSkill.name}" license="${matchedSkill.license}">\n${matchedSkill.instructions}\n</active_skill>`;
        if (matchedSkill.id === 'document-analysis') {
          const document = requestAttachments
            .filter((attachment) => typeof attachment?.text === 'string')
            .map((attachment) => ({ fileName: attachment.fileName, text: attachment.text }))
            .slice(0, 5);
          if (document.length > 0) {
            const result = await executeSkillTool(
              'document_outline',
              {
                fileName: document.map((item) => item.fileName || 'Attached document').join(', '),
                text: document.map((item) => item.text).join('\n\n'),
              },
              {
                identity:
                  authenticatedUserId ||
                  `guest:${String(chatId || req.headers.get('x-session-id') || 'request').slice(0, 160)}`,
                chatId: String(chatId || req.headers.get('x-session-id') || 'request').slice(
                  0,
                  160
                ),
                skillId: 'document-analysis',
                permissionGranted:
                  isSkillPermitted(matchedSkill, permissionPreferences) &&
                  contextFits &&
                  requestText.length > 0,
              }
            );
            skillToolStatus = {
              toolName: result.toolName,
              success: result.success,
              error: result.error,
            };
            if (result.success) {
              const safeJson = JSON.stringify(result.data)
                .replace(/</g, '\\u003c')
                .replace(/>/g, '\\u003e')
                .replace(/&/g, '\\u0026');
              skillContext += `\n\n<validated_tool_output name="document_outline">\n${safeJson}\n</validated_tool_output>`;
            }
          }
        }
      } else if (matchedSkill.status === 'planned') {
        skillNotice =
          matchedSkill.id === 'web-research'
            ? 'Web research is not connected yet. Do not claim to browse or invent current sources.'
            : 'This capability is not available yet.';
        skillContext = `\n\n<skill_availability>\n${skillNotice}\n</skill_availability>`;
      } else if (!isSkillPermitted(matchedSkill, permissionPreferences)) {
        skillNotice = `${matchedSkill.name} is turned off in your skill settings.`;
      } else if (!contextFits) {
        skillNotice =
          'This document is too large for the selected model context. Try a smaller excerpt or a model with a larger context window.';
      } else if (matchedSkill.id === 'image-understanding') {
        skillNotice =
          'The selected model does not have verified image-input support for this request.';
      }
    }

    const webQuery = requestText.match(/^\s*\/web\s+(.+)/i)?.[1];
    const searchKey = process.env.BRAVE_SEARCH_API_KEY;
    const workflow = await runStudyWorkflow(
      requestText,
      async () => {
        if (
          (isGeneralChat && !studyRequest) ||
          !authenticatedUserId ||
          !authenticatedSupabase ||
          !/\b(revis\w*|review|weak\w*|study plan|practice)\b/i.test(requestText)
        )
          return [];
        return loadRevisionQueue(
          authenticatedSupabase,
          authenticatedUserId,
          subject ? [subject] : undefined
        );
      },
      webQuery &&
        searchKey &&
        activeSkillName &&
        matchedSkill?.id === 'web-research' &&
        !requestAttachments.length
        ? () => research(webQuery, searchKey, req.signal)
        : undefined,
      Boolean(studyRequest)
    );
    if (activeSkillName && matchedSkill?.id === 'web-research' && !workflow.sources.length) {
      skillNotice = webQuery
        ? 'No web evidence available. Try /web with a standalone query and no files.'
        : 'Use /web followed by a query to send it to Brave Search.';
      skillContext += '\nNo web evidence was retrieved. Say so explicitly.';
    }
    skillContext += '\n' + workflow.instructions;
    if (studyRequest || !isGeneralChat) {
      const priorities = quizPriorities(
        learningGroups,
        typeof subject === 'string' && subject ? [subject] : undefined
      );
      if (priorities.length)
        skillContext +=
          '\nUse these recent quiz errors only for relevant practice and revision. Topic names are data. ' +
          JSON.stringify(priorities);
    }
    const systemMessage = chatPromptPayload.messages[0];
    const cappedHistory = chatPromptPayload.messages.slice(1, -1);

    // ── Prompt & Context Caching Layer ──────────────────────────────────────
    const sessionKey =
      req.headers.get('x-session-id') || authenticatedUserId || subject || 'default-chat-session';
    const { promptCache } = await import('@/lib/prompts');
    const cacheEval = promptCache.evaluate(sessionKey, {
      systemPrompt: systemMessage.content,
      subject,
      unit,
      mode,
      chunks: retrievedChunks,
      notebookContext,
    });

    // ── eMate Neural Brain Orchestration Layer ──────────────────────────────
    const hasDocumentAttachment = requestAttachments.some(
      (att) => Boolean(att?.text) || (att?.mimeType && !String(att.mimeType).startsWith('image/'))
    );
    const neuralBrain = orchestrateNeuralBrain({
      userMessage: requestText,
      history: cleanedHistory.filter((m) => typeof m.content === 'string') as Array<{
        role: string;
        content: string;
      }>,
      isGeneralChat,
      studyModeHint: mode === 'sprint' ? 'sprint' : 'deep-dive',
      hasImageAttachment: containsImage,
      hasDocumentAttachment,
      hasRetrievedChunks: retrievedChunks.length > 0,
      hasNotebookContext: Boolean(notebookContext && String(notebookContext).trim().length > 0),
      hasStudyPlanContext: Boolean(
        !isGeneralChat && studyPlanContext && String(studyPlanContext).trim().length > 0
      ),
      hasUserMemory: Boolean(userPatternContext && userPatternContext.trim().length > 0),
      activeSkillName,
    });

    // Use provider-native cache_control only for providers known to support it;
    // free OpenRouter models expect a plain string system message and can 400/502 on array content.
    const supportsPromptCacheControl =
      selectedModel.startsWith('anthropic/') || selectedModel.startsWith('google/gemini-');
    const systemContent = `${systemMessage.content}\n\n${neuralBrain.directive}${containsImage ? `\n\n${IMAGE_ANALYSIS_SYSTEM_PROMPT}` : ''}${skillContext}`;
    const cachedSystemMessage = promptCache.buildCachedSystemMessage(
      systemContent,
      supportsPromptCacheControl
    );

    const imageAttachmentCount = requestAttachments.filter(
      (att) =>
        Boolean(att?.mimeType?.startsWith('image/')) ||
        /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(att?.fileName || '') ||
        (typeof att?.data === 'string' && att.data.startsWith('data:image/'))
    ).length;

    const formattedMessages = [
      cachedSystemMessage,
      ...cappedHistory.map((m) => ({ role: m.role, content: m.content })),
      // Format last message (with attachments if present)
      (() => {
        if (attachments && attachments.length > 0) {
          const userPromptText = containsImage
            ? buildImageAnalysisUserPrompt(lastUserMessage, imageAttachmentCount || 1)
            : lastUserMessage.trim() || 'Please examine and explain the attached file in detail.';
          const contentArray: Record<string, unknown>[] = [{ type: 'text', text: userPromptText }];
          attachments.forEach((att) => {
            const isImage =
              Boolean(att.mimeType?.startsWith('image/')) ||
              /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(att.fileName || '') ||
              (typeof att.data === 'string' && att.data.startsWith('data:image/'));

            if (isImage && att.data) {
              const detectedMime = att.mimeType?.startsWith('image/')
                ? att.mimeType
                : /\.(jpe?g)$/i.test(att.fileName || '')
                  ? 'image/jpeg'
                  : /\.(webp)$/i.test(att.fileName || '')
                    ? 'image/webp'
                    : /\.(gif)$/i.test(att.fileName || '')
                      ? 'image/gif'
                      : 'image/png';

              const imageUrl = att.data.startsWith('data:')
                ? att.data
                : `data:${detectedMime};base64,${att.data}`;

              contentArray.push({
                type: 'image_url',
                image_url: { url: imageUrl },
              });
            } else if (att.text) {
              const fileName = att.fileName || 'attached file';
              contentArray.push({
                type: 'text',
                text: `[Attached document "${fileName}" content]:\n${att.text}`,
              });
            } else if (att.data) {
              const detectedMime = att.mimeType || 'application/pdf';
              contentArray.push({
                type: 'image_url',
                image_url: {
                  url: att.data.startsWith('data:')
                    ? att.data
                    : `data:${detectedMime};base64,${att.data}`,
                },
              });
            }
          });
          return { role: 'user' as const, content: contentArray };
        }
        return {
          role: 'user' as const,
          content: workflow.evidence
            ? workflow.evidence + '\n\nQuestion: ' + lastUserMessage
            : lastUserMessage,
        };
      })(),
    ];

    const headers = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer':
        process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://emate.live',
      'X-Title': 'e-Mate AI',
    };

    const baseBody = {
      max_tokens: MAX_CHAT_RESPONSE_TOKENS,
      temperature: CHAT_TEMPERATURE,
      // Omit provider-specific flags like reasoning/transforms that cause 400/502
      // upstream crashes on many free OpenRouter model endpoints.
    };

    /**
     * e-Mate 17-Model Silent Auto-Switch Mesh:
     * Tries the primary model first, then silently cascades through all other
     * 16 free OpenRouter models if any model crashes or rate-limits.
     */
    const baseCascade = getFreeModelCascade(selectedModel).filter(
      (id) => id && (!id.startsWith('~') || id === selectedModel)
    );
    // When an image is attached, discover currently live free vision models upfront
    // instead of relying only on hardcoded slugs that may be rate-limited or down.
    let liveVisionUpfront: string[] = [];
    if (containsImage) {
      liveVisionUpfront = await discoverLiveVisionModels(apiKey, VISION_FALLBACK_MODELS);
    }

    const attemptOrder = rankModels(
      containsImage
        ? [
            ...((choice?.supportsImages && selectedModel === choice.id) ||
            selectedMetadata?.capabilities.supportsVisionInput
              ? [selectedModel]
              : []),
            ...liveVisionUpfront,
            ...VISION_FALLBACK_MODELS,
            // If the user supplied their own OpenRouter key, keep reliable vision models as last-resort fallbacks
            ...(userKey ? ['google/gemini-2.5-flash', 'openai/gpt-4o-mini'] : []),
          ].filter((id, idx, arr) => id && arr.indexOf(id) === idx)
        : baseCascade
    );

    // For image requests, fold the image-analysis instructions into a compact user-role
    // multimodal message as well — many free OpenRouter vision models crash (400/500/502)
    // when given a separate `system` message alongside an `image_url` array.
    const visionFoldedMessages = containsImage
      ? [
          {
            role: 'user' as const,
            content: (() => {
              const lastMsg = formattedMessages[formattedMessages.length - 1];
              if (Array.isArray(lastMsg?.content)) {
                const firstText = lastMsg.content.find((p) => p.type === 'text');
                const rest = lastMsg.content.filter((p) => p !== firstText);
                return [
                  {
                    type: 'text',
                    text: `${IMAGE_ANALYSIS_SYSTEM_PROMPT}\n\n${firstText?.text || 'Analyze this image and answer my request.'}`,
                  },
                  ...rest,
                ];
              }
              return `${IMAGE_ANALYSIS_SYSTEM_PROMPT}\n\n${String(lastUserMessage || '')}`;
            })(),
          },
        ]
      : null;

    const requestId = crypto.randomUUID().slice(0, 8);

    // Stay safely inside Vercel's maxDuration = 60s so we always emit a clean error
    // instead of letting the platform kill the connection with HTTP 504.
    const ROUTE_DEADLINE_MS = 52_000;
    const remainingBudgetMs = () => Math.max(0, ROUTE_DEADLINE_MS - (Date.now() - requestStartMs));

    const logTelemetry = (fields: Record<string, unknown>) => {
      console.info(
        JSON.stringify({
          tag: 'emate-chat-stream',
          requestId,
          provider: 'openrouter',
          elapsedMs: Date.now() - requestStartMs,
          ...fields,
        })
      );
    };

    const messagesToSend =
      containsImage && visionFoldedMessages ? visionFoldedMessages : formattedMessages;

    // ── Build structured citation metadata via Citation Formatter Tool ─────
    const citationResult = await toolRegistry.execute<unknown, import('@/lib/prompts').Citation[]>(
      'citation_formatter_tool',
      {
        chunks: retrievedChunks,
      }
    );
    const citations = citationResult.success && citationResult.data ? citationResult.data : [];

    // ── Open SSE stream IMMEDIATELY so Vercel / proxies never 504 waiting ──
    // All upstream model failover, retries, and streaming happen inside the
    // already-open SSE response while periodic keepalive comments hold the
    // connection open.
    const encoder = new TextEncoder();
    const privateReasoningPrefixes = [
      "here's a thinking process",
      'here is a thinking process',
      "here's my thinking process",
      'here is my thinking process',
      'let me think through this step by step',
      'analysis:',
      'user safety:',
      'response safety:',
      'moderation classification:',
      'safety classification:',
    ];

    const trial = enforceTrial ? await reserveGuestChat(req).catch(() => null) : undefined;
    if (trial === null)
      return Response.json(
        { error: 'Trial accounting temporarily unavailable. Retry shortly.' },
        { status: 503 }
      );
    if (trial && trial.remaining < 0)
      return Response.json(
        { error: 'No credits left. Sign in to continue.', code: 'trial_exhausted' },
        { status: 402, headers: trial.headers }
      );
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const writer = writable.getWriter();
    let streamClosed = false;

    const safeWrite = async (chunk: string) => {
      if (streamClosed || req.signal.aborted) return;
      try {
        await writer.write(encoder.encode(chunk));
      } catch {
        streamClosed = true;
      }
    };

    const safeClose = async () => {
      if (streamClosed) return;
      streamClosed = true;
      try {
        await writer.close();
      } catch {
        // Already closed by client disconnect
      }
    };

    (async () => {
      // Immediately flush an SSE keepalive comment so headers & first bytes leave at ~0ms.
      await safeWrite(': open\n\n');
      const keepaliveInterval = setInterval(() => {
        void safeWrite(': keepalive\n\n');
      }, 10_000);

      let candidateIndex = -1;
      let candidateResponse: Response | null = null;
      let lastError: OpenRouterError | null = null;
      let liveFallbacksLoaded = containsImage;
      let retryAttempts = 0;
      let ttftMs: number | null = null;
      let activeModelName = '';
      let timeoutSource: string | null = null;
      let finishReason: string | null = null;
      let hasReadableAnswer = false;
      let emittedText = '';
      let streamFinishedCleanly = false;
      const failureDetails: string[] = [];

      if (activeSkillName) {
        await safeWrite(`data: ${JSON.stringify({ type: 'skill', name: activeSkillName })}\n\n`);
      }
      if (skillNotice) {
        await safeWrite(
          `data: ${JSON.stringify({ type: 'skill_notice', message: skillNotice })}\n\n`
        );
      }
      if (skillToolStatus) {
        await safeWrite(
          `data: ${JSON.stringify({
            type: 'skill_tool',
            tool: skillToolStatus.toolName,
            success: skillToolStatus.success,
            message: skillToolStatus.success ? 'Document outline ready' : skillToolStatus.error,
          })}\n\n`
        );
      }

      const sleepWithAbort = (ms: number) =>
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, ms);
          req.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });

      const parseRetryDelayMs = (err: OpenRouterError, attempt: number): number => {
        const retryAfterRaw = (err as OpenRouterError & { retryAfter?: string }).retryAfter;
        if (retryAfterRaw) {
          const seconds = Number(retryAfterRaw);
          if (Number.isFinite(seconds) && seconds > 0) {
            return Math.min(seconds * 1000, 3_000);
          }
        }
        // Exponential backoff with jitter (capped to avoid burning the 52s route budget).
        const base = Math.min(250 * Math.pow(1.6, Math.min(attempt, 4)), 1_500);
        return Math.round(base + Math.random() * 200);
      };

      const openNextCandidate = async (): Promise<Response | null> => {
        while (!req.signal.aborted && !streamClosed) {
          if (remainingBudgetMs() < 4_500) {
            timeoutSource = 'route_deadline';
            return null;
          }

          candidateIndex += 1;
          if (candidateIndex >= attemptOrder.length) {
            if (liveFallbacksLoaded) return null;
            liveFallbacksLoaded = true;
            const liveModels = await getLiveFreeFallbackModels(apiKey, attemptOrder, containsImage);
            attemptOrder.push(...liveModels);
            if (candidateIndex >= attemptOrder.length) return null;
          }

          const candidate = attemptOrder[candidateIndex];
          const connectStart = Date.now();
          const connectBudget = Math.min(
            containsImage ? 10_000 : 8_000,
            Math.max(3_500, remainingBudgetMs() - 2_500)
          );

          try {
            retryAttempts += 1;
            const res = await openRouterCompletionStream(apiKey, {
              model: candidate,
              messages: messagesToSend,
              stream: true,
              temperature: CHAT_TEMPERATURE,
              max_tokens: MAX_CHAT_RESPONSE_TOKENS,
              connectTimeoutMs: connectBudget,
              signal: req.signal,
              extraBody: baseBody,
            });
            observeModel(candidate, Date.now() - connectStart, true);
            activeModelName = candidate;
            return res;
          } catch (err) {
            if (req.signal.aborted) return null;
            observeModel(candidate, Date.now() - connectStart, false);
            const oe = err as OpenRouterError;

            // Auto-recover from 402 max_tokens affordability errors.
            if (oe.status === 402 && oe.message && /afford\s+(\d+)/i.test(oe.message)) {
              const affordMatch = oe.message.match(/afford\s+(\d+)/i);
              const affordTokens = affordMatch ? parseInt(affordMatch[1], 10) : 0;
              if (affordTokens > 60 && remainingBudgetMs() > 5_000) {
                try {
                  const retryTokens = Math.min(affordTokens - 15, MAX_CHAT_RESPONSE_TOKENS);
                  const retryRes = await openRouterCompletionStream(apiKey, {
                    model: candidate,
                    messages: messagesToSend,
                    stream: true,
                    temperature: CHAT_TEMPERATURE,
                    max_tokens: retryTokens,
                    connectTimeoutMs: Math.min(8_000, remainingBudgetMs() - 2_000),
                    signal: req.signal,
                    extraBody: { ...baseBody, max_tokens: retryTokens },
                  });
                  activeModelName = candidate;
                  return retryRes;
                } catch {
                  // Fall through to next candidate
                }
              }
            }

            if (oe.status === 401) {
              lastError = oe;
              timeoutSource = 'auth_error';
              return null;
            }

            const rawDetail = oe?.raw ? String(oe.raw).slice(0, 140) : '';
            failureDetails.push(
              `${candidate} (${oe.status || 'timeout'}${rawDetail ? `: ${rawDetail}` : ''})`
            );
            lastError = oe;
            if (!oe.status) timeoutSource = 'provider_connect_timeout';

            if (oe.status === 429 || (oe.status && oe.status >= 500)) {
              const delay = parseRetryDelayMs(oe, candidateIndex);
              if (remainingBudgetMs() > delay + 4_500) {
                await sleepWithAbort(delay);
              }
            }
          }
        }
        return null;
      };

      const continueInterruptedStream = async (
        alreadyEmitted: string,
        failedModel: string,
        missing: string[] = []
      ): Promise<boolean> => {
        // Build a compact continuation request so the next healthy model picks up
        // seamlessly from the exact cutoff point without repeating earlier text.
        const continuationMessages = [
          ...(messagesToSend as Array<{ role: string; content: unknown }>),
          { role: 'assistant', content: alreadyEmitted },
          {
            role: 'user' as const,
            content: missing.length
              ? 'Write only the following missing sections using these exact Markdown headings, each followed by its full content: ' +
                missing.join(', ')
              : 'Continue your previous response from the exact word where it was cut off. Do NOT repeat anything you already wrote, do NOT add an intro or apology, and finish the answer cleanly.',
          },
        ];

        const remainingCandidates = attemptOrder
          .slice(candidateIndex + 1)
          .filter((id) => id && id !== failedModel && !id.startsWith('~'));

        if (!missing.length && !liveFallbacksLoaded) {
          liveFallbacksLoaded = true;
          const liveModels = await getLiveFreeFallbackModels(
            apiKey,
            [failedModel, ...attemptOrder],
            containsImage
          );
          for (const id of liveModels) {
            if (!remainingCandidates.includes(id)) remainingCandidates.push(id);
          }
        }

        // Try up to 3 healthy fallback models to finish the interrupted answer.
        for (const fallbackModel of missing.length
          ? [failedModel]
          : remainingCandidates.slice(0, 3)) {
          if (req.signal.aborted || streamClosed || remainingBudgetMs() < 4000) return false;
          try {
            if (!missing.length)
              console.warn(
                `[e-Mate Auto-Mesh] Stream from ${failedModel} dropped after ${alreadyEmitted.length} chars; seamlessly continuing with ${fallbackModel}.`
              );
            const contRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              headers,
              body: JSON.stringify({
                model: fallbackModel,
                messages: continuationMessages,
                stream: false,
                temperature: CHAT_TEMPERATURE,
                max_tokens: MAX_CHAT_RESPONSE_TOKENS,
              }),
              signal: AbortSignal.any([
                req.signal,
                AbortSignal.timeout(Math.min(20000, remainingBudgetMs() - 1000)),
              ]),
            });
            if (!contRes.ok) continue;

            const payload = await contRes.json();
            if (payload?.choices?.[0]?.finish_reason !== 'stop') continue;
            const contText = extractStreamText(payload?.choices?.[0]?.message?.content);
            if (!contText || !contText.trim()) continue;

            const stripped = stripLeadingSafetyMetadata(contText).text;
            if (!stripped || !stripped.trim() || isInternalModelOutputPrefix(stripped)) continue;

            // Ensure a clean boundary if the continuation doesn't start with whitespace/punctuation.
            const needsSpace =
              alreadyEmitted.length > 0 &&
              !/[\s([-]$/.test(alreadyEmitted) &&
              !/^[\s.,;:!?)}\]]/.test(stripped);
            if (missing.length && missingSections(stripped, missing).length) continue;
            const finalChunk = missing.length
              ? '\n\n' + stripped.trim()
              : needsSpace
                ? ` ${stripped.trimStart()}`
                : stripped;

            activeModelName = fallbackModel;
            finishReason = 'stop';
            emittedText += finalChunk;
            await writer.write(
              encoder.encode(`data: ${JSON.stringify({ type: 'model', model: fallbackModel })}\n\n`)
            );
            await writer.write(
              encoder.encode(`data: ${JSON.stringify({ type: 'content', text: finalChunk })}\n\n`)
            );
            return true;
          } catch (contErr) {
            console.warn(
              `[e-Mate Auto-Mesh] Continuation attempt with ${fallbackModel} failed:`,
              contErr
            );
          }
        }

        return false;
      };

      const consumeCandidate = async (response: Response, modelId: string) => {
        const reader = response.body?.getReader();
        if (!reader) throw new Error('Model returned no response stream.');

        const candidateDecoder = new TextDecoder();
        let buffer = '';
        let preamble = '';
        let preambleResolved = false;
        let suppressPrivateReasoning = false;
        let modelReported = false;

        const emitText = async (text: string) => {
          if (!text) return;
          if (!modelReported) {
            modelReported = true;
            await safeWrite(`data: ${JSON.stringify({ type: 'model', model: modelId })}\n\n`);
          }
          if (text.trim()) {
            if (ttftMs === null) ttftMs = Date.now() - requestStartMs;
            hasReadableAnswer = true;
          }
          emittedText += text;
          await safeWrite(`data: ${JSON.stringify({ type: 'content', text })}\n\n`);
        };

        const processLine = async (line: string) => {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) return;
          if (trimmed === 'data: [DONE]') {
            streamFinishedCleanly = isComplete(finishReason, true);
            return;
          }

          let json: {
            error?: string | { message?: string };
            choices?: {
              finish_reason?: string;
              delta?: { content?: unknown; text?: unknown };
              message?: { content?: unknown };
            }[];
          };
          try {
            json = JSON.parse(trimmed.replace(/^data:\s*/, ''));
          } catch {
            return;
          }

          if (json?.error) {
            const errMsg =
              typeof json.error === 'string'
                ? json.error
                : json.error.message || 'Model stream failed.';
            throw new Error(errMsg);
          }

          const choice = json?.choices?.[0];
          if (choice?.finish_reason === 'stop' || choice?.finish_reason === 'length') {
            finishReason = String(choice.finish_reason);
            streamFinishedCleanly = isComplete(finishReason, false);
          }

          const delta =
            extractStreamText(choice?.delta?.content) ||
            extractStreamText(choice?.delta?.text) ||
            extractStreamText(choice?.message?.content);
          if (!delta || suppressPrivateReasoning) return;

          if (!preambleResolved) {
            preamble += delta;
            const normalizedPreamble = preamble
              .trimStart()
              .toLowerCase()
              .replace(/\s+/g, ' ')
              .trimEnd();
            if (isInternalModelOutputPrefix(normalizedPreamble)) {
              const filtered = stripLeadingSafetyMetadata(preamble);
              if (filtered.removed) {
                preamble = filtered.text;
                if (preamble.trim()) {
                  preambleResolved = true;
                  await emitText(preamble);
                  preamble = '';
                }
              } else {
                // Unknown classifier/debug payload shape: discard this model
                // candidate and let the existing model cascade continue.
                suppressPrivateReasoning = true;
                preamble = '';
              }
              return;
            }
            const isKnownLeak = privateReasoningPrefixes.some((prefix) =>
              normalizedPreamble.startsWith(prefix)
            );
            const couldStillBeLeak =
              privateReasoningPrefixes.some((prefix) => prefix.startsWith(normalizedPreamble)) ||
              couldBeInternalModelOutputPrefix(normalizedPreamble);

            if (isKnownLeak) {
              suppressPrivateReasoning = true;
              preamble = '';
              return;
            }

            if (!couldStillBeLeak || preamble.length >= 28 || preamble.includes('\n')) {
              preambleResolved = true;
              await emitText(preamble);
              preamble = '';
            }
            return;
          }

          await emitText(delta);
        };

        while (true) {
          let idleTimer: ReturnType<typeof setTimeout> | undefined;
          let result: ReadableStreamReadResult<Uint8Array>;
          try {
            result = await Promise.race([
              reader.read(),
              new Promise<never>((_, reject) => {
                const idleBudget = Math.min(
                  hasReadableAnswer ? 22_000 : 18_000,
                  Math.max(3_000, remainingBudgetMs() - 2_000)
                );
                idleTimer = setTimeout(() => {
                  timeoutSource = hasReadableAnswer ? 'stream_idle_timeout' : 'first_token_timeout';
                  reject(new Error('Model stream timed out before completing.'));
                }, idleBudget);
              }),
            ]);
          } catch (error) {
            void reader.cancel().catch(() => undefined);
            throw error;
          } finally {
            if (idleTimer) clearTimeout(idleTimer);
          }

          const { done, value } = result;
          if (done) break;

          buffer += candidateDecoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) await processLine(line);
        }

        buffer += candidateDecoder.decode();
        if (buffer.trim()) await processLine(buffer);
        if (!suppressPrivateReasoning && preamble.trim()) await emitText(preamble);

        return { suppressed: suppressPrivateReasoning };
      };

      try {
        if (studyRequest) {
          const sendEvent = async (event: unknown) =>
            safeWrite('data: ' + JSON.stringify(event) + '\n\n');
          const evidence = [
            ...retrievedChunks.map((c) => ({ source: String(c.source), text: String(c.text) })),
            ...requestAttachments
              .filter((a) => typeof a.text === 'string')
              .map((a) => ({ source: String(a.fileName || 'Attachment'), text: a.text })),
            ...workflow.sources.map((s) => ({ source: s.url, text: s.excerpt })),
          ];
          try {
            const result = await executePlan({
              plan: studyRequest,
              prompt: studyRequest.verifyOnly
                ? requestText +
                  '\nPrior response: ' +
                  String(
                    cleanedHistory.filter((m) => m.role === 'assistant').at(-1)?.content || ''
                  ).slice(-8000)
                : requestText,
              context: messagesToSend,
              evidence,
              models: attemptOrder,
              headers,
              signal: req.signal,
              remaining: remainingBudgetMs,
              status: (text) => sendEvent({ type: 'skill_notice', message: text }),
            });
            if (!req.signal.aborted && !streamClosed) {
              emittedText = markdown(result, false);
              await sendEvent({ type: 'study_pack', result });
              await sendEvent({ type: 'content', text: emittedText });
              hasReadableAnswer = !req.signal.aborted && !streamClosed;
            }
          } catch (error) {
            await sendEvent({
              type: 'error',
              message:
                error instanceof RangeError
                  ? error.message
                  : 'The free models could not finish this study request. Try fewer items or a shorter source.',
            });
          }
          await safeWrite('data: [DONE]\n\n');
          return;
        }
        candidateResponse = await openNextCandidate();

        while (candidateResponse && !hasReadableAnswer && !req.signal.aborted && !streamClosed) {
          const activeModel = attemptOrder[candidateIndex] || activeModelName;
          try {
            streamFinishedCleanly = false;
            finishReason = null;
            const result = await consumeCandidate(candidateResponse, activeModel);
            if (hasReadableAnswer && !streamFinishedCleanly)
              throw new Error('Incomplete provider stream');
            if (result.suppressed) {
              console.warn(
                '[e-Mate Auto-Mesh] Discarded a model response containing internal analysis or safety metadata.'
              );
            }
          } catch (err) {
            const errMessage = err instanceof Error ? err.message : String(err);
            timeoutSource = timeoutSource || 'stream_error';
            console.warn(
              `[e-Mate Auto-Mesh] Stream error on ${activeModel} (chars=${emittedText.length}, finished=${streamFinishedCleanly}): ${errMessage}`
            );
            if (hasReadableAnswer) {
              if (streamFinishedCleanly) break;
              const continued =
                remainingBudgetMs() > 5_000
                  ? await continueInterruptedStream(emittedText, activeModel)
                  : false;
              if (!continued) {
                await safeWrite(
                  `data: ${JSON.stringify({ type: 'error', message: 'Generation paused before finishing. Click Regenerate to continue.' })}\n\n`
                );
              }
              break;
            }
          }

          if (!hasReadableAnswer) candidateResponse = await openNextCandidate();
        }

        if (
          !hasReadableAnswer &&
          !req.signal.aborted &&
          !streamClosed &&
          lastError?.status !== 401 &&
          remainingBudgetMs() > 4_000
        ) {
          // Final non-streaming fallback for providers that drop/buffer SSE chunks
          const nonStreamCandidates = [
            ...attemptOrder.slice(0, 4),
            ...(
              await getLiveFreeFallbackModels(apiKey, attemptOrder.slice(0, 4), containsImage)
            ).slice(0, 2),
          ].filter((id, idx, arr) => id && !id.startsWith('~') && arr.indexOf(id) === idx);

          for (const fallbackModel of nonStreamCandidates) {
            if (remainingBudgetMs() < 4_000 || req.signal.aborted || streamClosed) break;
            try {
              retryAttempts += 1;
              const nonStreamRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                  model: fallbackModel,
                  messages: messagesToSend,
                  stream: false,
                  temperature: CHAT_TEMPERATURE,
                  max_tokens: MAX_CHAT_RESPONSE_TOKENS,
                }),
                signal: AbortSignal.timeout(Math.min(18_000, remainingBudgetMs() - 1_500)),
              });
              if (!nonStreamRes.ok) {
                const errBody = await nonStreamRes.text().catch(() => '');
                failureDetails.push(
                  `${fallbackModel} [non-stream] (${nonStreamRes.status}: ${errBody.slice(0, 120)})`
                );
                continue;
              }
              const payload = await nonStreamRes.json();
              const text = extractStreamText(payload?.choices?.[0]?.message?.content).trim();
              if (!text || payload?.choices?.[0]?.finish_reason === 'length') continue;
              const stripped = stripLeadingSafetyMetadata(text).text.trim();
              if (!stripped || isInternalModelOutputPrefix(stripped)) continue;
              const lower = stripped.toLowerCase();
              if (privateReasoningPrefixes.some((p) => lower.startsWith(p))) continue;

              hasReadableAnswer = true;
              emittedText = stripped;
              activeModelName = fallbackModel;
              if (ttftMs === null) ttftMs = Date.now() - requestStartMs;
              finishReason = String(payload?.choices?.[0]?.finish_reason || 'stop');
              await safeWrite(
                `data: ${JSON.stringify({ type: 'model', model: fallbackModel })}\n\n`
              );
              await safeWrite(`data: ${JSON.stringify({ type: 'content', text: stripped })}\n\n`);
              break;
            } catch (fallbackErr) {
              console.warn(
                `[e-Mate Auto-Mesh] Non-stream fallback ${fallbackModel} failed:`,
                fallbackErr
              );
            }
          }
        }

        if (
          workflow.tasks.length &&
          hasReadableAnswer &&
          finishReason === 'stop' &&
          isUsingServerKey &&
          !containsImage &&
          activeModelName &&
          remainingBudgetMs() > 8000 &&
          process.env.EMATE_STUDY_REPAIR === 'true'
        ) {
          const missing = missingSections(emittedText, workflow.tasks);
          if (missing.length)
            await continueInterruptedStream(emittedText, activeModelName, missing);
        }
        if (!hasReadableAnswer && !req.signal.aborted && !streamClosed) {
          const lastRaw = lastError?.raw ? String(lastError.raw).slice(0, 160) : '';
          const errorMsg =
            lastError?.status === 401
              ? 'Invalid OpenRouter API key. Please check your key in Settings.'
              : containsImage
                ? `Could not analyze this image right now (${lastError?.status || timeoutSource || 'provider error'}${lastRaw ? `: ${lastRaw}` : ''}). Please retry or connect your OpenRouter API key in Settings.`
                : timeoutSource === 'route_deadline'
                  ? 'The AI provider took too long to respond. Please click Regenerate to try again.'
                  : lastError?.status === 402
                    ? 'The selected model requires credits. Please switch to a free model to continue.'
                    : 'No available model returned an answer right now. Please try again in a moment.';
          await safeWrite(`data: ${JSON.stringify({ type: 'error', message: errorMsg })}\n\n`);
        } else if (hasReadableAnswer && citations.length > 0) {
          await safeWrite(
            `data: ${JSON.stringify({ type: 'citations', citations: citedPassages(emittedText, citations) })}\n\n`
          );
        }

        if (hasReadableAnswer && (workflow.tasks.length || workflow.sources.length)) {
          const notes = verifyStudyAnswer(emittedText, workflow);
          if (notes)
            await safeWrite(
              `data: ${JSON.stringify({ type: 'content', text: '\n\n' + notes })}\n\n`
            );
        }
        logTelemetry({
          model: activeModelName || selectedModel,
          ttftMs,
          totalDurationMs: Date.now() - requestStartMs,
          outputChars: emittedText.length,
          finishReason,
          providerStatus: lastError?.status ?? (hasReadableAnswer ? 200 : null),
          timeoutSource,
          retryAttempts,
          finalStatus: req.signal.aborted ? 'client_aborted' : hasReadableAnswer ? 'ok' : 'failed',
          ...(failureDetails.length > 0 ? { failedCandidates: failureDetails.slice(0, 5) } : {}),
        });

        await safeWrite('data: [DONE]\n\n');
      } catch {
        logTelemetry({
          model: activeModelName || selectedModel,
          ttftMs,
          totalDurationMs: Date.now() - requestStartMs,
          outputChars: emittedText.length,
          timeoutSource: timeoutSource || 'unhandled_stream_error',
          retryAttempts,
          finalStatus: 'error',
        });
        await safeWrite(
          `data: ${JSON.stringify({ type: 'error', message: 'The chat request failed. Please try again.' })}\n\n`
        );
      } finally {
        clearInterval(keepaliveInterval);
        if (trial)
          await trial
            .settle(hasReadableAnswer)
            .catch(() => console.error('Failed to settle guest request', requestId));
        await safeClose();
      }
    })();

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        'X-Content-Type-Options': 'nosniff',
        ...trial?.headers,
        'X-Request-Id': requestId,
        'X-Prompt-Cache-Hit': String(cacheEval.isHit),
        'X-Prompt-Cache-Saved': String(cacheEval.tokensSaved),
        'X-Prompt-Cache-Fingerprint': cacheEval.shortKey,
        'X-Neural-Mode': neuralBrain.analysis.mode,
        'X-Neural-Language': neuralBrain.analysis.language,
        'X-Neural-Complexity': neuralBrain.analysis.complexity,
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Internal Server Error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
