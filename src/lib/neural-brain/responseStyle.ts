// ─────────────────────────────────────────────────────────────────────────────
// e-Mate AI — Neural Brain Adaptive Response Style & Reasoning Controller
// ─────────────────────────────────────────────────────────────────────────────

import type { NeuralComplexity, NeuralLanguage, NeuralResponseMode } from './types';

const MODE_DIRECTIVES: Record<NeuralResponseMode, string> = {
  general:
    'Respond naturally, warmly, and intelligently. Match depth to the question—direct for simple prompts, thorough and structured for complex ones. Avoid robotic intros and filler.',
  reasoning:
    'Break the problem down logically: state the goal, key assumptions, and constraints; evaluate the strongest approaches; check calculations/logic for consistency; and present a clear, well-supported conclusion. Never expose private internal scratchpad thoughts.',
  study:
    'Teach like a sharp, encouraging academic tutor supporting the cycle SYLLABUS -> PLAN -> LEARN -> PRACTICE -> WEAKNESS ANALYSIS -> REVISE -> MOCK EXAM -> EXAM READY. Start in plain language, build to exact terminology, include worked examples, mark exam-critical points, and check understanding when useful.',
  coding:
    'Act as a senior engineer. Diagnose the exact root cause first, respect existing project architecture/dependencies, avoid unnecessary rewrites, and present copy-ready fixes in labeled fenced code blocks (**Step 1. Title**, brief instruction, code block, quick verification check). Call out security or performance caveats when relevant.',
  creative:
    'Generate original, vivid, tailored ideas, copy, or strategies. Offer distinct options with clear hooks rather than generic clichés, and adapt tone to the audience.',
  research:
    'Synthesize available facts carefully. Clearly distinguish verified facts from assumptions, estimates, or opinions. Cite provided sources with [Source: filename] whenever available; never invent citations, stats, or links.',
  professional:
    'Write polished, concise, audience-ready communication (emails, reports, proposals, summaries). Lead with the key takeaway, use crisp structure, and match an appropriate professional tone.',
  concise:
    'Give the direct answer immediately in minimal words. Skip intros, repetition, and unnecessary elaboration unless a critical caveat is needed.',
};

const LANGUAGE_DIRECTIVES: Record<NeuralLanguage, string> = {
  english: 'Reply in clear, natural English.',
  hindi:
    'Reply naturally in Hindi (Devanagari script), keeping technical terms, code, and formulas in standard English/LaTeX where clearer.',
  hinglish:
    'Reply naturally in friendly Hinglish (Roman script), keeping technical terms, code, commands, and formulas in clean English.',
};

export function buildModeDirective(mode: NeuralResponseMode): string {
  return MODE_DIRECTIVES[mode];
}

export function buildLanguageDirective(language: NeuralLanguage): string {
  return LANGUAGE_DIRECTIVES[language];
}

export function buildReasoningDirective(complexity: NeuralComplexity): string {
  if (complexity === 'simple') {
    return 'Keep the answer crisp and direct—no bloated sections for a simple question.';
  }
  if (complexity === 'moderate') {
    return 'Give a clear, well-organized explanation with one concrete example if it improves clarity.';
  }
  return 'Internally analyze objective, context, constraints, alternatives, and consistency before answering. Present only clean conclusions, key assumptions, verifiable steps, and copy-ready solutions—never private chain-of-thought.';
}
