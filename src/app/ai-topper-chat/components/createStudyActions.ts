import { cleanQuizTopic } from './quizIntent';

import type { ChatMessage } from './AITopperChatScreen';
import { buildNotebookContext } from '@/lib/notebook';
import { saveChatTranscript } from '@/lib/chatHistory';
import { toast } from 'sonner';

import type { MCQQuiz, MCQSubmission } from '@/lib/agents/types';

import { type useChatWorkspace } from './useChatWorkspace';
export function createStudyActions(workspace: ReturnType<typeof useChatWorkspace>) {
  const {
    messages,
    setMessages,
    mode,
    selectedContext,
    isStreaming,
    isStudyMode,
    quizLoading,
    setQuizLoading,
    lastQuizRef,
    sessionIdRef,
  } = workspace;
  // ── Quiz / Study Agent Orchestrator ────────────────────────────────────────

  const handleQuizTrigger = async (
    prompt: string,
    targetChatId: string,
    placeholderId: string,
    baseMessages: ChatMessage[]
  ) => {
    if (quizLoading || isStreaming) return;
    setQuizLoading(true);

    try {
      const notebookContext = isStudyMode ? buildNotebookContext(selectedContext.subject) : '';
      const inferredTopic = cleanQuizTopic(prompt);
      const recentConversation = baseMessages
        .slice(0, -2)
        .filter((message) => message.content.trim())
        .slice(-6)
        .map((message) => `${message.role === 'user' ? 'Student' : 'Tutor'}: ${message.content}`)
        .join('\n\n');
      const recentTopic =
        [...baseMessages.slice(0, -2)]
          .reverse()
          .map((message) => (message.role === 'user' ? cleanQuizTopic(message.content) : ''))
          .find((t) => t.length > 1) || '';
      const quizTopic = inferredTopic || selectedContext.subject || recentTopic || 'General Study';
      const quizSubject = selectedContext.subject || quizTopic || 'General Study';
      const quizContext = [
        notebookContext ? `Notebook material:\n${notebookContext}` : '',
        recentConversation ? `Recent conversation context:\n${recentConversation}` : '',
      ]
        .filter(Boolean)
        .join('\n\n')
        .slice(-8000);

      if (
        !inferredTopic &&
        !selectedContext.subject &&
        !selectedContext.unit &&
        !notebookContext &&
        !recentConversation
      ) {
        const next = baseMessages.map((message) =>
          message.id === placeholderId
            ? { ...message, content: 'What topic would you like me to quiz you on?' }
            : message
        );
        setMessages(next);
        void saveChatTranscript(targetChatId, next);
        return;
      }

      const userApiKey =
        typeof window !== 'undefined'
          ? localStorage.getItem('user_openrouter_key') ||
            document.cookie
              .split('; ')
              .find((row) => row.startsWith('user_openrouter_key='))
              ?.split('=')[1]
              ?.replace(/^"|"$/g, '') ||
            ''
          : '';

      const res = await fetch('/api/agents/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: quizSubject,
          unit: selectedContext.unit || quizTopic,
          count: 5,
          difficulty: 'medium',
          notebookContext: quizContext,
          userApiKey: userApiKey || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to generate quiz');
      }

      const quiz: MCQQuiz = await res.json();
      lastQuizRef.current = quiz;
      const assistantMsg: ChatMessage = {
        id: placeholderId,
        role: 'assistant',
        content: '',
        mode,
        timestamp: new Date().toISOString(),
        subject: quiz.subject,
        quiz,
      };
      const next = baseMessages.map((message) =>
        message.id === placeholderId ? assistantMsg : message
      );
      setMessages(next);
      void saveChatTranscript(targetChatId, next);
    } catch (err) {
      const errorMessage = err.message || 'Could not generate quiz. Please try again.';
      toast.error(errorMessage);
      const next = baseMessages.map((message) =>
        message.id === placeholderId
          ? { ...message, content: `I couldn't create the quiz: ${errorMessage}` }
          : message
      );
      setMessages(next);
      void saveChatTranscript(targetChatId, next);
    } finally {
      setQuizLoading(false);
    }
  };

  const FLASHCARD_REQUEST = /(?:^\/flashcards?\b|\b(?:flashcards?|flash-cards?|flash cards?)\b)/i;
  const FLASHCARD_META_QUESTION =
    /\b(?:how (?:do|can) (?:i|we)|how to|explain how to|what is the process to)\b.{0,40}\b(?:generate|create|make|prepare)\b/i;

  const handleFlashcardTrigger = async (
    prompt: string,
    targetChatId: string,
    placeholderId: string,
    baseMessages: ChatMessage[]
  ) => {
    if (isStreaming) return;

    try {
      const inferredTopic = prompt
        .replace(/^\/flashcards?\s*/i, '')
        .replace(
          /\b(?:can you|could you|please|make me|give me|make|generate|create|prepare|show|start|flashcards?|flash-cards?|flash cards?|cards?|a|an|some|deck|of|about|on|for me)\b/gi,
          ' '
        )
        .replace(/\s+/g, ' ')
        .trim();

      const recentTopic = [...baseMessages.slice(0, -2)]
        .reverse()
        .find((message) => message.role === 'user')
        ?.content.trim();

      const flashcardTopic =
        inferredTopic || selectedContext.subject || recentTopic || 'General Study';

      const userApiKey =
        typeof window !== 'undefined'
          ? localStorage.getItem('user_openrouter_key') ||
            document.cookie
              .split('; ')
              .find((row) => row.startsWith('user_openrouter_key='))
              ?.split('=')[1]
              ?.replace(/^"|"$/g, '') ||
            ''
          : '';

      const res = await fetch('/api/flashcards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: flashcardTopic,
          subject: selectedContext.subject || flashcardTopic,
          count: 5,
          difficulty: 'intermediate',
          learningMode: 'visual_learning',
          userApiKey: userApiKey || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to generate flashcards');
      }

      const { deck } = await res.json();
      const assistantMsg: ChatMessage = {
        id: placeholderId,
        role: 'assistant',
        content: '',
        mode,
        timestamp: new Date().toISOString(),
        subject: deck.subject,
        flashcardDeck: deck,
      };

      const next = baseMessages.map((message) =>
        message.id === placeholderId ? assistantMsg : message
      );
      setMessages(next);
      void saveChatTranscript(targetChatId, next);
    } catch (err) {
      const errorMessage = err.message || 'Could not generate flashcards. Please try again.';
      toast.error(errorMessage);
      const next = baseMessages.map((message) =>
        message.id === placeholderId
          ? { ...message, content: `I couldn't create the flashcards: ${errorMessage}` }
          : message
      );
      setMessages(next);
      void saveChatTranscript(targetChatId, next);
    }
  };

  const handleQuizSubmission = (submission: MCQSubmission, quiz: MCQQuiz, messageId: string) => {
    lastQuizRef.current = quiz;

    const next = messages.map((message) =>
      message.id === messageId
        ? {
            ...message,
            quizSubmission: submission,
          }
        : message
    );
    setMessages(next);
    void saveChatTranscript(sessionIdRef.current, next);
  };

  return {
    handleQuizTrigger,
    handleFlashcardTrigger,
    FLASHCARD_REQUEST,
    FLASHCARD_META_QUESTION,
    handleQuizSubmission,
  };
}
