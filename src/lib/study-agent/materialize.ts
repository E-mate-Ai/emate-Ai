import type { ChatMessage } from '../chatHistory';
import { saveLocalDeck, getLocalDecks } from '../flashcards/storage';
import { saveLibraryItem, getLibraryItems } from '../library';
import { getStoredStudyPlan, saveStoredStudyPlan, type StudyPlan } from '../studyPlan';
import { buildStructuredStudyPlan } from '../studyPlannerService';
import { storeFile, removeFile, type SavedFile } from './fileStore';
import { makeFile } from './files';
import { markdown, type Result } from './plan';

export function schedule(pack: Result, subject: string, now: Date): StudyPlan {
  const date = new Date(now);
  date.setDate(date.getDate() + pack.days.length);
  const formData = {
    examName: pack.title,
    examDate: [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-'),
    subjects: [subject],
    dailyHours: 1,
    prepLevel: 'Intermediate' as const,
    topics: pack.title,
  };
  const { structured } = buildStructuredStudyPlan(formData, pack.days.length);
  structured.summary = pack.answer;
  structured.weeklyRoadmap = pack.days.map((task, i) => ({
    dayName: 'Day ' + (i + 1),
    focusTheme: pack.title,
    subjects: [subject],
    hours: 1,
    tasks: [task],
  }));
  return {
    formData,
    structured,
    aiResponse: markdown(pack, false),
    subjectProgress: { [subject]: 0 },
    generatedAt: now.toISOString(),
    completedTaskIds: [],
  };
}

export async function materialize(
  pack: Result,
  id: string,
  selectedSubject: string | undefined,
  signal: AbortSignal
) {
  const fields: Partial<ChatMessage> = {};
  const subject = selectedSubject || pack.title;
  const now = new Date(),
    createdAt = now.toISOString();
  const notices: string[] = [];
  if (signal.aborted) return fields;
  if (pack.questions.length)
    fields.quiz = {
      id: 'quiz_' + id,
      subject,
      unit: pack.title,
      createdAt,
      questions: pack.questions.map((q, i) => ({ ...q, id: id + '-q' + i, topicTag: pack.title })),
    };
  if (pack.cards.length) {
    const deck = {
      id: 'deck_' + id,
      title: pack.title,
      topic: pack.title,
      subject,
      createdAt,
      updatedAt: createdAt,
      difficulty: 'intermediate' as const,
      learningMode: 'exam_revision' as const,
      cardCount: pack.cards.length,
      cards: pack.cards.map((card, i) => ({
        id: id + '-c' + i,
        front: card.front,
        back: card.back,
        tags: [subject],
        difficulty: 'intermediate' as const,
        imageQuery: '',
      })),
    };
    fields.flashcardDeck = deck;
    saveLocalDeck(deck);
    notices.push(
      getLocalDecks().some((d) => d.id === deck.id)
        ? 'Added to Flashcards.'
        : 'Cards available in this chat only.'
    );
  }
  if (pack.days.length) {
    if (getStoredStudyPlan())
      notices.push('Your active plan was kept. The new schedule is in this chat.');
    else {
      const plan = schedule(pack, subject, now);
      saveStoredStudyPlan(plan);
      notices.push(
        getStoredStudyPlan()?.generatedAt === plan.generatedAt
          ? 'Added to Study Planner.'
          : 'Schedule available in this chat only.'
      );
    }
  }
  const saved = await saveFiles(pack, id, signal);
  fields.studyFiles = saved.files;
  fields.studyNotice = [...notices, ...saved.notices].join(' ');
  return fields;
}

export async function saveFiles(pack: Result, id: string, signal: AbortSignal) {
  const notices: string[] = [];
  const createdAt = new Date().toISOString();
  const files: SavedFile[] = [];
  const base =
    pack.title
      .replace(/[^\p{L}\p{N} _-]/gu, '')
      .trim()
      .slice(0, 72) || 'Study material';
  const requested = new Set(pack.formats);
  for (const format of requested) {
    if (signal.aborted) break;
    const file = { id: 'agent-' + id + '-' + format, name: base + '.' + format };
    try {
      const blob = await makeFile(pack, format);
      if (signal.aborted) break;
      if (!blob.size) throw Error('Empty artifact');
      await storeFile(file.id, blob);
      files.push(file);
      const old = getLibraryItems();
      const next = saveLibraryItem({
        id: file.id,
        title: pack.title,
        type: 'document',
        fileName: file.name,
        mimeType: blob.type,
        source: 'emate',
        createdAt,
        storedFile: file,
      });
      if (!next.some((x) => x.id === file.id))
        notices.push('Download ' + format.toUpperCase() + ' from this chat. The Library is full.');
      for (const item of old)
        if (item.storedFile && !next.some((x) => x.id === item.id))
          void removeFile(item.id).catch(() => undefined);
    } catch {
      notices.push(format.toUpperCase() + ' export was unavailable.');
      if (format !== 'md') requested.add('md');
    }
  }
  return { files, notices };
}
