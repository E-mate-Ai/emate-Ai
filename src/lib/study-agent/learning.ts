import type { MCQQuiz, MCQSubmission } from '../agents/types';

type Attempt = { quiz?: MCQQuiz; quizSubmission?: MCQSubmission };
// Recompute from the latest submitted attempts so deleting a transcript removes its signal.
export function quizPriorities(groups: Attempt[][], subjects?: string[]) {
  const seen = new Set<string>();
  const topics = new Map<string, { topic: string; missed: number; attempts: number }>();
  const allowed = subjects?.map((s) => s.toLowerCase().trim());
  for (const group of groups) {
    if (!Array.isArray(group)) continue;
    for (const turn of [...group].reverse()) {
      const quiz = turn?.quiz,
        answer = turn?.quizSubmission;
      if (
        !quiz ||
        !answer?.answers ||
        quiz.id !== answer.quizId ||
        seen.has(quiz.id) ||
        !Array.isArray(quiz.questions)
      )
        continue;
      if (allowed && !allowed.includes(String(quiz.subject).toLowerCase().trim())) continue;
      seen.add(quiz.id);
      for (const q of quiz.questions) {
        if (!q) continue;
        const choice = answer.answers[q.id];
        if (
          !Number.isInteger(choice) ||
          choice < 0 ||
          choice > 3 ||
          !Number.isInteger(q?.correctAnswer)
        )
          continue;
        const topic = String(q.topicTag || quiz.unit || quiz.subject)
          .replace(/[^\p{L}\p{N} .-]/gu, ' ')
          .trim()
          .slice(0, 70);
        if (!topic) continue;
        const key = topic.toLowerCase();
        const record = topics.get(key) || { topic, missed: 0, attempts: 0 };
        if (record.attempts >= 8) continue;
        record.attempts++;
        if (choice !== q.correctAnswer) record.missed++;
        topics.set(key, record);
      }
    }
  }
  return [...topics.values()]
    .filter((item) => item.missed > 0)
    .sort((a, b) => b.missed / b.attempts - a.missed / a.attempts || b.missed - a.missed)
    .slice(0, 4);
}
