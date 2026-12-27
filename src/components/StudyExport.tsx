'use client';
import { useState } from 'react';
import type { MCQQuiz } from '@/lib/agents/types';
import type { FlashcardDeck } from '@/lib/flashcards/types';
import type { StudyPlan } from '@/lib/studyPlan';
import { formats, type Format, type Result } from '@/lib/study-agent/plan';
import { downloadStored } from '@/lib/study-agent/fileStore';
type Input = { quiz: MCQQuiz } | { deck: FlashcardDeck } | { plan: StudyPlan };
function snapshot(value: Input, format: Format): Result {
  const base: Result = {
    formats: [format],
    title: 'Study material',
    answer: '',
    questions: [],
    cards: [],
    days: [],
    sources: [],
    review: 'Exported from saved study material. No additional AI review.',
  };
  if ('quiz' in value)
    return {
      ...base,
      title: value.quiz.subject + ' quiz',
      answer: value.quiz.unit,
      questions: value.quiz.questions,
    };
  if ('deck' in value)
    return { ...base, title: value.deck.title, answer: value.deck.topic, cards: value.deck.cards };
  const { formData, aiResponse, structured } = value.plan;
  return {
    ...base,
    title: formData.examName,
    answer: aiResponse,
    days:
      format === 'csv' || format === 'xls'
        ? structured?.weeklyRoadmap.map((d) => d.tasks.join(' · ')) || []
        : [],
  };
}

export default function StudyExport(input: Input) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  async function save(format: Format) {
    if (busy || !formats.includes(format)) return;
    setBusy(true);
    setNote('');
    try {
      const { saveFiles } = await import('@/lib/study-agent/materialize');
      const { files, notices } = await saveFiles(
        snapshot(input, format),
        crypto.randomUUID(),
        new AbortController().signal
      );
      if (files[0]) await downloadStored(files[0]);
      setNote(notices.join(' '));
    } catch {
      setNote('The export could not be downloaded on this device.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="inline-flex max-w-full flex-wrap items-center gap-1">
      <select
        value=""
        aria-label="Export study material"
        disabled={busy}
        onChange={(e) => void save(e.target.value as Format)}
        className="cursor-pointer rounded-full border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
      >
        <option value="" disabled>
          {busy ? 'Saving…' : 'Export'}
        </option>
        {formats.map((f) => (
          <option key={f} value={f}>
            {f.toUpperCase()}
          </option>
        ))}
      </select>
      {note && (
        <span role="status" className="max-w-48 text-xs">
          {note}
        </span>
      )}
    </div>
  );
}
