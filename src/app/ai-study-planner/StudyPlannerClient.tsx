'use client';
import { EXAM_PRESETS } from './InputForm';
import { InputForm } from './InputForm';

import { PlanDisplay } from './PlanDisplay';

import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import {
  getStoredStudyPlan,
  saveStoredStudyPlan,
  daysRemaining,
  type StudyPlan as PlanState,
  type StudyPlanFormData as FormData,
  type SubjectProgress,
} from '@/lib/studyPlan';
import { buildStructuredStudyPlan } from '@/lib/studyPlannerService';
import { addSubject as addNotebookSubject } from '@/lib/notebook';

const DEFAULT_FORM: FormData = {
  examName: '',
  examDate: '',
  subjects: [],
  dailyHours: 4,
  prepLevel: 'Intermediate',
  topics: '',
};

// Preset exam templates for fast 1-click onboarding
export default function StudyPlannerClient() {
  const [form, setForm] = useState<FormData>(DEFAULT_FORM);
  const [subjectInput, setSubjectInput] = useState('');
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [loading, setLoading] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'today' | 'weekly' | 'subjects' | 'milestones' | 'tips' | 'notes'
  >('today');
  const [copied, setCopied] = useState(false);

  // Load active study plan on mount
  useEffect(() => {
    const stored = getStoredStudyPlan();
    if (stored) {
      // Ensure structured object exists even for legacy stored plans
      if (!stored.structured) {
        const fallback = buildStructuredStudyPlan(
          stored.formData,
          daysRemaining(stored.formData.examDate)
        );
        stored.structured = fallback.structured;
      }
      setPlan(stored);
      setForm(stored.formData);
    }
    setHydrated(true);
  }, []);

  const days = useMemo(
    () => daysRemaining(plan ? plan.formData.examDate : form.examDate),
    [plan, form.examDate]
  );

  // ── Form handlers ──

  function handleFormChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function applyPreset(preset: (typeof EXAM_PRESETS)[0]) {
    // Default exam date to 45 days from today if not set
    const defaultDate = new Date();
    defaultDate.setDate(defaultDate.getDate() + 45);
    const dateStr = defaultDate.toISOString().split('T')[0];

    setForm({
      examName: preset.name,
      examDate: form.examDate || dateStr,
      subjects: preset.subjects,
      dailyHours: preset.hours,
      prepLevel: preset.level,
      topics: preset.topics,
    });
    toast.success(`Applied ${preset.name} template`);
  }

  function addSubject(subjToAdd?: string) {
    const target = subjToAdd || subjectInput;
    const trimmed = target.trim();
    if (!trimmed) return;
    const parts = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setForm((prev) => ({
      ...prev,
      subjects: [...new Set([...prev.subjects, ...parts])],
    }));
    if (!subjToAdd) setSubjectInput('');
  }

  function removeSubject(sub: string) {
    setForm((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s !== sub),
    }));
  }

  function handleSubjectKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSubject();
    }
  }

  // ── Generate plan ──

  async function handleGenerate() {
    if (!form.examName.trim()) {
      toast.error('Please enter your exam name.');
      return;
    }
    if (!form.examDate) {
      toast.error('Please select your exam date.');
      return;
    }
    if (form.subjects.length === 0) {
      toast.error('Add at least one subject to your plan.');
      return;
    }

    setLoading(true);
    toast.loading('Crafting your personalized study timetable…', { id: 'plan-gen' });

    try {
      // 1. Try dedicated study planner generator API
      let newPlan: PlanState | null = null;

      try {
        const response = await fetch('/api/study-planner/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });

        if (response.ok) {
          const data = await response.json();
          if (data.plan) {
            newPlan = data.plan;
          }
        }
      } catch (networkErr) {
        console.warn('API route failed, generating client-side:', networkErr);
      }

      // 2. High-grade guaranteed fallback if network or API didn't respond
      if (!newPlan) {
        const generated = buildStructuredStudyPlan(form, days);
        const initialProgress: SubjectProgress = {};
        form.subjects.forEach((s) => {
          initialProgress[s] = 0;
        });

        newPlan = {
          formData: { ...form },
          aiResponse: generated.markdown,
          structured: generated.structured,
          subjectProgress: initialProgress,
          completedTaskIds: [],
          generatedAt: new Date().toISOString(),
        };
      }

      setPlan(newPlan);
      saveStoredStudyPlan(newPlan);

      // Auto-register plan subjects into Emate notebooks for Study mode
      form.subjects.forEach((subj) => {
        if (subj.trim()) addNotebookSubject(subj.trim());
      });

      toast.success('Study timetable created & synced with Study Mode! 🎉', { id: 'plan-gen' });
    } catch (err) {
      console.error(err);
      toast.error('Could not generate plan. Please verify your inputs.', { id: 'plan-gen' });
    } finally {
      setLoading(false);
    }
  }

  // ── Progress & Task Toggle ──

  function toggleTaskCompletion(taskId: string) {
    if (!plan) return;
    const currentCompleted = plan.completedTaskIds || [];
    const isCompleted = currentCompleted.includes(taskId);
    const updatedTaskIds = isCompleted
      ? currentCompleted.filter((id) => id !== taskId)
      : [...currentCompleted, taskId];

    const updatedPlan: PlanState = {
      ...plan,
      completedTaskIds: updatedTaskIds,
    };
    setPlan(updatedPlan);
    saveStoredStudyPlan(updatedPlan);

    if (!isCompleted) {
      toast.success('Task completed! Keep up the momentum! 🔥');
    }
  }

  function incrementProgress(subject: string, delta: number = 10) {
    if (!plan) return;
    const current = plan.subjectProgress[subject] ?? 0;
    const next = Math.min(100, Math.max(0, current + delta));
    const updated: PlanState = {
      ...plan,
      subjectProgress: { ...plan.subjectProgress, [subject]: next },
    };
    setPlan(updated);
    saveStoredStudyPlan(updated);
    if (next === 100) toast.success(`${subject} is 100% complete! 🏆`);
  }

  const [isEditingGoals, setIsEditingGoals] = useState(false);

  function handleEditGoals() {
    setIsEditingGoals(true);
    toast.info('Adjust your goals and click generate.');
  }

  function handleCopyPlan() {
    if (!plan) return;
    navigator.clipboard.writeText(plan.aiResponse);
    setCopied(true);
    toast.success('Study plan copied to clipboard!');
    setTimeout(() => setCopied(false), 2500);
  }

  // ── Render ──

  if (!hydrated) {
    return (
      <div className="flex min-h-[460px] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
          <p className="text-xs font-semibold text-zinc-400">Loading your study planner…</p>
        </div>
      </div>
    );
  }

  if (!plan || isEditingGoals) {
    return (
      <InputForm
        form={form}
        setForm={setForm}
        subjectInput={subjectInput}
        setSubjectInput={setSubjectInput}
        handleFormChange={handleFormChange}
        addSubject={addSubject}
        removeSubject={removeSubject}
        handleSubjectKeyDown={handleSubjectKeyDown}
        handleGenerate={async () => {
          await handleGenerate();
          setIsEditingGoals(false);
        }}
        applyPreset={applyPreset}
        days={days}
        loading={loading}
        onCancel={plan ? () => setIsEditingGoals(false) : undefined}
      />
    );
  }

  return (
    <PlanDisplay
      plan={plan}
      days={days}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      onToggleTask={toggleTaskCompletion}
      onIncrementProgress={incrementProgress}
      onEditGoals={handleEditGoals}
      onCopyPlan={handleCopyPlan}
      copied={copied}
      loading={loading}
    />
  );
}

// ─────────────────────────── Input Form (CRAFT-Style Calculator) ───────────────────────────
