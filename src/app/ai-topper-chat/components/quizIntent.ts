export const isQuizMetaQuestion = (text: string): boolean => {
  return (
    /\b(?:how (?:do|can) (?:i|we)|how to|explain how to|what is the process to)\b.{0,40}\b(?:generate|create|make|prepare|build|code|write)\b/i.test(
      text
    ) ||
    /\b(?:what\s+is|define|meaning\s+of|explain\s+what\s+is)\s+(?:a\s+|an\s+)?(?:quiz|test|mcq)\b/i.test(
      text
    )
  );
};

export const isQuizRequest = (raw: string): boolean => {
  const text = (raw || '').trim();
  if (!text) return false;
  if (isQuizMetaQuestion(text)) return false;

  // Slash commands
  if (/^\/(?:quiz|mcq|test)\b/i.test(text)) return true;

  // Standalone single/double keywords: "quiz", "quiz?", "a quiz", "mcq", "mcqs", "quick quiz", "pop quiz", "interactive quiz", "quiz please", "test"
  if (
    /^(?:please\s+)?(?:a\s+|an\s+|the\s+)?(?:quick\s+|pop\s+|short\s+|interactive\s+|practice\s+|mock\s+|exam\s+)?(?:quiz|quizzes|mcq|mcqs|test)\s*(?:please|now)?\??$/i.test(
      text
    )
  ) {
    return true;
  }

  // Explicit triggers
  if (
    /\b(?:quiz\s*me|test\s*me|quiz\s+(?:on|about)\b|test\s+(?:on|about)\b|mcqs?\s+(?:on|about)\b|give\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|make\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|create\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|generate\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|prepare\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|start\s+(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|take\s+(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|practice\s+(?:quiz|test|mcqs?|questions?)|ask\s+me\s+(?:some\s+|a\s+few\s+)?questions?|quiz\s+time|quiz\s+questions?|interactive\s+quiz)\b/i.test(
      text
    )
  ) {
    return true;
  }

  // [Topic] + quiz/test (e.g. "nlp quiz", "python quiz", "react mcqs", "machine learning test")
  if (/\b(?:[a-z0-9_-]+\s+){0,3}(?:quiz|quizzes|mcqs?)\b/i.test(text)) {
    return true;
  }

  // Broad want/need quiz or test
  if (
    /\b(?:quiz|test|mcqs?)\b/i.test(text) &&
    /\b(?:want|need|give|take|start|begin|do|have|practice|run|play)\b/i.test(text)
  ) {
    return true;
  }

  return false;
};

export const cleanQuizTopic = (raw: string): string => {
  return raw
    .replace(/^\/(?:quiz|mcq|test)\s*/i, '')
    .replace(
      /\b(?:can you|could you|please|quiz me|test me|give me|make me|make|generate|create|prepare|start|take|ask me|quiz|test|mcqs?|questions?|few|a|an|some|about|on|for me|tell me about|explain|what is|how does)\b/gi,
      ' '
    )
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};
