import { isQuizMetaQuestion, isQuizRequest } from './quizIntent';

import { planRequest, type Result } from '@/lib/study-agent/plan';
import { convertFilesToBase64 } from '@/lib/chat/attachments';
import { File } from 'lucide-react';
import type { ChatMessage } from './AITopperChatScreen';
import { buildNotebookContext, appendToNotebook } from '@/lib/notebook';
import {
  saveChatSession,
  saveChatTranscript,
  getAllChatTranscripts,
  type ChatHistoryItem,
} from '@/lib/chatHistory';
import { buildRecurringUserPatternContext } from '@/lib/chatMemory';
import { getGuestCredits, spendGuestCredit, setGuestCredits, spendAuthCredit } from '@/lib/credits';
import { extractCodeBlocks } from '@/lib/multimodal/orchestrator';
import {
  skillPermissionStorageKey,
  type SkillPermissionPreferences,
} from '@/lib/agent-skills/core';
import { parseChatStreamEvent } from '@/lib/chat/streamProtocol';

import type { MCQQuiz, MCQSubmission } from '@/lib/agents/types';

import { type useChatWorkspace, createMessageId } from './useChatWorkspace';
import { createImageActions } from './createImageActions';
import { createDocumentActions } from './createDocumentActions';
import { createStudyActions } from './createStudyActions';
export function createChatActions(workspace: ReturnType<typeof useChatWorkspace>) {
  const {
    messages,
    setMessages,
    mode,
    selectedContext,
    selectedModel,
    setSelectedModel,
    router,
    inputValue,
    setInputValue,
    isStreaming,
    setIsStreaming,
    isStudyMode,
    enhanceImagePrompts,
    setGuestCreditsState,
    currentUserId,
    isGuest,
    attachedFiles,
    setAttachedFiles,
    setPreviewUrls,
    quizLoading,
    setAgentSkillStatus,
    lastQuizRef,
    MODELS,
    pendingQuestionScrollRef,
    sendInFlightRef,
    chatAbortControllerRef,
    sessionIdRef,
  } = workspace;
  const { handleImageSend, handleRegenerateImage } = createImageActions(workspace);
  const { handleDocumentSend, handlePresentationChoice } = createDocumentActions(workspace);
  const {
    handleQuizTrigger,
    handleFlashcardTrigger,
    FLASHCARD_REQUEST,
    FLASHCARD_META_QUESTION,
    handleQuizSubmission,
  } = createStudyActions(workspace);
  const handleReinforce = async (
    weakTopics: string[],
    submissionData?: MCQSubmission,
    quizContext?: MCQQuiz
  ) => {
    const lastQuiz = quizContext || lastQuizRef.current;

    if (!lastQuiz || !submissionData) {
      // Fallback when submission context is missing
      const prompt = `Please explain these concepts in detail with examples: ${weakTopics.join(', ')}`;
      await handleSend(prompt, undefined, true);
      return;
    }

    // Build a per-question mistake breakdown from the user's actual wrong answers
    const incorrectQuestions = submissionData.answers
      ? Object.entries(submissionData.answers)
          .map(([questionId, selectedOption]) => {
            const q = lastQuiz.questions.find((item) => item.id === questionId);
            if (!q || selectedOption === q.correctAnswer) return null;
            return {
              question: q.question,
              userAnswer: q.options[selectedOption] || 'No answer',
              correctAnswer: q.options[q.correctAnswer],
              explanation: q.explanation,
              topicTag: q.topicTag,
            };
          })
          .filter(Boolean)
      : [];

    if (incorrectQuestions.length === 0) {
      // All correct — just reinforce the weak topic areas
      const prompt = `I did well on the quiz but want to strengthen my understanding of: ${weakTopics.join(', ')}. Please explain each concept in depth with examples and exam tips.`;
      await handleSend(prompt, undefined, true);
      return;
    }

    const mistakeBreakdown = incorrectQuestions
      .map(
        (q, idx) =>
          `${idx + 1}. **Question:** ${q?.question}\n` +
          `   - **My Answer:** ${q?.userAnswer} (Incorrect)\n` +
          `   - **Correct Answer:** ${q?.correctAnswer}\n` +
          `   - **Why:** ${q?.explanation}`
      )
      .join('\n\n');

    const prompt =
      `I took a quiz on **${lastQuiz.subject || 'this topic'}** and scored poorly on the following questions:\n\n` +
      `${mistakeBreakdown}\n\n` +
      `Please do the following:\n` +
      `1. Explain **WHY** my selected answer was incorrect for each question.\n` +
      `2. Break down the core concept behind the correct answer in simple terms.\n` +
      `3. Provide a quick tip or mnemonic so I don't make this mistake again.`;

    await handleSend(prompt, undefined, true);
  };

  const handleSend = async (
    text?: string,
    attachmentOverride?: File[] | boolean,
    _systemAction?: boolean,
    shouldEnhanceImagePrompt = enhanceImagePrompts
  ) => {
    setAgentSkillStatus('');
    // Support legacy call-site: handleSend(prompt, true) where second arg is the flag
    const isSystemAction = _systemAction === true || attachmentOverride === true;
    const actualAttachments = Array.isArray(attachmentOverride) ? attachmentOverride : undefined;
    const content = (text ?? inputValue).trim();
    if (!content || isStreaming || quizLoading || sendInFlightRef.current) return;
    // React state updates are asynchronous. This ref closes the short window in
    // which Enter and a click (or two rapid clicks) can submit the same turn.
    sendInFlightRef.current = true;

    // Resolve or generate active target chat ID
    const targetChatId =
      sessionIdRef.current && sessionIdRef.current !== 'chat-new'
        ? sessionIdRef.current
        : `chat-${Date.now()}`;
    sessionIdRef.current = targetChatId;

    // Clear main input search bar immediately so Enter feels instant.
    setInputValue('');

    // Fast-path regex checks so obvious chat/question/artifact prompts never wait
    // on the remote /api/analyze-intent round-trip before switching to full-screen chat.
    const agentRun = !isSystemAction && Boolean(planRequest(content));
    if (!agentRun && !/^\/web\s/i.test(content)) {
      const lowerContent = content.trim().toLowerCase();
      const hasAttachments = Boolean((actualAttachments ?? attachedFiles).length > 0);
      const explicitPresentation =
        /\b(?:create|creat|make|mak|generate|genarte|genrate|generat|generte|build|buld|prepare|design|give\s+me|write|writ)\b.*\b(?:presentation|ppt|pptx|powerpoint|slide\s+deck|slides?)\b/i.test(
          lowerContent
        ) ||
        /\b(?:presentation|ppt|pptx|powerpoint|slide\s+deck)\b.*\b(?:about|on|for|regarding)\b/i.test(
          lowerContent
        );
      const explicitDocument =
        /\b(?:create|make|generate|write|prepare|export|download|draft)\b.{0,60}\b(?:document|docx|word\s+file|report|pdf|resume|cv|essay|study\s+guide|proposal|file)\b/i.test(
          lowerContent
        );
      const explicitSlashImage = /^\/(?:image|img|draw)\s+/.test(lowerContent);
      const explicitQuizOrFlashcard = isQuizRequest(content) || FLASHCARD_REQUEST.test(content);
      const likelyAmbiguousCreation =
        /\b(?:create|make|generate|build|prepare|design|draw|paint|sketch|export|draft|slides?|deck|ppt|pptx|doc|docx|pdf|quiz|flashcards?|image|picture|poster|logo|diagram)\b/i.test(
          lowerContent
        );

      let analyzedIntent:
        | 'presentation'
        | 'document'
        | 'image'
        | 'quiz'
        | 'flashcards'
        | 'chat'
        | null = null;
      if (
        !isSystemAction &&
        !hasAttachments &&
        !explicitPresentation &&
        !explicitDocument &&
        !explicitSlashImage &&
        !explicitQuizOrFlashcard &&
        likelyAmbiguousCreation
      ) {
        try {
          const intentHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
          const intentKey =
            typeof window !== 'undefined' ? localStorage.getItem('user_openrouter_key') : null;
          if (intentKey) intentHeaders.Authorization = `Bearer ${intentKey}`;
          const intentResponse = await fetch('/api/analyze-intent', {
            method: 'POST',
            headers: intentHeaders,
            body: JSON.stringify({ prompt: content }),
            signal: AbortSignal.timeout(1_500),
          });
          if (intentResponse.ok) {
            const analysis = await intentResponse.json();
            if (analysis.confidence >= 0.65) analyzedIntent = analysis.intent;
          }
        } catch {
          // Keep chat responsive if model-based analysis is unavailable.
        }
      }

      const presentationIntent = analyzedIntent === 'presentation' || explicitPresentation;
      const documentIntent = analyzedIntent === 'document' || explicitDocument;

      // Route image requests before flashcard, quiz, document, credit, or text-chat
      // handling so the language model cannot answer with a fake image URL.
      const slashImageMatch = content.match(/^\/(?:image|img|draw)\s+(.+)/i);
      const latestGeneratedImage = [...messages]
        .reverse()
        .flatMap((message) => message.images || [])
        .find((image) => image.status === 'done' && image.url);
      // Normalize common typing variants for routing and the image prompt while
      // leaving the user's displayed chat message unchanged.
      const imageIntentText = content.replace(/\bgen(?:rate|arate|arte)\b/gi, 'generate');
      const imageEditIntent =
        /\b(?:make|edit|change|modify|improve|enhance|beautify|more beautiful|better|nicer|retouch|rework|update|keep|remove|add|replace|turn|convert)\b/i.test(
          content
        ) &&
        /\b(?:image|picture|photo|it|this|that|same|more beautiful|better|nicer|brighter|darker|sharper|background|color|colour|style|look|subject|car|object|realistic|cinematic|polished)\b/i.test(
          content
        );
      const visualOutput =
        /\b(?:image|picture|photo|photograph|illustration|drawing|visual|graphic|artwork|logo|icon|poster|wallpaper|diagram|infographic|portrait|banner|cover|avatar|thumbnail|concept art|scene|render|sticker|mockup|book cover)\b/i.test(
          content
        );
      const visualCreationVerb =
        /\b(?:generate|create|make|draw|paint|render|illustrate|design|sketch|visualize|depict|produce|craft|show me)\b/i.test(
          imageIntentText
        );
      const visualSubject =
        /\b(?:car|vehicle|cat|dog|animal|bird|flower|tree|forest|mountain|beach|landscape|city|house|building|person|portrait|character|robot|dragon|spaceship|planet|galaxy|food|cake|room|garden|island|ocean|sunset|outfit|dress|shoe|product|mascot|creature)s?\b/i.test(
          content
        );
      const directVisualAction =
        /^\s*(?:please\s+)?(?:draw|paint|illustrate|sketch|visualize|depict|render)\s+(?:(?:me|a|an|the)\s+)?[a-z]/i.test(
          content
        );
      const directImagePrompt =
        /^\s*(?:(?:please|can you|could you|would you)\s+)?(?:(?:make|create|generate|draw|paint|design)\s+)?(?:me\s+)?(?:an?\s+)?(?:image|picture|photo|portrait|illustration|drawing|logo|poster|wallpaper|diagram|infographic|avatar|sticker)\s+(?:of|for|showing|with)\b/i.test(
          content
        ) ||
        /\b(?:can|could|would)\s+i\s+(?:get|have|see)\s+(?:an?\s+)?(?:image|picture|photo|illustration|drawing)\b/i.test(
          content
        );
      const naturalImageIntent =
        (visualCreationVerb && (visualOutput || visualSubject)) ||
        directVisualAction ||
        directImagePrompt ||
        /\b(?:show|give)\s+me\s+(?:an?\s+)?(?:image|picture|photo|visual|illustration|drawing|render)\b/i.test(
          content
        );
      const imageMetaQuestion =
        /^(?:how|why|what is|when|where|explain|tell me about|can you (?:explain|tell me how)|could you (?:explain|tell me how))\b/i.test(
          content
        ) ||
        /\b(?:understand|learn about|teach me about)\b.{0,80}\b(?:image generation|image models?|visual generation)\b/i.test(
          content
        );
      const personalImageRequest =
        /\b(?:i want|i need|i would like|i'd like)\b[\s\S]{0,80}\b(?:image|picture|photo|illustration|drawing|visual|graphic|artwork|logo|icon|poster|wallpaper|diagram|infographic|portrait|banner|cover|avatar|thumbnail|sticker)\b/i.test(
          content
        );
      const additionalImageMetaQuestion =
        /\b(?:know about|learn about|understand|explain)\b[\s\S]{0,80}\b(?:image generation|image models?|visual generation)\b/i.test(
          content
        );
      if (
        !isSystemAction &&
        !presentationIntent &&
        !documentIntent &&
        latestGeneratedImage &&
        imageEditIntent
      ) {
        router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
        try {
          // Keep the user's natural-language edit request intact and provide the
          // latest generated image as the visual reference for the image model.
          await handleImageSend(
            content,
            latestGeneratedImage.url,
            latestGeneratedImage.prompt,
            latestGeneratedImage.aspectRatio,
            shouldEnhanceImagePrompt,
            latestGeneratedImage.style
          );
        } finally {
          sendInFlightRef.current = false;
        }
        return;
      }

      if (
        !isSystemAction &&
        !presentationIntent &&
        !documentIntent &&
        (slashImageMatch ||
          analyzedIntent === 'image' ||
          ((naturalImageIntent || personalImageRequest) &&
            !imageMetaQuestion &&
            !additionalImageMetaQuestion))
      ) {
        const promptToUse = (slashImageMatch?.[1] || imageIntentText)
          .replace(
            /^(?:please\s+)?(?:can you|could you|i want|i need|make me|create me|generate me|show me)\s+/i,
            ''
          )
          .replace(
            /^(?:please\s+)?(?:generate|create|make|draw|paint|render|illustrate|design|produce|show me)\s+(?:an?\s+)?(?:(?:image|picture|photo|illustration|drawing|visual|graphic|artwork)\s+(?:of|about|for)?\s+)?/i,
            ''
          )
          .trim();
        router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
        try {
          await handleImageSend(
            promptToUse || content,
            undefined,
            undefined,
            undefined,
            shouldEnhanceImagePrompt
          );
        } finally {
          sendInFlightRef.current = false;
        }
        return;
      }

      // Flashcard intent detection — intercepts before text/credit path
      if (
        !isSystemAction &&
        FLASHCARD_REQUEST.test(content) &&
        !FLASHCARD_META_QUESTION.test(content)
      ) {
        const userMsg: ChatMessage = {
          id: createMessageId(),
          role: 'user' as const,
          content,
          mode,
          timestamp: new Date().toISOString(),
          subject: selectedContext.subject,
        };
        const placeholderId = createMessageId();
        const assistantPlaceholder: ChatMessage = {
          id: placeholderId,
          role: 'assistant',
          content: 'Generating interactive visual flashcards…',
          mode,
          timestamp: new Date().toISOString(),
          subject: selectedContext.subject,
        };
        const flashcardMessages = [...messages, userMsg, assistantPlaceholder];
        pendingQuestionScrollRef.current = userMsg.id;
        setMessages(flashcardMessages);
        router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
        saveChatSession({
          id: targetChatId,
          title: content.length > 60 ? `${content.slice(0, 57)}…` : content,
          subject: selectedContext.subject,
          unit: selectedContext.unit,
          mode,
          timestamp: Date.now(),
        });
        saveChatTranscript(targetChatId, flashcardMessages);
        try {
          await handleFlashcardTrigger(content, targetChatId, placeholderId, flashcardMessages);
        } finally {
          sendInFlightRef.current = false;
        }
        return;
      }

      // Quiz intent detection — intercepts before the text/credit path.
      // Bypass system-generated follow-ups and questions about quiz creation itself.
      if (!isSystemAction && isQuizRequest(content) && !isQuizMetaQuestion(content)) {
        // Add the user message then trigger quiz generation
        const userMsg: ChatMessage = {
          id: createMessageId(),
          role: 'user' as const,
          content,
          mode,
          timestamp: new Date().toISOString(),
          subject: selectedContext.subject,
        };
        const placeholderId = createMessageId();
        const assistantPlaceholder: ChatMessage = {
          id: placeholderId,
          role: 'assistant',
          content: 'Building a focused quiz from your study material…',
          mode,
          timestamp: new Date().toISOString(),
          subject: selectedContext.subject,
        };
        const quizMessages = [...messages, userMsg, assistantPlaceholder];
        pendingQuestionScrollRef.current = userMsg.id;
        setMessages(quizMessages);
        router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
        saveChatSession({
          id: targetChatId,
          title: content.length > 60 ? `${content.slice(0, 57)}…` : content,
          subject: selectedContext.subject,
          unit: selectedContext.unit,
          mode,
          timestamp: Date.now(),
        });
        saveChatTranscript(targetChatId, quizMessages);
        try {
          await handleQuizTrigger(content, targetChatId, placeholderId, quizMessages);
        } finally {
          sendInFlightRef.current = false;
        }
        return;
      }

      const generationHowToQuestion =
        /^(?:how(?:\s+(?:do i|can i|would i|should i|to))?|what is|what are|why|when|where|explain|tell me how)\b/i.test(
          lowerContent
        );

      // 2. Presentation / PPT Intent: explicit mode or natural language
      if (presentationIntent && !generationHowToQuestion) {
        router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
        try {
          // Use a general-audience default when no audience or depth is specified,
          // then deliver the requested deck in the same turn.
          await handleDocumentSend(content, 'pptx');
        } finally {
          sendInFlightRef.current = false;
        }
        return;
      }

      // 3. Document / DOCX Intent: explicit mode or natural language (tolerates typos like "genarte file of this", "genarte resume")
      const isDocxIntent =
        documentIntent ||
        /\b(?:create|creat|make|mak|generate|genarte|genrate|generat|generte|build|buld|write|writ|prepare|export|download|downlod|dwnload|draft|give\s+me)\b.{0,60}\b(?:a\s+)?(?:document|docx|word\s+document|word\s+doc|word\s+file|word|doc|report|pdf|resume|cv|curriculum\s+vitae|cover\s+letter|essay|study\s+guide|notes\s+doc|proposal|whitepaper|case\s+study|brief|sop|file|files)\b/i.test(
          lowerContent
        ) ||
        /\b(?:convert|turn|put|save|export)\s+(?:this|it)\s+(?:in|into|as|to)\s+(?:a\s+)?(?:file|doc|docx|word|document|pdf|resume|cv)\b/i.test(
          lowerContent
        ) ||
        /\b(?:file|doc|docx|word|document|resume|cv|report)\s+(?:of|for|from)\s+(?:this|it|above)\b/i.test(
          lowerContent
        ) ||
        /\b(?:document|docx|word\s+document|word\s+doc|word\s+file|doc|report|pdf|resume|cv|cover\s+letter|essay|proposal)\b.{0,50}\b(?:about|on|for|regarding)\b/i.test(
          lowerContent
        );

      if (isDocxIntent && !generationHowToQuestion) {
        router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
        try {
          await handleDocumentSend(content, 'docx');
        } finally {
          sendInFlightRef.current = false;
        }
        return;
      }
    }
    // ── Credit gating ──────────────────────────────────────────────────────
    let guestCreditsSent: number | undefined;
    if (isGuest) {
      const remainingBefore = getGuestCredits();
      if (remainingBefore <= 0) {
        // Instead of opening a modal, reply with a default assistant message
        const noCreditsMsg: ChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content:
            'Oops! No credits left 😔 Sign up and connect your key to continue using e-Mate AI.',
          mode,
          timestamp: new Date().toISOString(),
          subject: selectedContext.subject,
        };
        const userMsg2: ChatMessage = {
          id: createMessageId(),
          role: 'user' as const,
          content,
          mode,
          timestamp: new Date().toISOString(),
          subject: selectedContext.subject,
        };
        pendingQuestionScrollRef.current = userMsg2.id;
        setMessages((prev) => [...prev, userMsg2, noCreditsMsg]);
        sendInFlightRef.current = false;
        return;
      }
      guestCreditsSent = remainingBefore;
      // FIX 5: Credit deduction moved to occur ONLY on successful response generation
    }

    const formatTimestamp = () => {
      try {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch (_) {
        const now = new Date();
        return `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
      }
    };

    const sendAttachments = actualAttachments ?? attachedFiles;
    const attachmentPreviewData: NonNullable<ChatMessage['attachments']> =
      sendAttachments.length > 0
        ? sendAttachments.map((file): NonNullable<ChatMessage['attachments']>[number] => {
            const isImage =
              file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
            const id = `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`;
            return {
              id,
              fileName: file.name,
              mimeType: file.type || 'application/octet-stream',
              kind: isImage ? 'image' : 'doc',
              size: file.size,
              data: URL.createObjectURL(file),
            };
          })
        : [];

    const userMsg: ChatMessage = {
      id: createMessageId(),
      role: 'user' as const,
      content,
      mode,
      timestamp: formatTimestamp(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
      attachments: attachmentPreviewData.length > 0 ? attachmentPreviewData : undefined,
    };

    const newMessages = [...messages, userMsg];
    pendingQuestionScrollRef.current = userMsg.id;
    setMessages(newMessages);
    setIsStreaming(true);

    // Auto-redirect URL route to target prompt/chat session instantly
    router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });

    // Persist session metadata and transcript
    const existingHistory =
      typeof window !== 'undefined'
        ? (JSON.parse(localStorage.getItem('nk-chat-history') || '[]') as ChatHistoryItem[])
        : [];
    const existingItem = existingHistory.find((item) => item.id === targetChatId);
    const sessionTitle =
      existingItem?.title || (content.length > 60 ? content.slice(0, 57) + '…' : content);

    saveChatSession({
      id: targetChatId,
      title: sessionTitle,
      subject: selectedContext.subject,
      unit: selectedContext.unit,
      mode,
      timestamp: Date.now(),
    });
    saveChatTranscript(targetChatId, newMessages);

    // FIX 5: Track credit deduction so it only occurs once on successful generation
    let serverBalance: number | undefined;
    let creditDeducted = false;
    const deductCreditOnSuccess = () => {
      if (creditDeducted) return;
      creditDeducted = true;
      if (isGuest) {
        const remainingAfter = serverBalance ?? spendGuestCredit();
        if (serverBalance !== undefined) setGuestCredits(remainingAfter);
        setGuestCreditsState(remainingAfter);
      } else {
        spendAuthCredit();
      }
    };

    const assistantMsgId = createMessageId();

    let accumulatedText = '';
    try {
      const notebookContext = isStudyMode ? buildNotebookContext(selectedContext.subject) : '';
      // actualAttachments lets the PromptInput pass fresh attachments that haven't
      // flushed to React state yet when handleSend is called synchronously.
      const finalPayloadMessages = [...newMessages];
      const base64Attachments =
        sendAttachments.length > 0 ? await convertFilesToBase64(sendAttachments) : [];
      if (base64Attachments.length > 0) {
        const lastMsg = finalPayloadMessages[finalPayloadMessages.length - 1];
        const preview = await Promise.all(
          attachmentPreviewData.map(async (file) => {
            const matched = base64Attachments.find((att) => att.fileName === file.fileName);
            const b64 = matched?.data || '';
            const fullDataUrl = b64
              ? `data:${file.mimeType || 'application/octet-stream'};base64,${b64}`
              : file.data;

            // Compress large image previews to a compact thumbnail so they persist safely in chat history
            let displayData = fullDataUrl;
            if (
              file.kind === 'image' &&
              fullDataUrl.startsWith('data:image/') &&
              fullDataUrl.length > 250_000
            ) {
              try {
                const compressed = await new Promise<string>((resolve) => {
                  const img = new Image();
                  img.onload = () => {
                    const maxDim = 480;
                    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                    const canvas = document.createElement('canvas');
                    canvas.width = Math.max(1, Math.round(img.width * scale));
                    canvas.height = Math.max(1, Math.round(img.height * scale));
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return resolve(fullDataUrl);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL('image/jpeg', 0.72));
                  };
                  img.onerror = () => resolve(fullDataUrl);
                  img.src = fullDataUrl;
                });
                displayData = compressed;
              } catch {
                displayData = fullDataUrl;
              }
            }

            return {
              ...file,
              data: displayData,
              text: matched?.text,
            };
          })
        );
        Object.assign(lastMsg, { attachments: preview });
        const updatedWithPreviews = newMessages.map((m) =>
          m.id === userMsg.id ? { ...m, attachments: preview } : m
        );
        // Update React state and persist compact image thumbnails immediately
        setMessages((prev) =>
          prev.map((m) => (m.id === userMsg.id ? { ...m, attachments: preview } : m))
        );
        saveChatTranscript(targetChatId, updatedWithPreviews);
      }

      // If we have attachments, modify the last user message to include them
      if (base64Attachments.length > 0) {
        const lastMsg = finalPayloadMessages[finalPayloadMessages.length - 1];
        // Store original string for UI, but payload will have array format
        Object.assign(lastMsg, { _attachments: base64Attachments });
      }

      // Read the BYOK key to send as Authorization header fallback
      const byokKey =
        typeof window !== 'undefined'
          ? localStorage.getItem('user_openrouter_key') ||
            document.cookie
              .split('; ')
              .find((r) => r.startsWith('user_openrouter_key='))
              ?.split('=')[1]
              ?.replace(/^"|"$/g, '') ||
            ''
          : '';

      const fetchHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (byokKey) {
        // Send as Authorization header so server can pick it up even if cookie isn't set
        fetchHeaders['Authorization'] = `Bearer ${byokKey}`;
      }

      const localTranscripts = getAllChatTranscripts();
      const localUserPatterns = buildRecurringUserPatternContext(
        Object.entries(localTranscripts).map(([id, transcript]) => ({ id, messages: transcript })),
        targetChatId
      );
      let skillPermissions: SkillPermissionPreferences = {};
      try {
        const savedPermissions = localStorage.getItem(skillPermissionStorageKey(currentUserId));
        if (savedPermissions) skillPermissions = JSON.parse(savedPermissions);
      } catch {
        skillPermissions = {};
      }

      // Cancel any stale in-flight request before opening a new stream.
      chatAbortControllerRef.current?.abort();
      const abortController = new AbortController();
      chatAbortControllerRef.current = abortController;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: fetchHeaders,
        signal: abortController.signal,
        body: JSON.stringify({
          messages: finalPayloadMessages,
          agentRun,
          chatId: targetChatId,
          userPatterns: localUserPatterns,
          mode,
          subject: isStudyMode ? selectedContext.subject : undefined,
          unit: isStudyMode ? selectedContext.unit : undefined,
          model: isGuest ? 'emate' : selectedModel,
          notebookContext,
          isGeneralChat: !isStudyMode,
          attachments: base64Attachments,
          credits: guestCreditsSent, // sent for the server-side guest guard
          userApiKey: byokKey || undefined,
          skillPermissions,
        }),
      });

      if (res.headers.has('X-Guest-Remaining')) {
        serverBalance = Number(res.headers.get('X-Guest-Remaining'));
        if (res.status === 402) {
          setGuestCredits(0);
          setGuestCreditsState(0);
        }
      }
      // Clear attachments immediately after sending
      setAttachedFiles([]);
      setPreviewUrls([]);

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const statusFallback =
          res.status === 504
            ? 'The response timed out before finishing. Click Regenerate to try again.'
            : res.status === 502 || res.status === 503
              ? 'The AI service is momentarily busy. Click Regenerate to try again.'
              : res.status === 429
                ? 'Too many requests right now. Please wait a moment and click Regenerate.'
                : `Could not generate a response (${res.status}). Please try again.`;
        const msg = data.error || statusFallback;
        // FIX 3: Do NOT fire toast.error(msg) to avoid duplicate notification surface; render inline in chat only
        throw new Error(msg);
      }

      let initialCitations: import('@/lib/prompts').Citation[] = [];
      const citationsHeader = res.headers.get('X-Citations');
      if (citationsHeader) {
        try {
          initialCitations = JSON.parse(decodeURIComponent(citationsHeader));
        } catch {
          // Ignore header parse error
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          mode,
          timestamp: formatTimestamp(),
          subject: selectedContext.subject,
          isGeneralChat: !isStudyMode,
          citations: initialCitations.length > 0 ? initialCitations : undefined,
        },
      ]);

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No response body stream available.');

      const decoder = new TextDecoder();
      let studyPack: Result | undefined;
      let activeCitations = initialCitations;
      let sseBuffer = '';
      let streamRafId: number | null = null;
      const scheduleContentFlush = () => {
        if (streamRafId !== null) return;
        streamRafId = window.requestAnimationFrame(() => {
          streamRafId = null;
          const snapshot = accumulatedText;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, content: snapshot } : m))
          );
        });
      };
      const flushContentNow = () => {
        if (streamRafId !== null) {
          window.cancelAnimationFrame(streamRafId);
          streamRafId = null;
        }
        const snapshot = accumulatedText;
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? { ...m, content: snapshot } : m))
        );
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split(/\r?\n\r?\n/);
        sseBuffer = lines.pop() ?? '';

        for (let line of lines) {
          line = line.trim();
          if (!line || line.startsWith(':')) continue;
          if (line.startsWith('data:')) {
            const dataStr = line.replace(/^data:\s*/, '');
            if (dataStr === '[DONE]') continue;
            const parsed = parseChatStreamEvent(dataStr);
            if (parsed) {
              if (parsed.type === 'study_pack' && agentRun) {
                studyPack = parsed.result;
              } else if (parsed.type === 'skill') {
                setAgentSkillStatus(`Using ${parsed.name}`);
              } else if (parsed.type === 'skill_notice') {
                setAgentSkillStatus(parsed.message);
              } else if (parsed.type === 'skill_tool') {
                setAgentSkillStatus(`${parsed.success ? 'Used' : 'Could not use'} ${parsed.tool}`);
              } else if (parsed.type === 'model') {
                // Do not disrupt guest users or users who explicitly chose the 'emate' flagship mesh
                if (!isGuest && selectedModel !== 'emate') {
                  const workingModel = MODELS.find((item) => item.id === parsed.model);
                  if (workingModel) setSelectedModel(workingModel.id);
                }
              } else if (parsed.type === 'citations') {
                activeCitations = parsed.citations as import('@/lib/prompts').Citation[];
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? { ...m, citations: activeCitations } : m
                  )
                );
              } else if (parsed.type === 'error') {
                flushContentNow();
                throw new Error(parsed.message);
              } else if (parsed.type === 'content') {
                // Response generation was successful, now deduct credit
                deductCreditOnSuccess();
                accumulatedText += parsed.text;
                scheduleContentFlush();
              }
            }
          }
        }
      }

      // Flush any remaining buffer content
      if (
        sseBuffer.trim() &&
        sseBuffer.trim() !== 'data: [DONE]' &&
        sseBuffer.startsWith('data: ')
      ) {
        const dataStr = sseBuffer.replace(/^data:\s*/, '');
        const event = parseChatStreamEvent(dataStr);
        if (event?.type === 'content') {
          deductCreditOnSuccess();
          accumulatedText += event.text;
        } else if (event?.type === 'error') {
          flushContentNow();
          throw new Error(event.message);
        }
      }

      flushContentNow();

      if (!accumulatedText.trim()) {
        throw new Error('The model returned an empty response. Please try again.');
      }

      let agentFields: Partial<ChatMessage> = {};
      if (studyPack && !abortController.signal.aborted) {
        setAgentSkillStatus('Saving study materials');
        try {
          const { materialize } = await import('@/lib/study-agent/materialize');
          agentFields = await materialize(
            studyPack,
            assistantMsgId,
            selectedContext.subject,
            abortController.signal
          );
        } catch {
          agentFields = { studyNotice: 'Some items could not be saved on this device.' };
        }
        if (sessionIdRef.current === targetChatId) {
          const finished: ChatMessage = {
            id: assistantMsgId,
            role: 'assistant',
            content: accumulatedText,
            mode,
            timestamp: formatTimestamp(),
            subject: selectedContext.subject,
            isGeneralChat: !isStudyMode,
            ...agentFields,
          };
          setMessages((prev) => {
            if (prev.some((m) => m.id === assistantMsgId)) {
              return prev.map((m) => (m.id === assistantMsgId ? { ...m, ...finished } : m));
            }
            return prev.at(-1)?.id === userMsg.id ? [...prev, finished] : prev;
          });
        }
      }
      // Persist the completed transcript
      saveChatTranscript(targetChatId, [
        ...messages,
        userMsg,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: accumulatedText,
          ...agentFields,
          mode,
          timestamp: formatTimestamp(),
          subject: selectedContext.subject,
          isGeneralChat: !isStudyMode,
          citations: activeCitations.length > 0 ? activeCitations : undefined,
        },
      ]);

      if (selectedContext.subject && accumulatedText) {
        appendToNotebook(
          selectedContext.subject,
          `Q: ${content.slice(0, 200)}${content.length > 200 ? '...' : ''}\nA: ${accumulatedText.slice(0, 300)}${accumulatedText.length > 300 ? '...' : ''}`,
          'ai'
        );
      }

      // Extract code blocks from finished response and attach as structured OutputBlock[]
      // so CodeManifestCard can render multi-file download tabs automatically.
      const { codeBlocks: extractedBlocks } = extractCodeBlocks(accumulatedText);
      if (extractedBlocks.length >= 1) {
        const hasFilenames = extractedBlocks.some((b) => b.filename);
        const hasMultipleBlocks = extractedBlocks.length > 1;
        // Only attach structured block when there are named files or multiple code blocks
        if (hasFilenames || hasMultipleBlocks) {
          const outputBlock: import('@/lib/multimodal/types').CodeOutputBlock = {
            id: `${assistantMsgId}-code`,
            type: 'code',
            language: extractedBlocks[0].language,
            code: extractedBlocks[0].code,
            files: extractedBlocks.map((b) => ({
              filename:
                b.filename ||
                `snippet.${b.language === 'typescript' ? 'ts' : b.language === 'python' ? 'py' : b.language === 'javascript' ? 'js' : 'txt'}`,
              language: b.language,
              content: b.code,
            })),
            timestamp: new Date().toISOString(),
          };
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantMsgId ? { ...m, blocks: [outputBlock] } : m))
          );
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        return;
      }
      const rawMsg = err.message || 'Failed to connect to server.';

      // Restore the user's prompt if the request failed before any content arrived.
      if (!accumulatedText.trim() && !isSystemAction) {
        setInputValue(content);
      }

      // If the chat history ALREADY contains an OpenRouter API key error,
      // render a concise, non-disruptive 1-line note instead of repeating full error block.
      const isOpenRouterError = rawMsg.toLowerCase().includes('openrouter');
      const alreadyHasOpenRouterError = messages.some(
        (m) => m.role === 'assistant' && m.content.toLowerCase().includes('openrouter')
      );

      const displayContent =
        isOpenRouterError && alreadyHasOpenRouterError
          ? '⚠️ OpenRouter account connection required to continue.'
          : rawMsg;
      const assistantContent = accumulatedText.trim()
        ? `${accumulatedText}\n\n⚠️ *[Response interrupted: ${displayContent}]*`
        : displayContent;

      setMessages((prev) => {
        const existing = prev.find((m) => m.id === assistantMsgId);
        if (existing) {
          if (existing.content.trim().length > 0) {
            // Partial text already rendered: preserve it and append error notice
            return prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: assistantContent,
                  }
                : m
            );
          } else {
            // No content yet: display the error message in the bubble
            return prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: assistantContent,
                  }
                : m
            );
          }
        }
        return [
          ...prev,
          {
            id: assistantMsgId,
            role: 'assistant',
            content: assistantContent,
            mode,
            timestamp: formatTimestamp(),
            subject: selectedContext.subject,
            isGeneralChat: !isStudyMode,
          },
        ];
      });
      saveChatTranscript(targetChatId, [
        ...newMessages,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: assistantContent,
          mode,
          timestamp: formatTimestamp(),
          subject: selectedContext.subject,
          isGeneralChat: !isStudyMode,
        },
      ]);
    } finally {
      if (agentRun) setAgentSkillStatus('');
      chatAbortControllerRef.current = null;
      sendInFlightRef.current = false;
      setIsStreaming(false);
    }
  };

  return {
    handleRegenerateImage,
    handlePresentationChoice,
    handleQuizSubmission,
    handleReinforce,
    handleSend,
  };
}
