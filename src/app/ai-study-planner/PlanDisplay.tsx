'use client';

import StudyExport from '@/components/StudyExport';
import { useMemo } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import {
  BookOpen,
  Brain,
  Sparkles,
  CheckCircle2,
  Circle,
  ArrowRight,
  BarChart2,
  Copy,
  Check,
  ListTodo,
  CalendarDays,
  Flame,
  Sliders,
} from 'lucide-react';
import { type StudyPlan as PlanState, type StructuredPlan } from '@/lib/studyPlan';
import { buildStructuredStudyPlan } from '@/lib/studyPlannerService';

interface PlanDisplayProps {
  plan: PlanState;
  days: number;
  activeTab: 'today' | 'weekly' | 'subjects' | 'milestones' | 'tips' | 'notes';
  setActiveTab: (t: 'today' | 'weekly' | 'subjects' | 'milestones' | 'tips' | 'notes') => void;
  onToggleTask: (id: string) => void;
  onIncrementProgress: (s: string, delta?: number) => void;
  onEditGoals: () => void;
  onCopyPlan: () => void;
  copied: boolean;
  loading: boolean;
}

export function PlanDisplay({
  plan,
  days,
  activeTab,
  setActiveTab,
  onToggleTask,
  onIncrementProgress,
  onEditGoals,
  onCopyPlan,
  copied,
}: PlanDisplayProps) {
  const { formData, subjectProgress, structured, completedTaskIds = [] } = plan;

  // Fallback structured data if missing
  const data: StructuredPlan = useMemo(() => {
    if (structured) return structured;
    const fallback = buildStructuredStudyPlan(formData, days);
    return fallback.structured;
  }, [structured, formData, days]);

  // Calculate completed task count
  const completedCount = completedTaskIds.length;
  const totalTasks = data.dailyRoutine.length;
  const taskProgressPct = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;

  // Overall syllabus completion
  const subjects = formData.subjects;
  const avgProgress =
    subjects.length > 0
      ? Math.round(
          subjects.reduce((acc, s) => acc + (subjectProgress[s] ?? 0), 0) / subjects.length
        )
      : 0;

  const urgencyColor =
    days <= 7
      ? {
          dot: 'bg-rose-500',
          text: 'Final Sprint',
          pill: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
        }
      : days <= 30
        ? {
            dot: 'bg-amber-500',
            text: 'High Intensity',
            pill: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
          }
        : {
            dot: 'bg-emerald-500',
            text: 'Optimal Pacing',
            pill: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
          };

  return (
    <div className="space-y-6">
      {/* ══ CRAFT BENTO DASHBOARD HEADER CARD ══ */}
      <div className="overflow-hidden rounded-[32px] border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
        {/* Top row: Exam title + action buttons with CRAFT black pill button */}
        <div className="p-6 sm:p-8 flex flex-col sm:flex-row sm:items-start gap-4 justify-between border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-zinc-600 dark:text-zinc-300">
                <Sparkles size={11} className="text-blue-600" />
                AI STUDY ROADMAP ACTIVE
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold',
                  urgencyColor.pill
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', urgencyColor.dot)} />
                {urgencyColor.text}
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-zinc-900 dark:text-zinc-100">
              {formData.examName}
            </h1>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 font-normal">
              Exam Target:{' '}
              <strong className="font-semibold text-zinc-700 dark:text-zinc-200">
                {formData.examDate}
              </strong>
              {' · '}Daily Focus:{' '}
              <strong className="font-semibold text-zinc-700 dark:text-zinc-200">
                {formData.dailyHours}h/day
              </strong>
              {' · '}Level:{' '}
              <strong className="font-semibold text-zinc-700 dark:text-zinc-200">
                {formData.prepLevel}
              </strong>
            </p>
          </div>

          {/* Action buttons — with signature CRAFT black pill */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <StudyExport plan={plan} />
            <button
              type="button"
              onClick={onCopyPlan}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-2.5 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 transition cursor-pointer shadow-2xs"
            >
              {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              <span>{copied ? 'Copied!' : 'Copy Plan'}</span>
            </button>
            <button
              type="button"
              onClick={onEditGoals}
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-2.5 text-xs font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 transition cursor-pointer shadow-2xs"
            >
              <Sliders size={13} />
              <span>Edit Goals</span>
            </button>
            <Link
              href={`/ai-topper-chat?topic=${encodeURIComponent(formData.examName)}`}
              className="inline-flex items-center gap-2 rounded-full bg-zinc-950 dark:bg-white hover:bg-black dark:hover:bg-zinc-100 text-white dark:text-zinc-950 px-5 py-2.5 text-xs font-bold shadow-md transition active:scale-95 cursor-pointer"
            >
              <Brain size={13} />
              <span>Study Mode Active</span>
              <span className="h-5 w-5 rounded-full bg-white/20 dark:bg-zinc-900/20 flex items-center justify-center">
                <ArrowRight size={11} />
              </span>
            </Link>
          </div>
        </div>

        {/* ── 4 CRAFT DISCRETE METRIC CARDS GRID (Overhauling Image 2 into Image 1 Cards) ── */}
        <div className="p-6 sm:p-8 bg-zinc-50/50 dark:bg-zinc-900/40">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Metric 1: Days Left */}
            <div className="relative rounded-[24px] border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 flex flex-col justify-between shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition min-h-[150px]">
              <div className="flex items-center justify-between">
                <span className="flex h-3 w-3 items-center justify-center rounded-full border border-zinc-300 dark:border-zinc-700">
                  <span
                    className={cn('h-1.5 w-1.5 rounded-full animate-pulse', urgencyColor.dot)}
                  />
                </span>
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                    urgencyColor.pill
                  )}
                >
                  {urgencyColor.text}
                </span>
              </div>
              <div className="mt-4">
                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  DAYS LEFT
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span
                    className={cn(
                      'text-3xl sm:text-4xl font-black tracking-tight',
                      days <= 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-zinc-900 dark:text-zinc-100'
                    )}
                  >
                    {days <= 0 ? 'TODAY' : `${days} DAYS`}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 font-normal mt-0.5">
                  {days <= 0 ? 'Test day is today! Peak focus' : 'until test day'}
                </p>
              </div>
            </div>

            {/* Metric 2: Today's Checklist */}
            <div className="relative rounded-[24px] border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 flex flex-col justify-between shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition min-h-[150px]">
              <div className="flex items-center justify-between">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-zinc-900 dark:border-zinc-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-900 dark:bg-zinc-100" />
                </span>
                <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                  {taskProgressPct}%
                </span>
              </div>
              <div className="mt-4">
                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  DAILY COMMITMENT
                </span>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-3xl sm:text-4xl font-black tracking-tight text-zinc-900 dark:text-zinc-100">
                    {completedCount}
                  </span>
                  <span className="text-sm font-semibold text-zinc-400">/ {totalTasks} tasks</span>
                </div>
                <p className="text-xs text-zinc-500 font-normal mt-0.5">
                  {taskProgressPct}% completed today
                </p>
              </div>
            </div>

            {/* Metric 3: Syllabus Mastery */}
            <div className="relative rounded-[24px] border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 flex flex-col justify-between shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition min-h-[150px]">
              <div className="flex items-center justify-between">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-emerald-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </span>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  Mastery
                </span>
              </div>
              <div className="mt-4">
                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  SYLLABUS COVERAGE
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-3xl sm:text-4xl font-black tracking-tight text-emerald-600 dark:text-emerald-400">
                    {avgProgress}%
                  </span>
                  <span className="text-xs font-semibold text-zinc-400">avg</span>
                </div>
                <p className="text-xs text-zinc-500 font-normal mt-0.5">
                  across {subjects.length} active subject{subjects.length !== 1 ? 's' : ''}
                </p>
              </div>
            </div>

            {/* Metric 4: Total Prep Hours */}
            <div className="relative rounded-[24px] border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 flex flex-col justify-between shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition min-h-[150px]">
              <div className="flex items-center justify-between">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-zinc-300 dark:border-zinc-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-400" />
                </span>
                <span className="text-xs font-bold text-zinc-500">{formData.dailyHours}h/day</span>
              </div>
              <div className="mt-4">
                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                  TOTAL STUDY HOURS
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-3xl sm:text-4xl font-black tracking-tight text-zinc-900 dark:text-zinc-100">
                    {days <= 0 ? formData.dailyHours : days * formData.dailyHours}
                  </span>
                  <span className="text-xs font-bold text-zinc-400">HOURS</span>
                </div>
                <p className="text-xs text-zinc-500 font-normal mt-0.5">of dedicated study time</p>
              </div>
            </div>
          </div>
        </div>

        {/* Task progress bar across the card bottom */}
        <div className="h-1.5 w-full bg-zinc-100 dark:bg-zinc-800">
          <div
            className="h-full bg-zinc-950 dark:bg-white transition-all duration-500 rounded-full"
            style={{ width: `${taskProgressPct}%` }}
          />
        </div>
      </div>

      {/* ══ NAVIGATION TABS (CRAFT Pill Segment Style) ══ */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {[
          {
            id: 'today',
            label: "Today's Schedule",
            icon: ListTodo,
            badge: `${completedCount}/${totalTasks}`,
          },
          { id: 'weekly', label: 'Weekly Timetable', icon: CalendarDays },
          { id: 'subjects', label: 'Subject Progress', icon: BarChart2, badge: `${avgProgress}%` },
          { id: 'milestones', label: 'Revision Milestones', icon: FlagIcon },
          { id: 'tips', label: 'Study Tactics', icon: Flame },
          { id: 'notes', label: 'Full Plan', icon: BookOpen },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={cn(
                'flex items-center gap-2 rounded-full px-4 sm:px-5 py-2.5 text-xs sm:text-[13px] font-bold whitespace-nowrap transition-all cursor-pointer shadow-2xs',
                isActive
                  ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                  : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-400'
              )}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[10px] font-bold',
                    isActive
                      ? 'bg-white/20 text-white dark:bg-zinc-900/20 dark:text-zinc-900'
                      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                  )}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Today's Schedule */}
      {activeTab === 'today' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Today&apos;s Time-Blocked Study Routine
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Click any task checkbox as you finish. Checkmarks persist automatically.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                {taskProgressPct}% Done
              </span>
            </div>
          </div>

          {/* Daily Progress Bar */}
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${taskProgressPct}%` }}
            />
          </div>

          {/* Tasks List */}
          <div className="space-y-3">
            {data.dailyRoutine.map((task) => {
              const isChecked = completedTaskIds.includes(task.id);
              return (
                <div
                  key={task.id}
                  onClick={() => onToggleTask(task.id)}
                  className={cn(
                    'group flex cursor-pointer items-start gap-4 rounded-2xl border p-4 sm:p-5 transition-all duration-150',
                    isChecked
                      ? 'border-emerald-200/80 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                      : 'border-zinc-200/90 bg-white hover:border-blue-300 dark:border-zinc-800 dark:bg-zinc-900'
                  )}
                >
                  <button
                    type="button"
                    className="mt-0.5 shrink-0 transition"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleTask(task.id);
                    }}
                  >
                    {isChecked ? (
                      <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle
                        size={20}
                        className="text-zinc-300 hover:text-blue-600 dark:text-zinc-600"
                      />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-blue-700 dark:text-blue-400">
                        {task.timeSlot}
                      </span>
                      <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {task.subject}
                      </span>
                      <span className="rounded-md border border-zinc-200/70 px-2 py-0.5 text-[10px] font-semibold text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                        {task.type}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        ({task.durationMinutes} mins)
                      </span>
                    </div>

                    <p
                      className={cn(
                        'mt-1.5 text-sm font-semibold transition',
                        isChecked
                          ? 'text-zinc-400 line-through dark:text-zinc-500'
                          : 'text-zinc-900 dark:text-zinc-100'
                      )}
                    >
                      {task.topic}
                    </p>
                  </div>

                  <Link
                    href={`/ai-topper-chat?topic=${encodeURIComponent(`${task.subject} - ${task.topic}`)}`}
                    onClick={(e) => e.stopPropagation()}
                    className="hidden sm:inline-flex shrink-0 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 shadow-2xs hover:border-blue-400 hover:text-blue-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <Brain size={12} />
                    <span>Ask AI</span>
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: Weekly Timetable */}
      {activeTab === 'weekly' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              7-Day Pacing & Revision Timetable
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Balanced rotation designed to keep multiple subjects warm without cognitive fatigue.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.weeklyRoadmap.map((day) => (
              <div
                key={day.dayName}
                className={cn(
                  'rounded-2xl border p-5 transition shadow-2xs',
                  day.dayName === 'Sunday'
                    ? 'border-blue-300/80 bg-blue-50/40 dark:border-blue-900/70 dark:bg-blue-950/20'
                    : 'border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-zinc-900'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-sm text-zinc-900 dark:text-zinc-100">
                    {day.dayName}
                  </span>
                  <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {day.hours}h Study
                  </span>
                </div>

                <p className="mt-2 text-xs font-bold text-blue-700 dark:text-blue-400">
                  {day.focusTheme}
                </p>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {day.subjects.map((s) => (
                    <span
                      key={s}
                      className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                    >
                      {s}
                    </span>
                  ))}
                </div>

                <ul className="mt-3.5 space-y-2 border-t border-zinc-100 pt-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
                  {day.tasks.map((t, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Subject Progress & Allocation */}
      {activeTab === 'subjects' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Subject Allocation & Mastery Tracking
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Use the +10% and -10% buttons to record syllabus milestones.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {data.subjectStrategies.map((strat) => {
              const currentPct = subjectProgress[strat.subject] ?? 0;
              return (
                <div
                  key={strat.subject}
                  className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-extrabold text-zinc-900 dark:text-zinc-100">
                        {strat.subject}
                      </h3>
                      <p className="text-xs text-zinc-400">
                        {strat.weightPercentage}% weight · ~{strat.dailyHours}h/day
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onIncrementProgress(strat.subject, -10)}
                        disabled={currentPct <= 0}
                        className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs font-bold text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 cursor-pointer"
                      >
                        -10%
                      </button>
                      <button
                        type="button"
                        onClick={() => onIncrementProgress(strat.subject, 10)}
                        disabled={currentPct >= 100}
                        className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white shadow-2xs hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
                      >
                        +10%
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs font-semibold">
                      <span className="text-zinc-500">Progress</span>
                      <span className="text-blue-600 dark:text-blue-400 font-bold">
                        {currentPct}%
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          currentPct >= 80 ? 'bg-emerald-500' : 'bg-blue-600'
                        )}
                        style={{ width: `${currentPct}%` }}
                      />
                    </div>
                  </div>

                  {/* High Yield Topics */}
                  <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      High-Yield Topics:
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {strat.highYieldTopics.map((t, idx) => (
                        <span
                          key={idx}
                          className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Strategy Advice */}
                  <p className="mt-3 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                    💡{' '}
                    <strong className="font-semibold text-zinc-700 dark:text-zinc-300">
                      Tactic:
                    </strong>{' '}
                    {strat.keyAdvice}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 4: Revision Milestones */}
      {activeTab === 'milestones' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Phased Revision Roadmap to Exam Day
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Structured countdown phases designed to peak your memory recall right on exam week.
            </p>
          </div>

          <div className="space-y-4">
            {data.revisionMilestones.map((ms, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-0.5 text-xs font-extrabold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    {ms.phase}
                  </span>
                  <span className="font-mono text-xs font-bold text-zinc-500">{ms.timeframe}</span>
                </div>

                <h3 className="mt-2 text-base font-extrabold text-zinc-900 dark:text-zinc-100">
                  {ms.milestoneTitle}
                </h3>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Objective: {ms.objective}
                </p>

                <ul className="mt-3.5 space-y-2 border-t border-zinc-100 pt-3 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
                  {ms.actions.map((act, aIdx) => (
                    <li key={aIdx} className="flex items-start gap-2">
                      <CheckCircle2
                        size={14}
                        className="mt-0.5 shrink-0 text-blue-600 dark:text-blue-400"
                      />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Study Tactics & Science */}
      {activeTab === 'tips' && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Cognitive Study Tactics & Memory Science
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Proven active-recall and retention frameworks for high-performing test takers.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {data.highYieldTips.map((tip, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3 rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="rounded-xl bg-blue-50 p-2 text-blue-600 dark:bg-blue-950 dark:text-blue-400 shrink-0">
                  <Sparkles size={16} />
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
                  {tip}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 6: Complete Markdown Plan Notes */}
      {activeTab === 'notes' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Complete Markdown Plan Summary
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Formatted markdown document for printing, offline reading, or note apps.
              </p>
            </div>
            <button
              type="button"
              onClick={onCopyPlan}
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-blue-700 cursor-pointer"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{copied ? 'Copied' : 'Copy All'}</span>
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              {plan.aiResponse}
            </pre>
          </div>
        </div>
      )}

      {/* Sticky Bottom Synced Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-200/80 bg-blue-50/70 p-5 dark:border-blue-900 dark:bg-blue-950/40">
        <div>
          <p className="text-sm font-extrabold text-blue-950 dark:text-blue-100">
            Synced with AI Topper (Study Mode)
          </p>
          <p className="text-xs text-blue-800/80 dark:text-blue-300/80">
            Any questions asked in Study Mode automatically adapt to your {days}-day exam schedule.
          </p>
        </div>
        <Link
          href={`/ai-topper-chat?topic=${encodeURIComponent(formData.examName)}`}
          className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition hover:bg-blue-700 active:scale-95 cursor-pointer"
        >
          <Brain size={15} />
          <span>Launch Study Chat</span>
          <ArrowRight size={13} />
        </Link>
      </div>
    </div>
  );
}

export function FlagIcon({ size = 15, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
      <line x1="4" y1="22" x2="4" y2="15" />
    </svg>
  );
}
