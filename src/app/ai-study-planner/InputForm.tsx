'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import DeleteButton from '@/components/ui/DeleteButton';
import { Sparkles, ArrowRight } from 'lucide-react';
import { type StudyPlanFormData as FormData } from '@/lib/studyPlan';

export const EXAM_PRESETS = [
  {
    name: 'JEE / Engineering',
    subjects: ['Physics', 'Chemistry', 'Mathematics'],
    hours: 6,
    level: 'Intermediate' as const,
    topics: 'Mechanics, Electrodynamics, Organic Reactions, Calculus, Vectors',
  },
  {
    name: 'NEET / Medical',
    subjects: ['Biology', 'Chemistry', 'Physics'],
    hours: 6,
    level: 'Intermediate' as const,
    topics: 'Human Physiology, Genetics, Chemical Bonding, Optics, Modern Physics',
  },
  {
    name: 'UPSC / Civil Services',
    subjects: ['General Studies', 'Polity', 'History', 'Geography'],
    hours: 7,
    level: 'Advanced' as const,
    topics: 'Indian Constitution, Modern Indian History, Physical Geography, Current Affairs',
  },
  {
    name: 'Semester Finals',
    subjects: ['Core Major 1', 'Core Major 2', 'Elective Subject'],
    hours: 4,
    level: 'Beginner' as const,
    topics: 'Midterm concepts, assignment problems, past semester question papers',
  },
  {
    name: 'Coding & Tech Interview',
    subjects: ['Data Structures', 'Algorithms', 'System Design'],
    hours: 4,
    level: 'Intermediate' as const,
    topics: 'Dynamic Programming, Graphs, Trees, Caching, Database Indexing',
  },
];

const POPULAR_SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'History',
  'Economics',
  'English Literature',
];

// ─────────────────────────── Main Client Component ───────────────────────────

interface InputFormProps {
  form: FormData;
  setForm: React.Dispatch<React.SetStateAction<FormData>>;
  subjectInput: string;
  setSubjectInput: (v: string) => void;
  handleFormChange: (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => void;
  addSubject: (s?: string) => void;
  removeSubject: (s: string) => void;
  handleSubjectKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  handleGenerate: () => void;
  applyPreset: (p: (typeof EXAM_PRESETS)[0]) => void;
  days: number;
  loading: boolean;
  onCancel?: () => void;
}

export function InputForm({
  form,
  setForm,
  subjectInput,
  setSubjectInput,
  handleFormChange,
  addSubject,
  removeSubject,
  handleSubjectKeyDown,
  handleGenerate,
  applyPreset,
  days,
  loading,
  onCancel,
}: InputFormProps) {
  const today = new Date().toISOString().split('T')[0];
  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);

  const canProceed1 = form.dailyHours > 0;
  const canProceed2 = form.examName.trim().length > 0 && form.examDate.length > 0;
  const canProceed3 = form.subjects.length > 0;

  return (
    <div className="mx-auto max-w-5xl">
      {/* ════ CRAFT TWO-PANEL INVESTMENT CALCULATOR LAYOUT ════ */}
      <div className="overflow-hidden rounded-[32px] border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl shadow-blue-500/5 flex flex-col lg:flex-row min-h-[620px]">
        {/* ── LEFT PANEL: eMate Study Planner ── */}
        <div className="relative flex-shrink-0 lg:w-[45%] bg-gradient-to-b from-[#1e3a5f] via-[#1a2f4e] to-[#162540] dark:from-[#0a0f1e] dark:via-[#0d1527] dark:to-[#080c18] p-8 sm:p-10 flex flex-col justify-between overflow-hidden min-h-[320px] lg:min-h-0">
          {/* Soft ambient glows */}
          <div className="pointer-events-none absolute -top-20 -left-20 h-72 w-72 rounded-full bg-blue-500/15 blur-3xl" />
          <div className="pointer-events-none absolute top-1/2 -right-16 h-80 w-80 rounded-full bg-indigo-600/10 blur-[90px]" />
          <div className="pointer-events-none absolute -bottom-16 left-6 h-64 w-72 rounded-full bg-blue-400/8 blur-2xl" />

          {/* Top: Brand + close */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex flex-col gap-1 w-4">
                <span className="h-0.5 w-4 bg-white rounded-full" />
                <span className="h-0.5 w-3 bg-white/70 rounded-full" />
                <span className="h-0.5 w-4 bg-white rounded-full" />
              </div>
              <span className="text-base font-black tracking-widest text-white uppercase font-sans">
                eMate
              </span>
            </div>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-full bg-white/10 border border-white/20 backdrop-blur-md px-3 py-1 text-xs font-bold text-white/80 hover:bg-white/20 transition cursor-pointer"
              >
                ✕ Close
              </button>
            )}
          </div>

          {/* Middle: Headline + feature list + illustration */}
          <div className="relative z-10 flex flex-col gap-6 my-auto py-4">
            {/* Headline */}
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3 py-1 text-[10px] font-bold tracking-widest text-indigo-200 uppercase mb-3">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-pulse" />
                AI-Powered
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight tracking-tight">
                Your Personal
                <br />
                Study Architect
              </h2>
              <p className="mt-2 text-sm text-white/60 font-normal leading-relaxed">
                Tell us your exam, timeline & subjects — we&apos;ll build a day-by-day plan tailored
                just for you.
              </p>
            </div>

            {/* Feature rows */}
            <div className="flex flex-col gap-3">
              {[
                {
                  icon: '📅',
                  title: 'Smart daily schedule',
                  desc: 'Automatically balances subjects based on difficulty',
                },
                {
                  icon: '🎯',
                  title: 'Goal-aware pacing',
                  desc: 'Adjusts intensity as your exam date gets closer',
                },
                {
                  icon: '📊',
                  title: 'Live progress tracking',
                  desc: 'See coverage & streaks update in real time',
                },
              ].map((f) => (
                <div
                  key={f.title}
                  className="flex items-start gap-3 rounded-2xl bg-white/5 border border-white/8 px-4 py-3"
                >
                  <span className="text-lg shrink-0 mt-0.5">{f.icon}</span>
                  <div>
                    <p className="text-xs font-bold text-white">{f.title}</p>
                    <p className="text-[11px] text-white/50 mt-0.5 leading-relaxed">{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Live preview pill */}
            <div className="w-full rounded-full bg-white/10 backdrop-blur-xl border border-white/15 p-1.5 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white/15 rounded-full min-w-0 max-w-[48%]">
                <span className="text-sm shrink-0">🎯</span>
                <span className="text-[11px] font-black text-white truncate">
                  {form.examName || 'Your Exam'}
                </span>
              </div>
              <div className="h-6 w-6 rounded-full bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <span className="text-[10px] text-white font-bold">⇄</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white/15 rounded-full min-w-0 max-w-[48%]">
                <span className="text-sm shrink-0">⚡</span>
                <span className="text-[11px] font-black text-white truncate">
                  {form.dailyHours}h / day
                </span>
              </div>
            </div>
          </div>

          {/* Bottom trust badges */}
          <div className="relative z-10 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] font-semibold text-white/50">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              Syllabus-grounded
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Active recall paced
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              Synced with Study Mode
            </span>
          </div>
        </div>

        {/* ── RIGHT PANEL: Step-by-Step Selection Grid matching CRAFT Calculator ── */}
        <div className="flex-1 bg-white dark:bg-zinc-900 p-8 sm:p-10 lg:p-12 flex flex-col justify-between">
          {/* Top category tracking label & Step Title */}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-400 mb-2">
              AI STUDY PLANNER
            </p>

            <h2 className="text-3xl sm:text-4xl font-normal tracking-tight text-zinc-900 dark:text-zinc-100">
              Step {step}:{' '}
              <strong className="font-black text-zinc-950 dark:text-white">
                {step === 1 && 'Daily study hours'}
                {step === 2 && 'Target exam & timeline'}
                {step === 3 && 'Subject portfolio'}
                {step === 4 && 'Preparation stage'}
              </strong>
            </h2>

            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400 font-normal">
              {step === 1 && 'How many hours do you expect to study daily?'}
              {step === 2 && 'What exam are you preparing for and when is your test day?'}
              {step === 3 && 'Which subjects do you need to master before test day?'}
              {step === 4 && 'What is your current mastery level?'}
            </p>
          </div>

          {/* Center: The Step Body */}
          <div className="my-8 flex-1">
            {/* ── STEP 1: Study Usage (EXACTLY matching Image 1 Flight Usage) ── */}
            {step === 1 && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  {[
                    {
                      h: 2,
                      tag: '0-2 HOURS',
                      title: 'Light',
                      desc: 'Short focused sessions & quick review',
                    },
                    {
                      h: 4,
                      tag: '3-4 HOURS',
                      title: 'Moderate',
                      desc: 'Regular study sessions & problem sets',
                    },
                    {
                      h: 6,
                      tag: '5-6 HOURS',
                      title: 'Intensive',
                      desc: 'Deep focus & intensive exam immersion',
                    },
                    {
                      h: 8,
                      tag: '7+ HOURS',
                      title: 'Custom hours',
                      desc: 'Set your own daily study goal',
                      isCustom: true,
                    },
                  ].map((opt) => {
                    const isSelected = opt.isCustom
                      ? form.dailyHours >= 7
                      : form.dailyHours === opt.h;

                    return (
                      <div
                        key={opt.tag}
                        onClick={() => {
                          setForm((prev) => ({ ...prev, dailyHours: opt.h }));
                        }}
                        className={cn(
                          'relative cursor-pointer rounded-[24px] p-5 sm:p-6 min-h-[160px] flex flex-col justify-between transition-all duration-200',
                          isSelected
                            ? 'border-2 border-zinc-950 dark:border-white bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-zinc-950/10'
                            : 'border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-400 dark:hover:border-zinc-600'
                        )}
                      >
                        {/* Top-left Radio Dot (matches Image 1) */}
                        <div className="flex items-center justify-between">
                          <div
                            className={cn(
                              'h-4 w-4 rounded-full flex items-center justify-center transition-colors',
                              isSelected
                                ? 'border-2 border-zinc-950 dark:border-white'
                                : 'border border-zinc-300 dark:border-zinc-700'
                            )}
                          >
                            {isSelected && (
                              <div className="h-2 w-2 rounded-full bg-zinc-950 dark:bg-white" />
                            )}
                          </div>
                          {opt.isCustom && <span className="text-zinc-500 text-xs">📍</span>}
                        </div>

                        {/* Bottom-left Grouped Text */}
                        <div>
                          <p className="text-[10px] font-bold tracking-widest text-zinc-400 dark:text-zinc-500 uppercase mb-1">
                            {opt.tag}
                          </p>
                          <p className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                            {opt.title}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-normal mt-0.5">
                            {opt.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Fine tune slider when custom or wanted */}
                <div className="rounded-2xl border border-zinc-100 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-800/40 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-zinc-500">Adjust daily hours:</span>
                    <span className="text-sm font-black text-zinc-900 dark:text-white">
                      {form.dailyHours} hours/day · {form.dailyHours * 7}h/week
                    </span>
                  </div>
                  <input
                    type="range"
                    name="dailyHours"
                    value={form.dailyHours}
                    onChange={handleFormChange}
                    min={1}
                    max={12}
                    step={1}
                    className="w-full accent-zinc-950 dark:accent-white cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* ── STEP 2: Exam Target & Timeline ── */}
            {step === 2 && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3">
                  {EXAM_PRESETS.slice(0, 4).map((p) => {
                    const isSelected = form.examName === p.name;
                    return (
                      <div
                        key={p.name}
                        onClick={() => applyPreset(p)}
                        className={cn(
                          'relative cursor-pointer rounded-[20px] p-4 flex flex-col justify-between transition-all duration-200 min-h-[110px]',
                          isSelected
                            ? 'border-2 border-zinc-950 dark:border-white bg-white dark:bg-zinc-800 shadow-sm'
                            : 'border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-400'
                        )}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <div
                            className={cn(
                              'h-3.5 w-3.5 rounded-full flex items-center justify-center',
                              isSelected
                                ? 'border-2 border-zinc-950 dark:border-white'
                                : 'border border-zinc-300 dark:border-zinc-700'
                            )}
                          >
                            {isSelected && (
                              <div className="h-1.5 w-1.5 rounded-full bg-zinc-950 dark:bg-white" />
                            )}
                          </div>
                          <span className="text-[10px] font-bold text-zinc-400 uppercase">
                            {p.level}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-zinc-900 dark:text-white">
                            {p.name}
                          </p>
                          <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                            {p.subjects.join(', ')}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1.5">
                      Exam Name <span className="text-blue-600">*</span>
                    </label>
                    <input
                      type="text"
                      name="examName"
                      value={form.examName}
                      onChange={handleFormChange}
                      placeholder="e.g. IPU BCA EXAM, JEE Advanced, NEET, Semester Finals…"
                      className="w-full rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-800/50 px-4 py-3 text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-900 dark:focus:border-white transition"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                        Target Test Date <span className="text-blue-600">*</span>
                      </label>
                      {form.examDate && (
                        <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 text-[11px] font-black text-zinc-900 dark:text-white">
                          {days <= 0 ? 'Today' : `${days} days left`}
                        </span>
                      )}
                    </div>
                    <input
                      type="date"
                      name="examDate"
                      value={form.examDate}
                      min={today}
                      onChange={handleFormChange}
                      className="w-full rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-800/50 px-4 py-3 text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-900 dark:focus:border-white transition"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ── STEP 3: Subject Portfolio ── */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={subjectInput}
                    onChange={(e) => setSubjectInput(e.target.value)}
                    onKeyDown={handleSubjectKeyDown}
                    placeholder="Type subject name and press Enter…"
                    className="flex-1 rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50/50 dark:bg-zinc-800/50 px-4 py-3 text-sm text-zinc-900 dark:text-white outline-none focus:border-zinc-900 dark:focus:border-white transition"
                  />
                  <button
                    type="button"
                    onClick={() => addSubject()}
                    className="rounded-2xl bg-zinc-950 dark:bg-white text-white dark:text-zinc-900 px-5 text-sm font-bold shadow-xs hover:bg-black transition cursor-pointer"
                  >
                    Add
                  </button>
                </div>

                {/* Quick Add Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-zinc-400">Quick add:</span>
                  {POPULAR_SUBJECTS.filter((s) => !form.subjects.includes(s))
                    .slice(0, 6)
                    .map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => addSubject(s)}
                        className="rounded-full border border-dashed border-zinc-300 dark:border-zinc-700 px-3 py-1 text-xs text-zinc-600 dark:text-zinc-400 hover:border-zinc-900 hover:text-zinc-900 dark:hover:border-white dark:hover:text-white transition cursor-pointer"
                      >
                        + {s}
                      </button>
                    ))}
                </div>

                {/* 2x2 Grid for Selected Subjects with Animated DeleteButton */}
                {form.subjects.length > 0 ? (
                  <div className="grid grid-cols-2 gap-3 max-h-[240px] overflow-y-auto pr-1">
                    {form.subjects.map((s) => (
                      <div
                        key={s}
                        className="relative rounded-[20px] border-2 border-zinc-950 dark:border-white bg-white dark:bg-zinc-800 p-3.5 flex items-start justify-between shadow-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="h-3 w-3 rounded-full border-2 border-zinc-950 dark:border-white flex items-center justify-center mb-1.5">
                            <div className="h-1.5 w-1.5 rounded-full bg-zinc-950 dark:bg-white" />
                          </div>
                          <p className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase">
                            MASTER SYLLABUS
                          </p>
                          <p className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                            {s}
                          </p>
                        </div>
                        <DeleteButton
                          size="sm"
                          label="Remove"
                          title="Remove subject"
                          className="shrink-0"
                          onClick={() => removeSubject(s)}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400 py-4 text-center border border-dashed rounded-2xl">
                    Add at least 1 subject to generate your study timetable.
                  </p>
                )}
              </div>
            )}

            {/* ── STEP 4: Preparation Stage (2x2 Cards) ── */}
            {step === 4 && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  {[
                    {
                      id: 'Beginner',
                      code: '01 · FOUNDATION',
                      label: 'Beginner',
                      desc: 'Core definitions & fundamentals',
                    },
                    {
                      id: 'Intermediate',
                      code: '02 · FORMULAS & DRILLS',
                      label: 'Intermediate',
                      desc: 'Syllabus partially covered, practice problems',
                    },
                    {
                      id: 'Advanced',
                      code: '03 · PEAK ENDURANCE',
                      label: 'Advanced',
                      desc: 'High-yield drills, speed & mock exams',
                    },
                    {
                      id: 'Intermediate',
                      isSprint: true,
                      code: '04 · FINAL SPRINT',
                      label: 'Sprint Mode',
                      desc: 'High-priority topics & rapid active recall',
                    },
                  ].map((lvl, idx) => {
                    const isSelected =
                      (!lvl.isSprint && form.prepLevel === lvl.id) || (lvl.isSprint && days <= 14);
                    return (
                      <div
                        key={idx}
                        onClick={() =>
                          setForm((p) => ({ ...p, prepLevel: lvl.id as FormData['prepLevel'] }))
                        }
                        className={cn(
                          'relative cursor-pointer rounded-[24px] p-5 sm:p-6 min-h-[140px] flex flex-col justify-between transition-all duration-200',
                          isSelected
                            ? 'border-2 border-zinc-950 dark:border-white bg-white dark:bg-zinc-800 shadow-sm ring-1 ring-zinc-950/10'
                            : 'border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 hover:border-zinc-400'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <div
                            className={cn(
                              'h-4 w-4 rounded-full flex items-center justify-center',
                              isSelected
                                ? 'border-2 border-zinc-950 dark:border-white'
                                : 'border border-zinc-300 dark:border-zinc-700'
                            )}
                          >
                            {isSelected && (
                              <div className="h-2 w-2 rounded-full bg-zinc-950 dark:bg-white" />
                            )}
                          </div>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold tracking-widest text-zinc-400 dark:text-zinc-500 uppercase mb-1">
                            {lvl.code}
                          </p>
                          <p className="text-base font-bold text-zinc-900 dark:text-white">
                            {lvl.label}
                          </p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-normal mt-0.5">
                            {lvl.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ── BOTTOM ACTION BAR: Solid Black Pill Button matching CRAFT "See if you qualify" ── */}
          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-4">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1) as typeof s)}
                className="rounded-full border border-zinc-200 dark:border-zinc-700 px-5 py-3 text-sm font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                ← Back
              </button>
            ) : (
              <div className="text-xs text-zinc-400 font-medium">Step 1 of 4</div>
            )}

            {/* Signature CRAFT Full-Width Black Pill Button */}
            {step < 4 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && !canProceed1) return;
                  if (step === 2 && !canProceed2) return;
                  if (step === 3 && !canProceed3) return;
                  setStep((s) => Math.min(4, s + 1) as typeof s);
                }}
                disabled={
                  (step === 1 && !canProceed1) ||
                  (step === 2 && !canProceed2) ||
                  (step === 3 && !canProceed3)
                }
                className="rounded-full bg-zinc-950 hover:bg-black dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-950 px-7 py-3.5 text-sm font-bold shadow-md transition-all active:scale-[0.99] disabled:opacity-40 cursor-pointer flex items-center gap-4"
              >
                <span>
                  {step === 1
                    ? 'Continue to target exam'
                    : step === 2
                      ? 'Continue to subjects'
                      : 'Set preparation stage'}
                </span>
                <span className="h-7 w-7 rounded-full bg-zinc-800 dark:bg-zinc-200 flex items-center justify-center shrink-0">
                  <ArrowRight size={14} className="text-white dark:text-zinc-950" />
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading}
                className="rounded-full bg-zinc-950 hover:bg-black dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-zinc-950 px-8 py-3.5 text-sm font-bold shadow-md transition-all active:scale-[0.99] disabled:opacity-40 cursor-pointer flex items-center gap-4"
              >
                {loading ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white dark:border-zinc-900 border-t-transparent" />
                    <span>Calculating study timetable…</span>
                  </>
                ) : (
                  <>
                    <span>See your study timetable</span>
                    <span className="h-7 w-7 rounded-full bg-zinc-800 dark:bg-zinc-200 flex items-center justify-center shrink-0">
                      <Sparkles size={13} className="text-white dark:text-zinc-950" />
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────── Plan Display (CRAFT-Style Dashboard) ───────────────────────────
