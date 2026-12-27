export const formats = ['md', 'pdf', 'docx', 'pptx', 'csv', 'xls'] as const;
export type Format = (typeof formats)[number];
export type Plan = {
  cards: number;
  questions: number;
  days: number;
  formats: Format[];
  verifyOnly: boolean;
};
export type Pack = {
  title: string;
  answer: string;
  cards: { front: string; back: string }[];
  questions: {
    question: string;
    options: [string, string, string, string];
    correctAnswer: number;
    explanation: string;
  }[];
  days: string[];
};
export type Result = Pack & {
  formats: Format[];
  review: string;
  sources: { source: string; quote: string }[];
};
export function planRequest(input: string): Plan | null {
  const text = input.trim().toLowerCase();
  const verifyOnly = /^\/verify\b/.test(text);
  const explicit = /^\/agent\b/.test(text);
  if (verifyOnly) return { verifyOnly, cards: 0, questions: 0, days: 0, formats: [] };
  if (
    !explicit &&
    (!/\b(create|make|prepare|build|write|generate|give|export|save|summari[sz]e|download)\b/.test(
      text
    ) ||
      /^(?:how|why|what|can i|do not|don't)\b/.test(text))
  )
    return null;
  const cards = /\bflash\s*cards?\b/.test(text);
  const questions = /\b(quiz(?:zes)?|mcqs?|practice questions?)\b/.test(text);
  const schedule = /\b(study plan|revision (?:plan|schedule)|timetable)\b/.test(text);
  const files: Format[] = [];
  if (
    (/\bpdf\b/.test(text) &&
      !/(?:from|read|my|attached|this|the)\s+(?:the\s+)?(?:\d+\s+)?pdfs?\b/.test(text)) ||
    /\b(?:export|as|to|into|save)\s+(?:a\s+)?pdf\b/.test(text)
  )
    files.push('pdf');
  if (/\b(docx|word document|word file)\b/.test(text)) files.push('docx');
  if (/\b(pptx?|powerpoint|presentation|slides)\b/.test(text)) files.push('pptx');
  if (/\b(csv)\b/.test(text)) files.push('csv');
  if (/\b(xls|excel|spreadsheet)\b/.test(text)) files.push('xls');
  if (/\b(markdown|md file)\b/.test(text)) files.push('md');
  const count =
    Number(cards) +
    Number(questions) +
    Number(schedule) +
    files.length +
    Number(/\b(summary|summari[sz]e|study guide)\b/.test(text));
  const fileExport = files.length > 0 && /\b(export|save|download)\b/.test(text);
  if (
    !explicit &&
    ((!fileExport && count < 2) || /\b(?:don't|without|do not|instead of)\b/.test(text))
  )
    return null;
  return {
    verifyOnly,
    cards: cards ? Number(text.match(/(\d+)\s+flash\s*cards?/)?.[1] || 5) : 0,
    questions: questions
      ? Number(text.match(/(\d+)[ -]+(?:quiz|mcqs?|(?:practice )?questions?)/)?.[1] || 5)
      : 0,
    days: schedule ? Number(text.match(/(\d+)[ -]+days?\b/)?.[1] || 7) : 0,
    formats: files.length ? files : ['md'],
  };
}
function validText(x: unknown): x is string {
  return typeof x === 'string' && Boolean(x.trim()) && x.length <= 16000;
}
function unique(items: string[]) {
  return new Set(items.map((x) => x.trim().toLowerCase())).size === items.length;
}
export function validPack(value: unknown, plan?: Plan): value is Pack {
  if (!value || typeof value !== 'object') return false;
  const p = value as Pack;
  if (!validText(p.title) || p.title.length > 140 || !validText(p.answer)) return false;
  if (!Array.isArray(p.cards) || !Array.isArray(p.questions) || !Array.isArray(p.days))
    return false;
  if (p.cards.length > 40 || p.questions.length > 30 || p.days.length > 31) return false;
  if (
    plan &&
    (p.cards.length !== plan.cards ||
      p.questions.length !== plan.questions ||
      p.days.length !== plan.days)
  )
    return false;
  return (
    p.cards.every((c) => validText(c?.front) && validText(c.back)) &&
    unique(p.cards.map((c) => c.front)) &&
    p.questions.every(
      (q) =>
        validText(q?.question) &&
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        q.options.every(validText) &&
        unique(q.options) &&
        Number.isInteger(q.correctAnswer) &&
        q.correctAnswer >= 0 &&
        q.correctAnswer < 4 &&
        validText(q.explanation)
    ) &&
    unique(p.questions.map((q) => q.question)) &&
    p.days.every(validText)
  );
}
export function validResult(value: unknown): value is Result {
  const r = value as Result;
  return (
    validPack(value) &&
    validText(r.review) &&
    Array.isArray(r.formats) &&
    r.formats.length <= formats.length &&
    r.formats.every((f) => formats.includes(f)) &&
    Array.isArray(r.sources) &&
    r.sources.every((s) => validText(s?.source) && validText(s.quote))
  );
}
export function markdown(p: Result, full = true) {
  const sections = [p.answer];
  if (p.days.length)
    sections.push(
      '## Study plan\n\n' + p.days.map((d, i) => '**Day ' + (i + 1) + '** — ' + d).join('\n\n')
    );
  if (full && p.cards.length)
    sections.push(
      '## Flashcards\n\n' + p.cards.map((c) => '**' + c.front + '**\n\n' + c.back).join('\n\n')
    );
  if (full && p.questions.length)
    sections.push(
      '## Quiz\n\n' +
        p.questions
          .map(
            (q, i) =>
              i +
              1 +
              '. ' +
              q.question +
              '\n' +
              q.options.map((o, j) => '   - ' + 'ABCD'[j] + '. ' + o).join('\n')
          )
          .join('\n\n'),
      '## Answer key\n\n' +
        p.questions
          .map((q, i) => i + 1 + '. ' + 'ABCD'[q.correctAnswer] + ' — ' + q.explanation)
          .join('\n\n')
    );
  if (p.sources.length)
    sections.push(
      '## Supporting excerpts\n\n' +
        p.sources.map((s) => '> ' + s.quote + '\n\n' + s.source).join('\n\n')
    );
  sections.push('*Review — ' + p.review + '*');
  return sections.join('\n\n');
}
