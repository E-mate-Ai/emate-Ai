import { buildDocumentContext } from './chatSuggestions';

import type { ChatMessage } from './AITopperChatScreen';
import { buildNotebookContext } from '@/lib/notebook';
import { saveChatSession, saveChatTranscript } from '@/lib/chatHistory';
import { toast } from 'sonner';

import { type useChatWorkspace, createMessageId } from './useChatWorkspace';
export function createDocumentActions(workspace: ReturnType<typeof useChatWorkspace>) {
  const {
    messages,
    setMessages,
    mode,
    selectedContext,
    selectedModel,
    setInputValue,
    isStreaming,
    setIsStreaming,
    setHeavyLoading,
    isStudyMode,
    isGuest,
    setIsArtifactsOpen,
    setSelectedArtifactId,
    pendingQuestionScrollRef,
    sendInFlightRef,
    sessionIdRef,
  } = workspace;
  // ── Document Generation ────────────────────────────────────────────────────

  /** Generate a document (DOCX / PPTX) and attach it to the chat as an artifact. */
  const handleDocumentSend = async (
    prompt: string,
    format: 'docx' | 'pptx',
    continuation?: {
      assistantMessageId: string;
      originalPrompt: string;
      audience: string;
      baseMessages?: ChatMessage[];
    }
  ) => {
    if (!prompt.trim() || isStreaming) return;
    const formatTimestamp = () => {
      try {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch (_) {
        return '';
      }
    };

    const userMsg: ChatMessage | null = continuation
      ? null
      : {
          id: createMessageId(),
          role: 'user' as const,
          content: prompt,
          mode,
          timestamp: formatTimestamp(),
          subject: selectedContext.subject,
          isGeneralChat: !isStudyMode,
        };

    const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const assistantMsg: ChatMessage = {
      id: continuation?.assistantMessageId ?? createMessageId(),
      role: 'assistant',
      content: continuation
        ? `Building it now — a ${continuation.audience} presentation. I’ll share it here as soon as it’s ready.`
        : '',
      mode,
      timestamp: formatTimestamp(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
      generatedDoc: {
        id: docId,
        title:
          (continuation?.originalPrompt ?? prompt).length > 60
            ? (continuation?.originalPrompt ?? prompt).slice(0, 57) + '…'
            : (continuation?.originalPrompt ?? prompt),
        content: '',
        format,
        status: 'generating',
      },
    };

    const priorMessages = continuation?.baseMessages ?? messages;
    if (userMsg) pendingQuestionScrollRef.current = userMsg.id;
    const queuedMessages = continuation
      ? priorMessages.some((message) => message.id === continuation.assistantMessageId)
        ? priorMessages.map((message) =>
            message.id === continuation.assistantMessageId ? assistantMsg : message
          )
        : [...priorMessages, assistantMsg]
      : [...priorMessages, userMsg!, assistantMsg];
    setMessages(queuedMessages);
    setInputValue('');
    setIsStreaming(true);
    setHeavyLoading({
      active: true,
      type: format,
      states:
        format === 'pptx'
          ? [
              'Researching topic',
              'Structuring slides',
              'Writing content',
              'Designing layout',
              'Building presentation',
            ]
          : [
              'Researching topic',
              'Drafting document',
              'Formatting sections',
              'Finalising document',
            ],
    });

    if (!isGuest) {
      void saveChatSession({
        id: sessionIdRef.current,
        title:
          (continuation?.originalPrompt ?? prompt).length > 60
            ? `${(continuation?.originalPrompt ?? prompt).slice(0, 57)}…`
            : (continuation?.originalPrompt ?? prompt),
        subject: selectedContext.subject,
        unit: selectedContext.unit,
        mode,
        timestamp: Date.now(),
      });
      void saveChatTranscript(sessionIdRef.current, queuedMessages);
    }

    const userApiKey =
      typeof window !== 'undefined'
        ? localStorage.getItem('user_openrouter_key') ||
          (document.cookie
            .split('; ')
            .find((row) => row.startsWith('user_openrouter_key='))
            ?.split('=')[1] ??
            '')
        : '';

    try {
      const docHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userApiKey) docHeaders['Authorization'] = `Bearer ${userApiKey}`;

      const res = await fetch('/api/generate-document', {
        method: 'POST',
        headers: docHeaders,
        body: JSON.stringify({
          prompt,
          format,
          model: selectedModel || 'emate',
          userApiKey,
          recentContext: buildDocumentContext(
            continuation
              ? priorMessages.filter((message) => message.id !== continuation.assistantMessageId)
              : priorMessages
          ),
          notebookContext: isStudyMode ? buildNotebookContext(selectedContext.subject) : '',
          subject: selectedContext.subject,
          unit: selectedContext.unit,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Document generation failed (${res.status})`);
      }

      const { content, title, wordCount } = data as {
        content: string;
        title: string;
        wordCount: number;
      };

      const assistantNarration =
        format === 'pptx'
          ? `I have crafted **${title}**. Open it in the Files panel to preview the cover and slides, or download the PowerPoint (.pptx).`
          : `I have prepared a comprehensive document for **${title}**. You can download the complete Word document (.docx) or view the structured sections below.`;

      const completedMessages: ChatMessage[] = queuedMessages.map((m) => {
        if (m.id !== assistantMsg.id || !m.generatedDoc) return m;
        return {
          ...m,
          content: assistantNarration,
          generatedDoc: {
            ...m.generatedDoc,
            title,
            content,
            wordCount,
            status: 'done' as const,
          },
        };
      });
      setMessages(completedMessages);
      void saveChatTranscript(sessionIdRef.current, completedMessages);
      if (format === 'pptx') setSelectedArtifactId(docId);
      setIsArtifactsOpen(true);
    } catch (err) {
      const msg = err?.message || 'Document generation failed. Please try again.';
      toast.error(msg);
      const failedMessages: ChatMessage[] = queuedMessages.map((m) => {
        if (m.id !== assistantMsg.id || !m.generatedDoc) return m;
        return {
          ...m,
          content: msg,
          generatedDoc: { ...m.generatedDoc, status: 'error' as const, errorMessage: msg },
        };
      });
      setMessages(failedMessages);
      if (!isGuest) void saveChatTranscript(sessionIdRef.current, failedMessages);
    } finally {
      setIsStreaming(false);
      setHeavyLoading({ active: false, type: null, states: [] });
    }
  };

  const handlePresentationChoice = async (
    assistantMessageId: string,
    originalPrompt: string,
    choice: 'college' | 'overview' | 'technical'
  ) => {
    if (sendInFlightRef.current || isStreaming) return;
    const requestMessage = messages.find((message) => message.id === assistantMessageId);
    if (!requestMessage?.presentationRequest || requestMessage.presentationRequest.selected) return;
    sendInFlightRef.current = true;
    const audienceGuidance = {
      college:
        'Create this for a college class. Assume an undergraduate student audience, explain key concepts clearly, and include useful examples and classroom takeaways.',
      overview:
        'Create a general-audience overview. Keep it accessible, explain the essentials without assuming prior expertise, and focus on the big picture.',
      technical:
        'Create a technical deep dive for readers with relevant technical background. Include precise terminology, mechanisms, architectures or methods, tradeoffs, and limitations.',
    }[choice];
    const audienceLabel = {
      college: 'college-level',
      overview: 'general overview',
      technical: 'technical deep dive',
    }[choice];

    const selectedMessages = messages.map((message) =>
      message.id === assistantMessageId
        ? { ...message, presentationRequest: { prompt: originalPrompt, selected: choice } }
        : message
    );
    const choiceLabel = {
      college: 'For a college class',
      overview: 'Just a general overview',
      technical: 'A technical deep dive',
    }[choice];
    const choiceMessage: ChatMessage = {
      id: createMessageId(),
      role: 'user' as const,
      content: choiceLabel,
      mode,
      timestamp: new Date().toISOString(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
    };
    const presentationMessages = [...selectedMessages, choiceMessage];
    setMessages(presentationMessages);
    void saveChatTranscript(sessionIdRef.current, presentationMessages);
    try {
      await handleDocumentSend(
        `${originalPrompt}\n\nPresentation audience and depth: ${audienceGuidance}`,
        'pptx',
        {
          assistantMessageId: createMessageId(),
          originalPrompt,
          audience: audienceLabel,
          baseMessages: presentationMessages,
        }
      );
    } finally {
      sendInFlightRef.current = false;
    }
  };

  return { handleDocumentSend, handlePresentationChoice };
}
