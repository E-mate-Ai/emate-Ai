'use client';

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Zap,
  BookOpen,
  Square,
  Plus,
  ChevronDown,
  ChevronUp,
  Brain,
  FileText,
  Lightbulb,
  Sparkles,
  Check,
  Compass,
  BookMarked,
  Code2,
  PenLine,
  MessageSquare,
  GraduationCap,
  Volume2,
  X,
  Key,
  ImagePlus,
  Menu,
  NotebookText,
  Lock,
  UploadCloud,
  Gift,
  Paperclip,
  Trash2,
  ExternalLink,
  File,
  ArrowRight,
  Hourglass,
  Clock,
  Layers,
  ListChecks,
  Target,
  HelpCircle,
  CheckCircle2,
} from 'lucide-react';
import ChatMessageBubble from './ChatMessageBubble';
import StreamingIndicator from './StreamingIndicator';
import { PromptInput } from '@/components/ui/ai-chat-input';
import type { ChatMessage, SelectedContext, StudyMode } from './AITopperChatScreen';
import { applyTheme } from '@/lib/theme';
import {
  buildNotebookContext,
  appendToNotebook,
  addSubject,
  getSubjects,
  getNotebook,
  saveNotebook,
  type Subject,
} from '@/lib/notebook';
import { type SourceItem } from '@/components/AddSourcesModal';
import {
  saveChatSession,
  saveChatTranscript,
  getChatHistory,
  getChatTranscript,
  getAllChatTranscripts,
  formatChatTime,
  type ChatHistoryItem,
} from '@/lib/chatHistory';
import { buildRecurringUserPatternContext } from '@/lib/chatMemory';
import { loadDemoNotebook } from '@/lib/demoNotebook';
import { addGeneratedAsset } from '@/lib/library';
import {
  GUEST_LIMIT,
  DAILY_LIMIT,
  getGuestCredits,
  spendGuestCredit,
  spendAuthCredit,
  authCreditsExhausted,
} from '@/lib/credits';
import { toast } from 'sonner';
import StickyMobileCTA from '@/components/StickyMobileCTA';
import UpgradeProButton from '@/components/UpgradeProButton';
import { ALL_FREE_MODELS } from '@/lib/modelConfig';
import { classifyTask, extractCodeBlocks } from '@/lib/multimodal/orchestrator';
import ArtifactsSidebar from '@/components/multimodal/ArtifactsSidebar';
import { skillPermissionStorageKey, type SkillPermissionPreferences } from '@/lib/agent-skills/core';
import { parseChatStreamEvent } from '@/lib/chat/streamProtocol';

import type { MCQQuiz, MCQSubmission } from '@/lib/agents/types';

interface SuggestionItem {
  icon: React.ElementType;
  text: string;
  prompt: string;
}

interface SuggestionCategory {
  id: string;
  label: string;
  icon: React.ElementType;
  items: SuggestionItem[];
}

function buildDocumentContext(messages: ChatMessage[]): string {
  return messages
    .slice(-10)
    .map((message) => {
      const attachmentText = message.attachments
        ?.map((attachment) => attachment.text?.trim())
        .filter(Boolean)
        .join('\n');
      const content = [message.content?.trim(), attachmentText].filter(Boolean).join('\n');
      return content ? `${message.role.toUpperCase()}: ${content}` : '';
    })
    .filter(Boolean)
    .join('\n\n')
    .slice(-10000);
}

const STUDY_CATEGORIES: SuggestionCategory[] = [
  {
    id: 'suggested',
    label: 'Suggested',
    icon: Lightbulb,
    items: [
      {
        icon: Hourglass,
        text: 'A 15-minute high-yield study sprint plan for my next exam',
        prompt: 'Create a 15-minute high-yield study sprint plan for my next exam: ',
      },
      {
        icon: Layers,
        text: 'Explain this concept step-by-step with exam-ready clarity',
        prompt: 'Explain this concept step-by-step with exam-ready clarity: ',
      },
      {
        icon: BookOpen,
        text: '5 active recall flashcards with test questions and answers',
        prompt: 'Generate 5 active recall flashcards with test questions and answers on: ',
      },
    ],
  },
  {
    id: 'sprint',
    label: 'Study Sprint',
    icon: Zap,
    items: [
      {
        icon: FileText,
        text: 'Rapid revision cheat-sheet with core formulas and definitions',
        prompt: 'Create a rapid revision one-pager with essential formulas and definitions for: ',
      },
      {
        icon: Target,
        text: 'Identify the top 3 most common exam traps and pitfalls',
        prompt: 'What are the top 3 most common exam traps, misconceptions, and mistakes students make in: ',
      },
      {
        icon: Hourglass,
        text: 'Break down this chapter into a 3-day spaced repetition cycle',
        prompt: 'Break down this chapter into an efficient 3-day spaced repetition review schedule: ',
      },
    ],
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    icon: BookOpen,
    items: [
      {
        icon: Layers,
        text: 'Active recall Q&A flashcards with difficulty ratings',
        prompt: 'Generate 5 high-yield active recall flashcard pairs (Question & Answer) with difficulty levels for: ',
      },
      {
        icon: HelpCircle,
        text: 'Quick self-test quiz on essential terms and concepts',
        prompt: 'Quiz me on the 5 most critical foundational concepts and terms in: ',
      },
      {
        icon: CheckCircle2,
        text: 'Formula flashcards for equations, variables, and units',
        prompt: 'Create quick-reference formula flashcards explaining each variable, unit, and condition for: ',
      },
    ],
  },
  {
    id: 'examprep',
    label: 'Exam Prep',
    icon: GraduationCap,
    items: [
      {
        icon: ListChecks,
        text: 'Draft 3 multiple-choice practice questions with detailed solutions',
        prompt: 'Generate 3 exam-style multiple-choice questions (MCQs) with four options and thorough explanations for: ',
      },
      {
        icon: PenLine,
        text: 'Simulate a 5-mark short answer question with marking rubric',
        prompt: 'Provide a realistic 5-mark university exam question along with a model answer and step-by-step marking scheme for: ',
      },
      {
        icon: Target,
        text: 'Predict high-probability exam questions from this topic',
        prompt: 'What are the highest probability exam questions and core derivations typically asked from: ',
      },
    ],
  },
  {
    id: 'deepdive',
    label: 'Deep Dive',
    icon: Compass,
    items: [
      {
        icon: Lightbulb,
        text: 'Explain the intuition behind this concept like I am 5',
        prompt: 'Explain the core intuition and real-world analogy behind this concept as simply as possible: ',
      },
      {
        icon: Code2,
        text: 'Help me write, trace, or optimize algorithm code',
        prompt: 'Help me write, trace, and analyze the time/space complexity for: ',
      },
      {
        icon: Compass,
        text: 'Compare and contrast two competing theories or methods',
        prompt: 'Compare and contrast the key trade-offs, advantages, and limitations between: ',
      },
    ],
  },
];

const GENERAL_CATEGORIES: SuggestionCategory[] = [
  {
    id: 'suggested',
    label: 'Suggested',
    icon: Lightbulb,
    items: [
      {
        icon: Brain,
        text: 'Brainstorm creative solutions and fresh perspectives for a project',
        prompt: 'Help me brainstorm creative solutions and fresh perspectives for: ',
      },
      {
        icon: Code2,
        text: 'Debug, explain, or optimize a piece of code',
        prompt: 'Help me debug, optimize, and explain this code: ',
      },
      {
        icon: PenLine,
        text: 'Draft or polish an important message, proposal, or document',
        prompt: 'Help me write and refine a clear, compelling draft for: ',
      },
    ],
  },
  {
    id: 'coding',
    label: 'Code & Dev',
    icon: Code2,
    items: [
      {
        icon: Code2,
        text: 'Write a clean, production-ready function with error handling',
        prompt: 'Write a clean, well-tested, production-ready function for: ',
      },
      {
        icon: Layers,
        text: 'Analyze time & space complexity with step-by-step optimization',
        prompt: 'Analyze the algorithmic time and space complexity of this approach: ',
      },
      {
        icon: CheckCircle2,
        text: 'Review logic for potential edge cases and security issues',
        prompt: 'Perform a thorough code review looking for edge cases, performance bottlenecks, and bugs: ',
      },
    ],
  },
  {
    id: 'writing',
    label: 'Writing',
    icon: PenLine,
    items: [
      {
        icon: FileText,
        text: 'Polish draft to be more engaging, crisp, and professional',
        prompt: 'Rewrite and polish this text to sound more engaging, crisp, and professional: ',
      },
      {
        icon: ListChecks,
        text: 'Summarize long content into 3 actionable key takeaways',
        prompt: 'Summarize the following text into 3 high-impact, actionable takeaways: ',
      },
      {
        icon: Lightbulb,
        text: 'Reframe complex ideas into clear analogies and bullet points',
        prompt: 'Explain and reframe this complex idea using clear real-world analogies: ',
      },
    ],
  },
  {
    id: 'brainstorm',
    label: 'Brainstorm',
    icon: Brain,
    items: [
      {
        icon: Target,
        text: 'Generate 5 innovative angles or strategic ideas',
        prompt: 'Generate 5 innovative, out-of-the-box ideas for: ',
      },
      {
        icon: Hourglass,
        text: 'Create a structured step-by-step roadmap to achieve a goal',
        prompt: 'Create a realistic, milestone-based step-by-step roadmap for: ',
      },
      {
        icon: Compass,
        text: 'Weigh the trade-offs, pros, and cons of different options',
        prompt: 'Give me a structured comparative trade-off analysis of: ',
      },
    ],
  },
];

const GENERAL_QUESTIONS = [
  "what's on your mind today?",
  'what would you like to explore today?',
  'how can I help you right now?',
  'what are we working on today?',
  'what idea is on your mind?',
];

const STUDY_QUESTIONS = [
  'what are you studying today?',
  'what topic are we tackling today?',
  'ready to master a new concept?',
  'what would you like to revise today?',
  'what subject are we conquering today?',
];

interface ChatMainAreaProps {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  mode: StudyMode;
  setMode: (m: StudyMode) => void;
  sessionId: string;
  selectedContext: SelectedContext;
  selectedModel: string;
  setSelectedModel: (m: string) => void;
}

const createMessageId = () =>
  `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const getTimeGreeting = (date = new Date()) => {
  const hour = date.getHours();

  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
};

export default function ChatMainArea({
  messages,
  setMessages,
  mode,
  setMode,
  sessionId,
  selectedContext,
  selectedModel,
  setSelectedModel,
}: ChatMainAreaProps) {
  const router = useRouter();
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [heavyLoading, setHeavyLoading] = useState<{
    active: boolean;
    type: 'pptx' | 'docx' | 'image' | null;
    states: string[];
  }>({ active: false, type: null, states: [] });
  const [showFeatureModal, setShowFeatureModal] = useState(false);
  const [isStudyMode, setIsStudyMode] = useState(true); // server-safe default — synced from localStorage in useEffect
  const [isOpenRouterConnected, setIsOpenRouterConnected] = useState(true); // default to true, check in client mount
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [isConnectingOpenRouter, setIsConnectingOpenRouter] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const enhanceImagePrompts = true;
  const [guestCredits, setGuestCreditsState] = useState(GUEST_LIMIT);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [isSupabaseSignedUp, setIsSupabaseSignedUp] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isModelSelectorEnabled, setIsModelSelectorEnabled] = useState(true);
  const [availableModelIds, setAvailableModelIds] = useState<string[] | null>(null);
  const [experimentalModelsEnabled, setExperimentalModelsEnabled] = useState(false);
  const [isStudyModeEnabled, setIsStudyModeEnabled] = useState(true);
  const [isReferralProgramEnabled, setIsReferralProgramEnabled] = useState(true);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [notebookSessions, setNotebookSessions] = useState<ChatHistoryItem[]>([]);
  const [notebookSources, setNotebookSources] = useState<SourceItem[]>([]);
  const [activeSuggestionCategory, setActiveSuggestionCategory] = useState('suggested');
  const [randomQuestionIdx, setRandomQuestionIdx] = useState(0);
  const popupRef = useRef<Window | null>(null);

  useEffect(() => {
    // Pick random question index on client mount to keep SSR hydration stable
    setRandomQuestionIdx(Math.floor(Math.random() * GENERAL_QUESTIONS.length));
  }, []);

  useEffect(() => {
    const loadRuntimeConfig = async () => {
      try {
        const res = await fetch('/api/runtime-config', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const flags = data?.flags;
        if (!flags) return;
        setIsModelSelectorEnabled(flags.openrouterModelSelector !== false);
        setIsStudyModeEnabled(flags.newStudyMode !== false);
        setIsReferralProgramEnabled(flags.referralProgram !== false);
        setExperimentalModelsEnabled(flags.experimentalAI === true);
        if (Array.isArray(data?.modelConfig?.enabledModelIds)) {
          setAvailableModelIds(data.modelConfig.enabledModelIds);
        }
        setMaintenanceMode(flags.maintenanceMode === true);
        if (flags.newStudyMode === false) setIsStudyMode(false);
      } catch {
        // Keep the default experience if the public runtime config is unavailable.
      }
    };

    loadRuntimeConfig();
    const refreshTimer = window.setInterval(loadRuntimeConfig, 30_000);
    return () => window.clearInterval(refreshTimer);
  }, []);

  // Reset active suggestion tab when mode toggles
  useEffect(() => {
    setActiveSuggestionCategory('suggested');
  }, [isStudyMode]);

  const availableCategories = isStudyMode ? STUDY_CATEGORIES : GENERAL_CATEGORIES;

  const currentCategory = useMemo(() => {
    return (
      availableCategories.find((c) => c.id === activeSuggestionCategory) ||
      availableCategories[0]
    );
  }, [availableCategories, activeSuggestionCategory]);

  const welcomeHeadline = useMemo(() => {
    const greeting = getTimeGreeting();
    if (!isStudyMode) {
      const q = GENERAL_QUESTIONS[randomQuestionIdx] || "what's on your mind today?";
      return `${greeting}! ${q.charAt(0).toUpperCase() + q.slice(1)}`;
    }
    const q = STUDY_QUESTIONS[randomQuestionIdx] || 'what are you studying today?';
    return `${greeting}! ${q.charAt(0).toUpperCase() + q.slice(1)}`;
  }, [isStudyMode, randomQuestionIdx]);

  const welcomeSubtitle = '';

  // Keep notebook chat history in sync for the active subject
  useEffect(() => {
    const syncNotebookSessions = () => {
      if (!selectedContext.subject) {
        setNotebookSessions([]);
        return;
      }
      const allHistory = getChatHistory();
      const filtered = allHistory.filter(
        (item) => item.subject && item.subject.toLowerCase() === selectedContext.subject.toLowerCase()
      );
      setNotebookSessions(filtered);
    };
    syncNotebookSessions();
    window.addEventListener('nk-chat-history-change', syncNotebookSessions);
    return () => window.removeEventListener('nk-chat-history-change', syncNotebookSessions);
  }, [selectedContext.subject]);

  // Keep notebook sources in sync for the active subject
  useEffect(() => {
    const syncNotebookSources = () => {
      if (!selectedContext.subject) {
        setNotebookSources([]);
        return;
      }
      const nb = getNotebook(selectedContext.subject);
      const existing: SourceItem[] = (nb.entries || [])
        .filter((e) => e.type)
        .map((e) => {
          const displayTitle = e.title || (e.content && !e.content.startsWith('http') ? e.content.slice(0, 35) : 'Untitled Source');
          return {
            id: e.id,
            title: displayTitle,
            name: displayTitle,
            type: e.type || 'file',
            content: e.content,
            url: e.url,
            size: e.size,
            timestamp: e.timestamp,
            status: 'indexed' as const,
          };
        });
      setNotebookSources(existing);
    };
    syncNotebookSources();
    window.addEventListener('nk-sources-updated', syncNotebookSources);
    window.addEventListener('nk-notebook-change', syncNotebookSources);
    window.addEventListener('nk-context-change', syncNotebookSources);
    return () => {
      window.removeEventListener('nk-sources-updated', syncNotebookSources);
      window.removeEventListener('nk-notebook-change', syncNotebookSources);
      window.removeEventListener('nk-context-change', syncNotebookSources);
    };
  }, [selectedContext.subject]);

  // Keep subjects list in sync — initial load + reactive updates.
  useEffect(() => {
    setSubjects(getSubjects()); // populate from localStorage after hydration
    const sync = () => setSubjects(getSubjects());
    window.addEventListener('nk-subjects-changed', sync);
    return () => window.removeEventListener('nk-subjects-changed', sync);
  }, []);

  // Track Supabase auth state & unique session ID
  useEffect(() => {
    let authSub: { unsubscribe: () => void } | null = null;
    const checkSupabase = async () => {
      try {
        const { trackUserSession } = await import('@/lib/session');
        await trackUserSession();

        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        setCurrentUserId(user?.id ?? null);
        setIsSupabaseSignedUp(!!user);

        // Check if user account was created more than 48 hours ago
        if (user?.created_at) {
          const accountCreatedMs = new Date(user.created_at).getTime();
          if (!isNaN(accountCreatedMs) && Date.now() - accountCreatedMs >= 48 * 60 * 60 * 1000) {
            setIsPast48Hours(true);
          }
        }

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
          setCurrentUserId(session?.user?.id ?? null);
          setIsSupabaseSignedUp(!!session?.user);
          if (session?.user?.created_at) {
            const accountCreatedMs = new Date(session.user.created_at).getTime();
            if (!isNaN(accountCreatedMs) && Date.now() - accountCreatedMs >= 48 * 60 * 60 * 1000) {
              setIsPast48Hours(true);
            }
          }
          trackUserSession();
        });
        authSub = subscription;
      } catch { setCurrentUserId(null); setIsSupabaseSignedUp(false); }
    };
    checkSupabase();
    return () => { authSub?.unsubscribe(); };
  }, []);

  const referralCode = useMemo(() => {
    if (!currentUserId) return 'EMATE';

    const cleanId = currentUserId.replace(/[^a-zA-Z0-9]/g, '');
    const seed = cleanId.length ? cleanId.split('').reduce((total, char) => total + char.charCodeAt(0), 0) : 1;
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'EM';

    for (let i = 0; i < 5; i += 1) {
      const index = (seed + i * 13 + (i + 1) * 7) % alphabet.length;
      code += alphabet[index];
    }

    return code;
  }, [currentUserId]);

  const referralLink = useMemo(() => {
    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      (typeof window !== 'undefined' ? window.location.origin : 'https://emate.live');
    return `${origin}/invite/${referralCode}`;
  }, [referralCode]);

  const handleRemoveSource = (titleOrId: string) => {
    if (!selectedContext.subject) return;
    const current = getNotebook(selectedContext.subject);
    const updatedEntries = current.entries.filter(
      (e) => e.title !== titleOrId && e.id !== titleOrId
    );
    saveNotebook(selectedContext.subject, { ...current, entries: updatedEntries });
    setNotebookSources(
      updatedEntries.map((e) => {
        const displayTitle = e.title || (e.content && !e.content.startsWith('http') ? e.content.slice(0, 35) : 'Untitled Source');
        return {
          id: e.id,
          title: displayTitle,
          name: displayTitle,
          type: e.type || 'file',
          content: e.content,
          url: e.url,
          size: e.size,
          timestamp: e.timestamp,
          status: 'indexed' as const,
        };
      })
    );
    window.dispatchEvent(new CustomEvent('nk-sources-updated', { detail: { subject: selectedContext.subject } }));
  };

  // Identity: signed-up users (Supabase) OR connected OpenRouter users get full unlocked access!
  const isAuthenticated = isSupabaseSignedUp || isOpenRouterConnected;
  const isGuest = !isAuthenticated;

  // True once a guest has burned through the trial allowance. Drives the soft
  // conversion gate (sign-up CTA) while preserving their chat context.
  const isGuestOutOfCredits = isGuest && guestCredits <= 0;

  // Build study action tiles dynamically from the active notebook context
  const studyQuickActions = useMemo(
    () => [
      {
        icon: BookOpen,
        label: 'Practice quiz questions',
        prompt: `Generate 5 high-probability quiz questions for ${selectedContext.subject} — ${selectedContext.unit} with detailed model answers`,
      },
      {
        icon: Sparkles,
        label: 'High-yield summary',
        prompt: `Provide a concise, high-yield study summary for ${selectedContext.subject} — ${selectedContext.unit}`,
      },
      {
        icon: Brain,
        label: 'Concept deep-dive',
        prompt: `Explain ${selectedContext.unit} (${selectedContext.subject}) from first principles with exam tips and intuitive examples`,
      },
      {
        icon: Compass,
        label: 'Formulas & cheat sheet',
        prompt: `List all essential formulas, theorems, and definitions for ${selectedContext.subject} — ${selectedContext.unit}`,
      },
    ],
    [selectedContext.subject, selectedContext.unit]
  );
  const handleConnectOpenRouter = useCallback(() => {
    setShowConnectModal(true);
  }, []);

  // Open OAuth in a popup window
  const handleOpenRouterConnect = () => {
    setShowConnectModal(false);
    const w = 600,
      h = 700;
    const left = window.screenX + (window.outerWidth - w) / 2;
    const top = window.screenY + (window.outerHeight - h) / 2;
    const popup = window.open(
      '/api/auth/openrouter/connect',
      'OpenRouter Auth',
      `width=${w},height=${h},left=${left},top=${top},toolbar=no,menubar=no`
    );
    popupRef.current = popup;
    setIsConnectingOpenRouter(true);

    // Poll to detect if the user manually closed the popup
    const pollTimer = setInterval(() => {
      if (popup && popup.closed) {
        clearInterval(pollTimer);
        setIsConnectingOpenRouter(false);
        popupRef.current = null;
      }
    }, 500);
  };

  const checkConnection = useCallback(() => {
    // 1. Check localStorage
    const localKey = typeof window !== 'undefined' ? localStorage.getItem('user_openrouter_key') : null;

    // 2. Check document cookies
    const cookieKey = typeof document !== 'undefined'
      ? document.cookie.split('; ').find((row) => row.startsWith('user_openrouter_key='))?.split('=')[1]
      : null;

    if (localKey || cookieKey) {
      setIsOpenRouterConnected(true);
      return true;
    }
    setIsOpenRouterConnected(false);
    return false;
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      // Sync study mode from localStorage after hydration
      const saved = localStorage.getItem('nk-study-mode-active');
      if (saved !== null) setIsStudyMode(saved !== 'false');

      // Sync guest trial credit count from localStorage
      setGuestCreditsState(getGuestCredits());

      const hasConnection = checkConnection();

      // Check when URL query parameter changes
      const params = new URLSearchParams(window.location.search);
      if (params.get('connected') === 'true') {
        const cookieKey = document.cookie.split('; ').find((row) => row.startsWith('user_openrouter_key='))?.split('=')[1];
        if (cookieKey) {
          localStorage.setItem('user_openrouter_key', cookieKey);
        }
        checkConnection();
        router.replace('/ai-topper-chat');
      } else if (!hasConnection) {
        // Fallback check server status route
        fetch('/api/auth/openrouter/status')
          .then((res) => res.json())
          .then((data) => {
            if (data?.connected) {
              setIsOpenRouterConnected(true);
            }
          })
          .catch(() => {});
      }
    }
  }, [router, checkConnection]);

  // Listen for postMessage from OAuth popup callback
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OPENROUTER_AUTH_SUCCESS') {
        if (event.data.key) {
          const key = event.data.key;
          // Persist to localStorage (client-side check)
          localStorage.setItem('user_openrouter_key', key);
          // Also persist to cookie so the server-side route can read it from the Cookie header
          const maxAge = 60 * 60 * 24 * 30; // 30 days
          const secure = location.protocol === 'https:' ? '; Secure' : '';
          document.cookie = `user_openrouter_key=${encodeURIComponent(key)}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
        }
        setIsConnectingOpenRouter(false);
        setIsOpenRouterConnected(true);
        popupRef.current = null;
        setShowToast(true);
      }
    };
    const handleOpenModal = () => {
      handleConnectOpenRouter();
    };
    const handleSelectFreeModel = () => {
      setSelectedModel('emate');
      toast.success('Switched to flagship model: e-Mate');
    };
    window.addEventListener('message', handleMessage);
    window.addEventListener('nk-open-openrouter-modal', handleOpenModal);
    window.addEventListener('nk-select-free-model', handleSelectFreeModel);
    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('nk-open-openrouter-modal', handleOpenModal);
      window.removeEventListener('nk-select-free-model', handleSelectFreeModel);
    };
  }, [handleConnectOpenRouter, setSelectedModel]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      // Persist the mode choice so it survives page reloads and new chats
      localStorage.setItem('nk-study-mode-active', String(isStudyMode));
      localStorage.setItem('nk-general-chat-active', String(!isStudyMode));
      window.dispatchEvent(new Event('nk-general-chat-change'));
    }
  }, [isStudyMode]);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isArtifactsOpen, setIsArtifactsOpen] = useState(false);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);

  const openArtifact = (artifactId: string) => {
    setSelectedArtifactId(artifactId);
    setIsArtifactsOpen(true);
  };

  // All completed generated documents in this conversation
  const conversationArtifacts = useMemo(() => {
    return messages
      .filter((m) => m.generatedDoc && m.generatedDoc.status === 'done')
      .map((m) => m.generatedDoc!);
  }, [messages]);

  // True if any document (presentation, docx, markdown) has been generated or is generating
  const hasGeneratedDocs = useMemo(() => {
    return messages.some(
      (m) => m.generatedDoc && (m.generatedDoc.status === 'done' || m.generatedDoc.status === 'generating')
    );
  }, [messages]);

  useEffect(() => {
    if (!hasGeneratedDocs && isArtifactsOpen) {
      setIsArtifactsOpen(false);
    }
  }, [hasGeneratedDocs, isArtifactsOpen]);

  const [quizLoading, setQuizLoading] = useState(false);
  const [agentSkillStatus, setAgentSkillStatus] = useState('');
  // Preserved quiz data for the reinforce flow.
  const lastQuizRef = useRef<MCQQuiz | null>(null);

  // Full-chat drag-and-drop state
  const [isWindowDragging, setIsWindowDragging] = useState(false);
  const windowDragCounterRef = useRef(0);

  // 48-Hour Invite vs Upgrade switch logic
  // After 48 hours of joining, the Invite button automatically switches to the Upgrade button
  const [isPast48Hours, setIsPast48Hours] = useState(false);

  useEffect(() => {
    const checkJoinTime = () => {
      // 1. Manual test/simulation override via query param ?test48h=true or localStorage
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('test48h') === 'true' || localStorage.getItem('nk-simulate-48h') === 'true') {
          setIsPast48Hours(true);
          return;
        }
      }

      // 2. Persistent join timestamp in localStorage (set on first visit / registration)
      let joinedAtStr = localStorage.getItem('nk-user-joined-at');
      if (!joinedAtStr) {
        joinedAtStr = localStorage.getItem('guest_created_at') || new Date().toISOString();
        localStorage.setItem('nk-user-joined-at', joinedAtStr);
      }

      const joinedAtMs = new Date(joinedAtStr).getTime();
      const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;
      if (!isNaN(joinedAtMs) && Date.now() - joinedAtMs >= FORTY_EIGHT_HOURS_MS) {
        setIsPast48Hours(true);
      } else {
        setIsPast48Hours(false);
      }
    };

    checkJoinTime();
  }, []);

  // Invite hover pop-up card state
  const [showInviteHover, setShowInviteHover] = useState(false);
  const inviteTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleInviteMouseEnter = () => {
    if (inviteTimerRef.current) clearTimeout(inviteTimerRef.current);
    setShowInviteHover(true);
  };

  const handleInviteMouseLeave = () => {
    inviteTimerRef.current = setTimeout(() => {
      setShowInviteHover(false);
    }, 200);
  };

  const handleWindowDragEnter = useCallback(
    (e: React.DragEvent) => {
      if (isGuest) return;
      e.preventDefault();
      e.stopPropagation();
      windowDragCounterRef.current += 1;
      if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
        setIsWindowDragging(true);
      }
    },
    [isGuest]
  );

  const handleWindowDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    windowDragCounterRef.current -= 1;
    if (windowDragCounterRef.current <= 0) {
      windowDragCounterRef.current = 0;
      setIsWindowDragging(false);
    }
  }, []);

  const handleWindowDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleWindowDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      windowDragCounterRef.current = 0;
      setIsWindowDragging(false);
      if (isGuest) return;

      const droppedFiles = Array.from(e.dataTransfer.files || []);
      const validFiles = droppedFiles.filter(
        (f) => f.type.startsWith('image/') || f.type !== ''
      );
      if (validFiles.length === 0) return;

      setAttachedFiles((prev) => [...prev, ...validFiles]);
      setPreviewUrls((prev) => [
        ...prev,
        ...validFiles.map((f) => (f.type.startsWith('image/') ? URL.createObjectURL(f) : '')),
      ]);
      toast.success(`${validFiles.length} file(s) attached`);
    },
    [isGuest]
  );

  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const modelMenuRef = useRef<HTMLDivElement>(null);

  // All free models are selectable in both guest and signed-in sessions.
  const MODELS = ALL_FREE_MODELS;

  const visibleModelNames = MODELS
    .filter((model) => model.isFlagship || (
      (availableModelIds === null || availableModelIds.includes(model.id)) &&
      (experimentalModelsEnabled || !model.badge.toLowerCase().includes('experimental'))
    ))
    .map((model) => model.name);

  const activeModel = MODELS.find((m) => m.id === selectedModel) || MODELS[0];

  const activeModelName = activeModel.name;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(event.target as Node)) {
        setIsModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('nk-sidebar-open');
    if (saved !== null) {
      setIsSidebarOpen(saved === 'true');
    }

    const handleSidebarChange = () => {
      const current = localStorage.getItem('nk-sidebar-open');
      if (current !== null) {
        setIsSidebarOpen(current === 'true');
      }
    };

    window.addEventListener('nk-sidebar-change', handleSidebarChange);
    return () => window.removeEventListener('nk-sidebar-change', handleSidebarChange);
  }, []);

  const centerInputRef = useRef<HTMLTextAreaElement>(null);
  const chatScrollContainerRef = useRef<HTMLDivElement>(null);
  const pendingQuestionScrollRef = useRef<string | null>(null);
  const sendInFlightRef = useRef(false);
  const chatAbortControllerRef = useRef<AbortController | null>(null);
  // Stable session id — mirrors `sessionId` prop (set by parent on resume load).
  const sessionIdRef = useRef(sessionId);
  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  // Scroll the chat's own viewport to the newly submitted question once.
  // Streaming token updates do not change the message count, so they never
  // move the viewport afterward.
  useEffect(() => {
    const questionId = pendingQuestionScrollRef.current;
    if (!questionId) return;
    const container = chatScrollContainerRef.current;
    if (!container) return;

    const frame = window.requestAnimationFrame(() => {
      const questionElement = container.querySelector<HTMLElement>(
        `[data-chat-message-id="${questionId}"]`
      );
      if (!questionElement) return;

      const containerTop = container.getBoundingClientRect().top;
      const questionTop = questionElement.getBoundingClientRect().top;
      // Clearance so questions stop comfortably below floating header buttons
      const targetScrollTop = container.scrollTop + questionTop - containerTop - 60;
      pendingQuestionScrollRef.current = null;
      container.scrollTo({ top: Math.max(0, targetScrollTop), behavior: 'smooth' });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [messages.length]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!messages.length) {
      setTimeout(() => centerInputRef.current?.focus(), 50);
    }
  }, [messages.length]);

  // Sync theme state with localStorage — server-safe: start with 'light', read localStorage after mount
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  useEffect(() => {
    const updateTheme = () => {
      const savedTheme = localStorage.getItem('nk-theme') as 'light' | 'dark' | null;
      const t = savedTheme || 'light';
      setTheme(t);
      applyTheme(t);
    };

    updateTheme();
    window.addEventListener('storage', updateTheme);
    return () => window.removeEventListener('storage', updateTheme);
  }, []);

  // Voice + attachments are handled by the PromptInput composer itself.
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      setAttachedFiles((prev) => [...prev, ...files]);

      // Create preview URLs
      const newPreviews = files.map((f) => {
        if (f.type.startsWith('image/')) return URL.createObjectURL(f);
        return 'doc'; // placeholder for non-images
      });
      setPreviewUrls((prev) => [...prev, ...newPreviews]);
    }
  };

  const removeAttachment = (index: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== index));
    setPreviewUrls((prev) => {
      const newUrls = [...prev];
      if (newUrls[index] !== 'doc') URL.revokeObjectURL(newUrls[index]);
      newUrls.splice(index, 1);
      return newUrls;
    });
  };

  const convertFilesToBase64 = async (
    files: File[]
  ): Promise<{ data: string; mimeType: string; text?: string; fileName?: string }[]> => {
    const resolveMimeType = (file: File) => {
      if (file.type && file.type.trim().length > 0) return file.type;
      const ext = file.name.toLowerCase().split('.').pop() || '';
      if (ext === 'png') return 'image/png';
      if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
      if (ext === 'webp') return 'image/webp';
      if (ext === 'gif') return 'image/gif';
      if (ext === 'svg') return 'image/svg+xml';
      if (ext === 'pdf') return 'application/pdf';
      if (ext === 'docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      if (ext === 'doc') return 'application/msword';
      if (ext === 'pptx') return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
      if (ext === 'ppt') return 'application/vnd.ms-powerpoint';
      if (ext === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      if (ext === 'xls') return 'application/vnd.ms-excel';
      if (ext === 'csv') return 'text/csv';
      if (ext === 'txt') return 'text/plain';
      if (ext === 'md') return 'text/markdown';
      if (ext === 'json') return 'application/json';
      return 'application/octet-stream';
    };

    return Promise.all(
      files.map((file) => {
        return new Promise<{ data: string; mimeType: string; text?: string; fileName?: string }>(
          (resolve, reject) => {
            const detectedMime = resolveMimeType(file);
            const isTextFile =
              detectedMime.startsWith('text/') ||
              file.name.endsWith('.md') ||
              file.name.endsWith('.json') ||
              file.name.endsWith('.csv') ||
              file.name.endsWith('.xml') ||
              file.name.endsWith('.yaml') ||
              file.name.endsWith('.yml') ||
              file.name.endsWith('.txt');

            if (isTextFile) {
              const reader = new FileReader();
              reader.onload = () => {
                const textContent = reader.result as string;
                resolve({ data: '', mimeType: detectedMime, text: textContent, fileName: file.name });
              };
              reader.onerror = reject;
              reader.readAsText(file);
            } else {
              const reader = new FileReader();
              reader.onload = () => {
                const result = reader.result as string;
                const isRasterImage =
                  detectedMime.startsWith('image/') &&
                  !detectedMime.includes('svg') &&
                  !detectedMime.includes('gif');

                if (isRasterImage && result.startsWith('data:image/')) {
                  // Compress large screenshots/photos to crisp JPEG (<= 1280px) so free
                  // vision endpoints accept the payload quickly without 413/5xx failures.
                  const img = new Image();
                  img.onload = () => {
                    const maxDim = 1280;
                    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                    if (scale === 1 && result.length <= 450_000) {
                      const base64Data = result.includes(',') ? result.split(',')[1] : result;
                      resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
                      return;
                    }
                    try {
                      const canvas = document.createElement('canvas');
                      canvas.width = Math.max(1, Math.round(img.width * scale));
                      canvas.height = Math.max(1, Math.round(img.height * scale));
                      const ctx = canvas.getContext('2d');
                      if (!ctx) {
                        const base64Data = result.includes(',') ? result.split(',')[1] : result;
                        resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
                        return;
                      }
                      ctx.fillStyle = '#ffffff';
                      ctx.fillRect(0, 0, canvas.width, canvas.height);
                      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                      const compressed = canvas.toDataURL('image/jpeg', 0.85);
                      const base64Data = compressed.includes(',') ? compressed.split(',')[1] : compressed;
                      resolve({ data: base64Data, mimeType: 'image/jpeg', fileName: file.name });
                    } catch {
                      const base64Data = result.includes(',') ? result.split(',')[1] : result;
                      resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
                    }
                  };
                  img.onerror = () => {
                    const base64Data = result.includes(',') ? result.split(',')[1] : result;
                    resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
                  };
                  img.src = result;
                  return;
                }

                const base64Data = result.includes(',') ? result.split(',')[1] : result;
                resolve({ data: base64Data, mimeType: detectedMime, fileName: file.name });
              };
              reader.onerror = reject;
              reader.readAsDataURL(file);
            }
          }
        );
      })
    );
  };

  // ── Image Generation ──────────────────────────────────────────────────────

  const getImageRequestOptions = (rawPrompt: string, fallbackAspectRatio?: string) => {
    const ratioDirective = /(?:--ar\s*|aspect\s*ratio\s*)(1:1|16:9|9:16|4:3|3:4|3:2|2:3|4:5|5:4)/i;
    const match = rawPrompt.match(ratioDirective);
    const resolutionDirective = /--resolution\s*=?\s*(512|768|1k|1\.5k|2k|4k)\b/i;
    const resolutionMatch = rawPrompt.match(resolutionDirective);
    const prompt = rawPrompt.replace(ratioDirective, '').replace(resolutionDirective, '').trim()
      .replace(/\bporche\b/gi, 'Porsche')
      .replace(/\bbloosme\b/gi, 'blossom')
      .replace(/\bblossome\b/gi, 'blossom')
      .replace(/\benviorn(?:wmnt|ment)\b/gi, 'environment');
    const aspectRatio = match?.[1]
      ? match[1]
      : /\b(portrait|vertical|phone wallpaper)\b/i.test(prompt)
        ? '9:16'
        : /\b(landscape|wide|banner|wallpaper)\b/i.test(prompt)
          ? '16:9'
          : fallbackAspectRatio || '1:1';
    return {
      prompt: prompt || rawPrompt.trim(),
      aspectRatio,
      resolution: resolutionMatch?.[1].toUpperCase() || '1K',
    };
  };

  /** Send an image generation request and stream the result into the chat. */
  const handleImageSend = async (
    prompt: string,
    referenceImageUrl?: string,
    referencePrompt?: string,
    referenceAspectRatio?: string,
    shouldEnhancePrompt = enhanceImagePrompts,
    referenceStyle?: string
  ) => {
    if (!prompt.trim() || isStreaming) return;
    const imageRequest = getImageRequestOptions(prompt, referenceAspectRatio);

    const formatTimestamp = () => {
      try {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch (_) {
        const now = Date.now();
        return `${new Date(now).getHours()}:${String(new Date(now).getMinutes()).padStart(2, '0')}`;
      }
    };

    const userMsg: ChatMessage = {
      id: createMessageId(),
      role: 'user',
      content: prompt,
      mode,
      timestamp: formatTimestamp(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
      images: [],
    };

    const imageId = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const assistantMsg: ChatMessage = {
      id: createMessageId(),
      role: 'assistant',
      content: '',
      mode,
      timestamp: formatTimestamp(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
      images: [{
        id: imageId,
        url: '',
        prompt: imageRequest.prompt,
        aspectRatio: imageRequest.aspectRatio,
        referenceImageUrl,
        status: shouldEnhancePrompt ? 'enhancing' : 'generating',
      }],
    };

    const newMessages = [...messages, userMsg, assistantMsg];
    pendingQuestionScrollRef.current = userMsg.id;
    setMessages(newMessages);
    setInputValue('');
    setIsStreaming(true);
    setHeavyLoading({
      active: true,
      type: 'image',
      states: [
        ...(shouldEnhancePrompt ? ['Enhancing your prompt'] : []),
        'Crafting composition',
        'Rendering image',
        'Applying finishing touches',
      ],
    });

    // Persist the user prompt to transcript (images themselves are stripped).
    if (!isGuest) {
      saveChatSession({
        id: sessionIdRef.current,
        title: prompt.length > 60 ? prompt.slice(0, 57) + '…' : prompt,
        subject: selectedContext.subject,
        unit: selectedContext.unit,
        mode,
        timestamp: Date.now(),
      });
      saveChatTranscript(sessionIdRef.current, newMessages);
    }

    // Get user's personal OpenRouter key if available (server falls back to Flux generator)
    const userApiKey = typeof window !== 'undefined'
      ? localStorage.getItem('user_openrouter_key') ||
        (document.cookie.split('; ').find((row) => row.startsWith('user_openrouter_key='))?.split('=')[1] ?? '')
      : '';

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userApiKey) headers['Authorization'] = `Bearer ${userApiKey}`;
      let generationPrompt = imageRequest.prompt;
      let generationStyle: string | undefined;
      let generationResolution = imageRequest.resolution;
      let promptWasEnhanced = false;
      const noteEnhancementFallback = () => {
        setMessages((prev) => prev.map((message) => {
          if (message.id !== assistantMsg.id || !message.images?.length) return message;
          return {
            ...message,
            images: [{
              ...message.images[0],
              enhancementWarning: 'Prompt enhancement is unavailable. Using your original prompt.',
            }],
          };
        }));
      };
      if (shouldEnhancePrompt) {
        try {
          const enhanceResponse = await fetch('/api/enhance-prompt', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              prompt: imageRequest.prompt,
              style: referenceStyle,
              aspectRatio: imageRequest.aspectRatio,
              resolution: imageRequest.resolution,
              referencePrompt,
              isEdit: Boolean(referenceImageUrl),
            }),
          });
          if (enhanceResponse.ok) {
            const enhancement = await enhanceResponse.json() as {
              enhancedPrompt?: string;
              style?: string;
              enhanced?: boolean;
              resolution?: string;
            };
            if (typeof enhancement.enhancedPrompt === 'string' && enhancement.enhancedPrompt.trim()) {
              generationPrompt = enhancement.enhancedPrompt.trim();
              generationStyle = enhancement.style;
              generationResolution = enhancement.resolution || generationResolution;
              promptWasEnhanced = true;
              setMessages((prev) => prev.map((message) => {
                if (message.id !== assistantMsg.id || !message.images?.length) return message;
                return {
                  ...message,
                  images: [{
                    ...message.images[0],
                    enhancedPrompt: enhancement.enhanced ? generationPrompt : undefined,
                    style: generationStyle,
                    status: 'generating',
                  }],
                };
              }));
            }
          } else {
            noteEnhancementFallback();
            console.warn('[Image Generation] Prompt enhancement unavailable; using the original prompt.');
          }
        } catch {
          noteEnhancementFallback();
          console.warn('[Image Generation] Prompt enhancement failed; using the original prompt.');
        }
      }
      setMessages((prev) => prev.map((message) => {
        if (message.id !== assistantMsg.id || !message.images?.length) return message;
        return { ...message, images: [{ ...message.images[0], status: 'generating' }] };
      }));

      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...imageRequest,
          prompt: generationPrompt,
          originalPrompt: imageRequest.prompt,
          promptIsEnhanced: promptWasEnhanced,
          promptIsFinal: true,
          style: generationStyle,
          resolution: generationResolution,
          referenceImageUrl,
          referencePrompt,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if ((res.status === 401 || res.status === 403) && userApiKey) {
          toast.error('Your connected API key was rejected. Please check your key settings.');
          handleConnectOpenRouter();
        }
        throw new Error(data.error || `Image generation failed (${res.status})`);
      }

      const imageResult = (await res.json()) as { imageUrl: string; model?: string; revisedPrompt?: string; style?: string };
      if (typeof imageResult?.imageUrl !== 'string' || !imageResult.imageUrl) {
        throw new Error('The image model returned an empty result. Please try again.');
      }
      const { imageUrl } = imageResult;

      addGeneratedAsset({
        title: prompt.length > 42 ? `${prompt.slice(0, 42)}…` : prompt,
        type: 'image',
        description: 'Generated by e-Mate',
        url: imageUrl,
      });

      // Patch the assistant message's image to done state.
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== assistantMsg.id || !m.images?.length) return m;
          return {
            ...m,
            images: [{
              ...m.images[0],
              url: imageUrl,
              model: imageResult.model,
              revisedPrompt: imageResult.revisedPrompt,
              style: imageResult.style || generationStyle,
              status: 'done',
            }],
          };
        })
      );
    } catch (err: any) {
      const msg = err?.message || 'Image generation failed. Try again.';
      toast.error(msg);
      // Patch the image to error state so the user can retry.
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== assistantMsg.id || !m.images?.length) return m;
          return {
            ...m,
            images: [{ ...m.images[0], status: 'error', errorMessage: msg }],
            content: msg,
          };
        })
      );
    } finally {
      setIsStreaming(false);
      setHeavyLoading({ active: false, type: null, states: [] });
    }
  };

  /** Re-run image generation for an existing assistant message's image. */
  const handleRegenerateImage = async (
    messageId: string,
    imageId: string,
    prompt: string,
    promptIsEnhanced = false
  ) => {
    if (isStreaming) return;

    const referenceImageUrl = messages
      .find((message) => message.id === messageId)
      ?.images?.find((image) => image.id === imageId)?.referenceImageUrl;

    // Set the image back to generating state.
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.images) return m;
        return {
          ...m,
          images: m.images.map((img) =>
            img.id === imageId ? { ...img, url: '', status: 'generating' as const } : img
          ),
        };
      })
    );
    setIsStreaming(true);
    const previousImage = messages
      .find((message) => message.id === messageId)
      ?.images?.find((image) => image.id === imageId);
    const imageRequest = getImageRequestOptions(prompt, previousImage?.aspectRatio);

    const userApiKey = typeof window !== 'undefined'
      ? localStorage.getItem('user_openrouter_key') ||
        (document.cookie.split('; ').find((row) => row.startsWith('user_openrouter_key='))?.split('=')[1] ?? '')
      : '';

    try {
      const regenHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userApiKey) regenHeaders['Authorization'] = `Bearer ${userApiKey}`;
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: regenHeaders,
        body: JSON.stringify({
          ...imageRequest,
          referenceImageUrl,
          referencePrompt: previousImage?.prompt,
          originalPrompt: previousImage?.prompt,
          promptIsEnhanced,
          promptIsFinal: true,
          style: previousImage?.style,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if ((res.status === 401 || res.status === 403) && userApiKey) {
          toast.error('Your connected API key was rejected. Please check your key settings.');
          handleConnectOpenRouter();
        }
        throw new Error(data.error || `Image generation failed (${res.status})`);
      }

      const imageResult = (await res.json()) as { imageUrl: string; model?: string; revisedPrompt?: string; style?: string };
      if (typeof imageResult?.imageUrl !== 'string' || !imageResult.imageUrl) {
        throw new Error('The image model returned an empty result. Please try again.');
      }
      const { imageUrl } = imageResult;

      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId || !m.images) return m;
          return {
            ...m,
            images: m.images.map((img) =>
              img.id === imageId ? {
                ...img,
                url: imageUrl,
                aspectRatio: imageRequest.aspectRatio,
                model: imageResult.model,
                revisedPrompt: imageResult.revisedPrompt,
                style: imageResult.style || previousImage?.style,
                enhancedPrompt: promptIsEnhanced ? imageRequest.prompt : img.enhancedPrompt,
                status: 'done' as const,
              } : img
            ),
          };
        })
      );
    } catch (err: any) {
      toast.error(err?.message || 'Regeneration failed. Try again.');
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== messageId || !m.images) return m;
          return {
            ...m,
            images: m.images.map((img) =>
              img.id === imageId ? { ...img, status: 'error' as const, errorMessage: err?.message || 'Image generation failed. Try again.' } : img
            ),
          };
        })
      );
    } finally {
      setIsStreaming(false);
    }
  };

  // ── Document Generation ────────────────────────────────────────────────────

  /** Generate a document (DOCX / PPTX) and attach it to the chat as an artifact. */
  const handleDocumentSend = async (
    prompt: string,
    format: 'docx' | 'pptx',
    continuation?: { assistantMessageId: string; originalPrompt: string; audience: string; baseMessages?: ChatMessage[] }
  ) => {
    if (!prompt.trim() || isStreaming) return;
    const formatTimestamp = () => {
      try { return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
      catch (_) { return ''; }
    };

    const userMsg: ChatMessage | null = continuation ? null : {
      id: createMessageId(),
      role: 'user',
      content: prompt,
      mode,
      timestamp: formatTimestamp(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
    };

    const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const assistantMsg: ChatMessage = {
      id: continuation?.assistantMessageId ?? createMessageId(),
      role: 'assistant',
      content: continuation
        ? `Building it now — a ${continuation.audience} presentation. I’ll share it here as soon as it’s ready.`
        : '',
      mode,
      timestamp: formatTimestamp(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
      generatedDoc: {
        id: docId,
        title: (continuation?.originalPrompt ?? prompt).length > 60 ? (continuation?.originalPrompt ?? prompt).slice(0, 57) + '…' : (continuation?.originalPrompt ?? prompt),
        content: '',
        format,
        status: 'generating',
      },
    };

    const priorMessages = continuation?.baseMessages ?? messages;
    if (userMsg) pendingQuestionScrollRef.current = userMsg.id;
    const queuedMessages = continuation
      ? priorMessages.some((message) => message.id === continuation.assistantMessageId)
        ? priorMessages.map((message) => message.id === continuation.assistantMessageId ? assistantMsg : message)
        : [...priorMessages, assistantMsg]
      : [...priorMessages, userMsg!, assistantMsg];
    setMessages(queuedMessages);
    setInputValue('');
    setIsStreaming(true);
    setHeavyLoading({
      active: true,
      type: format,
      states: format === 'pptx'
        ? [
            'Researching topic',
            'Structuring slides',
            'Writing content',
            'Designing layout',
            'Building presentation',
          ]
        : [
            'Researching topic',
            'Drafting document',
            'Formatting sections',
            'Finalising document',
          ],
    });

    if (!isGuest) {
      void saveChatSession({
        id: sessionIdRef.current,
        title: (continuation?.originalPrompt ?? prompt).length > 60 ? `${(continuation?.originalPrompt ?? prompt).slice(0, 57)}…` : continuation?.originalPrompt ?? prompt,
        subject: selectedContext.subject,
        unit: selectedContext.unit,
        mode,
        timestamp: Date.now(),
      });
      void saveChatTranscript(sessionIdRef.current, queuedMessages);
    }

    const userApiKey = typeof window !== 'undefined'
      ? localStorage.getItem('user_openrouter_key') ||
        (document.cookie.split('; ').find((row) => row.startsWith('user_openrouter_key='))?.split('=')[1] ?? '')
      : '';

    try {
      const docHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userApiKey) docHeaders['Authorization'] = `Bearer ${userApiKey}`;

      const res = await fetch('/api/generate-document', {
        method: 'POST',
        headers: docHeaders,
        body: JSON.stringify({
          prompt,
          format,
          model: selectedModel || 'emate',
          userApiKey,
          recentContext: buildDocumentContext(continuation ? priorMessages.filter((message) => message.id !== continuation.assistantMessageId) : priorMessages),
          notebookContext: isStudyMode ? buildNotebookContext(selectedContext.subject) : '',
          subject: selectedContext.subject,
          unit: selectedContext.unit,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Document generation failed (${res.status})`);
      }

      const { content, title, wordCount } = data as { content: string; title: string; wordCount: number };

      const assistantNarration = format === 'pptx'
        ? `I have crafted **${title}**. Open it in the Files panel to preview the cover and slides, or download the PowerPoint (.pptx).`
        : `I have prepared a comprehensive document for **${title}**. You can download the complete Word document (.docx) or view the structured sections below.`;

      const completedMessages: ChatMessage[] = queuedMessages.map((m) => {
          if (m.id !== assistantMsg.id || !m.generatedDoc) return m;
          return {
            ...m,
            content: assistantNarration,
            generatedDoc: {
              ...m.generatedDoc,
              title,
              content,
              wordCount,
              status: 'done' as const,
            },
          };
        });
      setMessages(completedMessages);
      void saveChatTranscript(sessionIdRef.current, completedMessages);
      if (format === 'pptx') setSelectedArtifactId(docId);
      setIsArtifactsOpen(true);
    } catch (err: any) {
      const msg = err?.message || 'Document generation failed. Please try again.';
      toast.error(msg);
      const failedMessages: ChatMessage[] = queuedMessages.map((m) => {
          if (m.id !== assistantMsg.id || !m.generatedDoc) return m;
          return {
            ...m,
            content: msg,
            generatedDoc: { ...m.generatedDoc, status: 'error' as const, errorMessage: msg },
          };
        });
      setMessages(failedMessages);
      if (!isGuest) void saveChatTranscript(sessionIdRef.current, failedMessages);
    } finally {
      setIsStreaming(false);
      setHeavyLoading({ active: false, type: null, states: [] });
    }
  };

  const handlePresentationChoice = async (
    assistantMessageId: string,
    originalPrompt: string,
    choice: 'college' | 'overview' | 'technical'
  ) => {
    if (sendInFlightRef.current || isStreaming) return;
    const requestMessage = messages.find((message) => message.id === assistantMessageId);
    if (!requestMessage?.presentationRequest || requestMessage.presentationRequest.selected) return;
    sendInFlightRef.current = true;
    const audienceGuidance = {
      college: 'Create this for a college class. Assume an undergraduate student audience, explain key concepts clearly, and include useful examples and classroom takeaways.',
      overview: 'Create a general-audience overview. Keep it accessible, explain the essentials without assuming prior expertise, and focus on the big picture.',
      technical: 'Create a technical deep dive for readers with relevant technical background. Include precise terminology, mechanisms, architectures or methods, tradeoffs, and limitations.',
    }[choice];
    const audienceLabel = {
      college: 'college-level',
      overview: 'general overview',
      technical: 'technical deep dive',
    }[choice];

    const selectedMessages = messages.map((message) => message.id === assistantMessageId
      ? { ...message, presentationRequest: { prompt: originalPrompt, selected: choice } }
      : message);
    const choiceLabel = {
      college: 'For a college class',
      overview: 'Just a general overview',
      technical: 'A technical deep dive',
    }[choice];
    const choiceMessage: ChatMessage = {
      id: createMessageId(),
      role: 'user',
      content: choiceLabel,
      mode,
      timestamp: new Date().toISOString(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
    };
    const presentationMessages = [...selectedMessages, choiceMessage];
    setMessages(presentationMessages);
    void saveChatTranscript(sessionIdRef.current, presentationMessages);
    try {
      await handleDocumentSend(`${originalPrompt}\n\nPresentation audience and depth: ${audienceGuidance}`, 'pptx', {
        assistantMessageId: createMessageId(),
        originalPrompt,
        audience: audienceLabel,
        baseMessages: presentationMessages,
      });
    } finally {
      sendInFlightRef.current = false;
    }
  };

  // ── Quiz / Study Agent Orchestrator ────────────────────────────────────────

  const isQuizMetaQuestion = (text: string): boolean => {
    return (
      /\b(?:how (?:do|can) (?:i|we)|how to|explain how to|what is the process to)\b.{0,40}\b(?:generate|create|make|prepare|build|code|write)\b/i.test(text) ||
      /\b(?:what\s+is|define|meaning\s+of|explain\s+what\s+is)\s+(?:a\s+|an\s+)?(?:quiz|test|mcq)\b/i.test(text)
    );
  };

  const isQuizRequest = (raw: string): boolean => {
    const text = (raw || '').trim();
    if (!text) return false;
    if (isQuizMetaQuestion(text)) return false;

    // Slash commands
    if (/^\/(?:quiz|mcq|test)\b/i.test(text)) return true;

    // Standalone single/double keywords: "quiz", "quiz?", "a quiz", "mcq", "mcqs", "quick quiz", "pop quiz", "interactive quiz", "quiz please", "test"
    if (/^(?:please\s+)?(?:a\s+|an\s+|the\s+)?(?:quick\s+|pop\s+|short\s+|interactive\s+|practice\s+|mock\s+|exam\s+)?(?:quiz|quizzes|mcq|mcqs|test)\s*(?:please|now)?\??$/i.test(text)) {
      return true;
    }

    // Explicit triggers
    if (
      /\b(?:quiz\s*me|test\s*me|quiz\s+(?:on|about)\b|test\s+(?:on|about)\b|mcqs?\s+(?:on|about)\b|give\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|make\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|create\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|generate\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|prepare\s+(?:me\s+)?(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|start\s+(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|take\s+(?:a\s+|an\s+)?(?:quiz|test|mcqs?)|practice\s+(?:quiz|test|mcqs?|questions?)|ask\s+me\s+(?:some\s+|a\s+few\s+)?questions?|quiz\s+time|quiz\s+questions?|interactive\s+quiz)\b/i.test(text)
    ) {
      return true;
    }

    // [Topic] + quiz/test (e.g. "nlp quiz", "python quiz", "react mcqs", "machine learning test")
    if (/\b(?:[a-z0-9_-]+\s+){0,3}(?:quiz|quizzes|mcqs?)\b/i.test(text)) {
      return true;
    }

    // Broad want/need quiz or test
    if (/\b(?:quiz|test|mcqs?)\b/i.test(text) && /\b(?:want|need|give|take|start|begin|do|have|practice|run|play)\b/i.test(text)) {
      return true;
    }

    return false;
  };

  const cleanQuizTopic = (raw: string): string => {
    return raw
      .replace(/^\/(?:quiz|mcq|test)\s*/i, '')
      .replace(/\b(?:can you|could you|please|quiz me|test me|give me|make me|make|generate|create|prepare|start|take|ask me|quiz|test|mcqs?|questions?|few|a|an|some|about|on|for me|tell me about|explain|what is|how does)\b/gi, ' ')
      .replace(/[^\w\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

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
      const recentTopic = [...baseMessages.slice(0, -2)]
        .reverse()
        .map((message) => message.role === 'user' ? cleanQuizTopic(message.content) : '')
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

      if (!inferredTopic && !selectedContext.subject && !selectedContext.unit && !notebookContext && !recentConversation) {
        const next = baseMessages.map((message) => message.id === placeholderId
          ? { ...message, content: 'What topic would you like me to quiz you on?' }
          : message);
        setMessages(next);
        void saveChatTranscript(targetChatId, next);
        return;
      }

      const userApiKey = typeof window !== 'undefined'
        ? localStorage.getItem('user_openrouter_key') ||
          document.cookie
            .split('; ')
            .find((row) => row.startsWith('user_openrouter_key='))
            ?.split('=')[1]
            ?.replace(/^"|"$/g, '') || ''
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
      const next = baseMessages.map((message) => (message.id === placeholderId ? assistantMsg : message));
      setMessages(next);
      void saveChatTranscript(targetChatId, next);
    } catch (err: any) {
      const errorMessage = err.message || 'Could not generate quiz. Please try again.';
      toast.error(errorMessage);
      const next = baseMessages.map((message) => message.id === placeholderId
        ? { ...message, content: `I couldn't create the quiz: ${errorMessage}` }
        : message);
      setMessages(next);
      void saveChatTranscript(targetChatId, next);
    } finally {
      setQuizLoading(false);
    }
  };

  const FLASHCARD_REQUEST = /(?:^\/flashcards?\b|\b(?:flashcards?|flash-cards?|flash cards?)\b)/i;
  const FLASHCARD_META_QUESTION = /\b(?:how (?:do|can) (?:i|we)|how to|explain how to|what is the process to)\b.{0,40}\b(?:generate|create|make|prepare)\b/i;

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
        .replace(/\b(?:can you|could you|please|make me|give me|make|generate|create|prepare|show|start|flashcards?|flash-cards?|flash cards?|cards?|a|an|some|deck|of|about|on|for me)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const recentTopic = [...baseMessages.slice(0, -2)]
        .reverse()
        .find((message) => message.role === 'user')?.content.trim();

      const flashcardTopic = inferredTopic || selectedContext.subject || recentTopic || 'General Study';

      const userApiKey = typeof window !== 'undefined'
        ? localStorage.getItem('user_openrouter_key') ||
          document.cookie
            .split('; ')
            .find((row) => row.startsWith('user_openrouter_key='))
            ?.split('=')[1]
            ?.replace(/^"|"$/g, '') || ''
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

      const next = baseMessages.map((message) => (message.id === placeholderId ? assistantMsg : message));
      setMessages(next);
      void saveChatTranscript(targetChatId, next);
    } catch (err: any) {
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

    const next = messages.map((message) => message.id === messageId
      ? {
          ...message,
          quizSubmission: submission,
        }
      : message);
    setMessages(next);
    void saveChatTranscript(sessionIdRef.current, next);
  };

  const handleReinforce = async (weakTopics: string[], submissionData?: MCQSubmission, quizContext?: MCQQuiz) => {
    const lastQuiz = quizContext || lastQuizRef.current;

    if (!lastQuiz || !submissionData) {
      // Fallback when submission context is missing
      const prompt = `Please explain these concepts in detail with examples: ${weakTopics.join(', ')}`;
      await handleSend(prompt, undefined, true);
      return;
    }

    // Build a per-question mistake breakdown from the user's actual wrong answers
    const incorrectQuestions = submissionData.answers
      ? Object.entries(submissionData.answers)
          .map(([questionId, selectedOption]) => {
            const q = lastQuiz.questions.find((item) => item.id === questionId);
            if (!q || selectedOption === q.correctAnswer) return null;
            return {
              question: q.question,
              userAnswer: q.options[selectedOption] || 'No answer',
              correctAnswer: q.options[q.correctAnswer],
              explanation: q.explanation,
              topicTag: q.topicTag,
            };
          })
          .filter(Boolean)
      : [];

    if (incorrectQuestions.length === 0) {
      // All correct — just reinforce the weak topic areas
      const prompt = `I did well on the quiz but want to strengthen my understanding of: ${weakTopics.join(', ')}. Please explain each concept in depth with examples and exam tips.`;
      await handleSend(prompt, undefined, true);
      return;
    }

    const mistakeBreakdown = incorrectQuestions
      .map(
        (q, idx) =>
          `${idx + 1}. **Question:** ${q?.question}\n` +
          `   - **My Answer:** ${q?.userAnswer} (Incorrect)\n` +
          `   - **Correct Answer:** ${q?.correctAnswer}\n` +
          `   - **Why:** ${q?.explanation}`
      )
      .join('\n\n');

    const prompt =
      `I took a quiz on **${lastQuiz.subject || 'this topic'}** and scored poorly on the following questions:\n\n` +
      `${mistakeBreakdown}\n\n` +
      `Please do the following:\n` +
      `1. Explain **WHY** my selected answer was incorrect for each question.\n` +
      `2. Break down the core concept behind the correct answer in simple terms.\n` +
      `3. Provide a quick tip or mnemonic so I don't make this mistake again.`;

    await handleSend(prompt, undefined, true);
  };

  const handleSend = async (
    text?: string,
    attachmentOverride?: File[] | boolean,
    _systemAction?: boolean,
    shouldEnhanceImagePrompt = enhanceImagePrompts
  ) => {
    setAgentSkillStatus('');
    // Support legacy call-site: handleSend(prompt, true) where second arg is the flag
    const isSystemAction = _systemAction === true || attachmentOverride === true;
    const actualAttachments = Array.isArray(attachmentOverride) ? attachmentOverride : undefined;
    const content = (text ?? inputValue).trim();
    if (!content || isStreaming || quizLoading || sendInFlightRef.current) return;
    // React state updates are asynchronous. This ref closes the short window in
    // which Enter and a click (or two rapid clicks) can submit the same turn.
    sendInFlightRef.current = true;

    // Resolve or generate active target chat ID
    const targetChatId =
      sessionIdRef.current && sessionIdRef.current !== 'chat-new'
        ? sessionIdRef.current
        : `chat-${Date.now()}`;
    sessionIdRef.current = targetChatId;

    // Clear main input search bar immediately so Enter feels instant.
    setInputValue('');

    // Fast-path regex checks so obvious chat/question/artifact prompts never wait
    // on the remote /api/analyze-intent round-trip before switching to full-screen chat.
    const lowerContent = content.trim().toLowerCase();
    const hasAttachments = Boolean((actualAttachments ?? attachedFiles).length > 0);
    const explicitPresentation =
      /\b(?:create|creat|make|mak|generate|genarte|genrate|generat|generte|build|buld|prepare|design|give\s+me|write|writ)\b.*\b(?:presentation|ppt|pptx|powerpoint|slide\s+deck|slides?)\b/i.test(lowerContent) ||
      /\b(?:presentation|ppt|pptx|powerpoint|slide\s+deck)\b.*\b(?:about|on|for|regarding)\b/i.test(lowerContent);
    const explicitDocument =
      /\b(?:create|make|generate|write|prepare|export|download|draft)\b.{0,60}\b(?:document|docx|word\s+file|report|pdf|resume|cv|essay|study\s+guide|proposal|file)\b/i.test(lowerContent);
    const explicitSlashImage = /^\/(?:image|img|draw)\s+/.test(lowerContent);
    const explicitQuizOrFlashcard = isQuizRequest(content) || FLASHCARD_REQUEST.test(content);
    const likelyAmbiguousCreation =
      /\b(?:create|make|generate|build|prepare|design|draw|paint|sketch|export|draft|slides?|deck|ppt|pptx|doc|docx|pdf|quiz|flashcards?|image|picture|poster|logo|diagram)\b/i.test(lowerContent);

    let analyzedIntent: 'presentation' | 'document' | 'image' | 'quiz' | 'flashcards' | 'chat' | null = null;
    if (
      !isSystemAction &&
      !hasAttachments &&
      !explicitPresentation &&
      !explicitDocument &&
      !explicitSlashImage &&
      !explicitQuizOrFlashcard &&
      likelyAmbiguousCreation
    ) {
      try {
        const intentHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
        const intentKey = typeof window !== 'undefined' ? localStorage.getItem('user_openrouter_key') : null;
        if (intentKey) intentHeaders.Authorization = `Bearer ${intentKey}`;
        const intentResponse = await fetch('/api/analyze-intent', {
          method: 'POST',
          headers: intentHeaders,
          body: JSON.stringify({ prompt: content }),
          signal: AbortSignal.timeout(1_500),
        });
        if (intentResponse.ok) {
          const analysis = await intentResponse.json();
          if (analysis.confidence >= 0.65) analyzedIntent = analysis.intent;
        }
      } catch {
        // Keep chat responsive if model-based analysis is unavailable.
      }
    }

    const presentationIntent = analyzedIntent === 'presentation' || explicitPresentation;
    const documentIntent = analyzedIntent === 'document' || explicitDocument;

    // Route image requests before flashcard, quiz, document, credit, or text-chat
    // handling so the language model cannot answer with a fake image URL.
    const slashImageMatch = content.match(/^\/(?:image|img|draw)\s+(.+)/i);
    const latestGeneratedImage = [...messages].reverse()
      .flatMap((message) => message.images || [])
      .find((image) => image.status === 'done' && image.url);
    // Normalize common typing variants for routing and the image prompt while
    // leaving the user's displayed chat message unchanged.
    const imageIntentText = content.replace(/\bgen(?:rate|arate|arte)\b/gi, 'generate');
    const imageEditIntent =
      /\b(?:make|edit|change|modify|improve|enhance|beautify|more beautiful|better|nicer|retouch|rework|update|keep|remove|add|replace|turn|convert)\b/i.test(content) &&
      /\b(?:image|picture|photo|it|this|that|same|more beautiful|better|nicer|brighter|darker|sharper|background|color|colour|style|look|subject|car|object|realistic|cinematic|polished)\b/i.test(content);
    const visualOutput =
      /\b(?:image|picture|photo|photograph|illustration|drawing|visual|graphic|artwork|logo|icon|poster|wallpaper|diagram|infographic|portrait|banner|cover|avatar|thumbnail|concept art|scene|render|sticker|mockup|book cover)\b/i.test(content);
    const visualCreationVerb =
      /\b(?:generate|create|make|draw|paint|render|illustrate|design|sketch|visualize|depict|produce|craft|show me)\b/i.test(imageIntentText);
    const visualSubject =
      /\b(?:car|vehicle|cat|dog|animal|bird|flower|tree|forest|mountain|beach|landscape|city|house|building|person|portrait|character|robot|dragon|spaceship|planet|galaxy|food|cake|room|garden|island|ocean|sunset|outfit|dress|shoe|product|mascot|creature)s?\b/i.test(content);
    const directVisualAction =
      /^\s*(?:please\s+)?(?:draw|paint|illustrate|sketch|visualize|depict|render)\s+(?:(?:me|a|an|the)\s+)?[a-z]/i.test(content);
    const directImagePrompt =
      /^\s*(?:(?:please|can you|could you|would you)\s+)?(?:(?:make|create|generate|draw|paint|design)\s+)?(?:me\s+)?(?:an?\s+)?(?:image|picture|photo|portrait|illustration|drawing|logo|poster|wallpaper|diagram|infographic|avatar|sticker)\s+(?:of|for|showing|with)\b/i.test(content) ||
      /\b(?:can|could|would)\s+i\s+(?:get|have|see)\s+(?:an?\s+)?(?:image|picture|photo|illustration|drawing)\b/i.test(content);
    const naturalImageIntent =
      (visualCreationVerb && (visualOutput || visualSubject)) || directVisualAction || directImagePrompt ||
      /\b(?:show|give)\s+me\s+(?:an?\s+)?(?:image|picture|photo|visual|illustration|drawing|render)\b/i.test(content);
    const imageMetaQuestion =
      /^(?:how|why|what is|when|where|explain|tell me about|can you (?:explain|tell me how)|could you (?:explain|tell me how))\b/i.test(content) ||
      /\b(?:understand|learn about|teach me about)\b.{0,80}\b(?:image generation|image models?|visual generation)\b/i.test(content);
    const personalImageRequest =
      /\b(?:i want|i need|i would like|i'd like)\b[\s\S]{0,80}\b(?:image|picture|photo|illustration|drawing|visual|graphic|artwork|logo|icon|poster|wallpaper|diagram|infographic|portrait|banner|cover|avatar|thumbnail|sticker)\b/i.test(content);
    const additionalImageMetaQuestion =
      /\b(?:know about|learn about|understand|explain)\b[\s\S]{0,80}\b(?:image generation|image models?|visual generation)\b/i.test(content);
    if (!isSystemAction && !presentationIntent && !documentIntent && latestGeneratedImage && imageEditIntent) {
      router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
      try {
        // Keep the user's natural-language edit request intact and provide the
        // latest generated image as the visual reference for the image model.
        await handleImageSend(
          content,
          latestGeneratedImage.url,
          latestGeneratedImage.prompt,
          latestGeneratedImage.aspectRatio,
          shouldEnhanceImagePrompt,
          latestGeneratedImage.style
        );
      } finally {
        sendInFlightRef.current = false;
      }
      return;
    }

    if (!isSystemAction && !presentationIntent && !documentIntent && (
      slashImageMatch || analyzedIntent === 'image' ||
      ((naturalImageIntent || personalImageRequest) && !imageMetaQuestion && !additionalImageMetaQuestion)
    )) {
      const promptToUse = (slashImageMatch?.[1] || imageIntentText)
        .replace(/^(?:please\s+)?(?:can you|could you|i want|i need|make me|create me|generate me|show me)\s+/i, '')
        .replace(/^(?:please\s+)?(?:generate|create|make|draw|paint|render|illustrate|design|produce|show me)\s+(?:an?\s+)?(?:(?:image|picture|photo|illustration|drawing|visual|graphic|artwork)\s+(?:of|about|for)?\s+)?/i, '')
        .trim();
      router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
      try {
        await handleImageSend(promptToUse || content, undefined, undefined, undefined, shouldEnhanceImagePrompt);
      } finally {
        sendInFlightRef.current = false;
      }
      return;
    }

    // Flashcard intent detection — intercepts before text/credit path
    if (
      !isSystemAction &&
      FLASHCARD_REQUEST.test(content) &&
      !FLASHCARD_META_QUESTION.test(content)
    ) {
      const userMsg: ChatMessage = {
        id: createMessageId(),
        role: 'user',
        content,
        mode,
        timestamp: new Date().toISOString(),
        subject: selectedContext.subject,
      };
      const placeholderId = createMessageId();
      const assistantPlaceholder: ChatMessage = {
        id: placeholderId,
        role: 'assistant',
        content: 'Generating interactive visual flashcards…',
        mode,
        timestamp: new Date().toISOString(),
        subject: selectedContext.subject,
      };
      const flashcardMessages = [...messages, userMsg, assistantPlaceholder];
      pendingQuestionScrollRef.current = userMsg.id;
      setMessages(flashcardMessages);
      router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
      saveChatSession({
        id: targetChatId,
        title: content.length > 60 ? `${content.slice(0, 57)}…` : content,
        subject: selectedContext.subject,
        unit: selectedContext.unit,
        mode,
        timestamp: Date.now(),
      });
      saveChatTranscript(targetChatId, flashcardMessages);
      try {
        await handleFlashcardTrigger(content, targetChatId, placeholderId, flashcardMessages);
      } finally {
        sendInFlightRef.current = false;
      }
      return;
    }

    // Quiz intent detection — intercepts before the text/credit path.
    // Bypass system-generated follow-ups and questions about quiz creation itself.
    if (
      !isSystemAction &&
      isQuizRequest(content) &&
      !isQuizMetaQuestion(content)
    ) {
      // Add the user message then trigger quiz generation
      const userMsg: ChatMessage = {
        id: createMessageId(),
        role: 'user',
        content,
        mode,
        timestamp: new Date().toISOString(),
        subject: selectedContext.subject,
      };
      const placeholderId = createMessageId();
      const assistantPlaceholder: ChatMessage = {
        id: placeholderId,
        role: 'assistant',
        content: 'Building a focused quiz from your study material…',
        mode,
        timestamp: new Date().toISOString(),
        subject: selectedContext.subject,
      };
      const quizMessages = [...messages, userMsg, assistantPlaceholder];
      pendingQuestionScrollRef.current = userMsg.id;
      setMessages(quizMessages);
      router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
      saveChatSession({
        id: targetChatId,
        title: content.length > 60 ? `${content.slice(0, 57)}…` : content,
        subject: selectedContext.subject,
        unit: selectedContext.unit,
        mode,
        timestamp: Date.now(),
      });
      saveChatTranscript(targetChatId, quizMessages);
      try {
        await handleQuizTrigger(content, targetChatId, placeholderId, quizMessages);
      } finally {
        sendInFlightRef.current = false;
      }
      return;
    }

    const generationHowToQuestion = /^(?:how(?:\s+(?:do i|can i|would i|should i|to))?|what is|what are|why|when|where|explain|tell me how)\b/i.test(lowerContent);

    // 2. Presentation / PPT Intent: explicit mode or natural language
    if (presentationIntent && !generationHowToQuestion) {
      router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
      try {
        // Use a general-audience default when no audience or depth is specified,
        // then deliver the requested deck in the same turn.
        await handleDocumentSend(content, 'pptx');
      } finally {
        sendInFlightRef.current = false;
      }
      return;
    }

    // 3. Document / DOCX Intent: explicit mode or natural language (tolerates typos like "genarte file of this", "genarte resume")
    const isDocxIntent = documentIntent ||
      /\b(?:create|creat|make|mak|generate|genarte|genrate|generat|generte|build|buld|write|writ|prepare|export|download|downlod|dwnload|draft|give\s+me)\b.{0,60}\b(?:a\s+)?(?:document|docx|word\s+document|word\s+doc|word\s+file|word|doc|report|pdf|resume|cv|curriculum\s+vitae|cover\s+letter|essay|study\s+guide|notes\s+doc|proposal|whitepaper|case\s+study|brief|sop|file|files)\b/i.test(lowerContent) ||
      /\b(?:convert|turn|put|save|export)\s+(?:this|it)\s+(?:in|into|as|to)\s+(?:a\s+)?(?:file|doc|docx|word|document|pdf|resume|cv)\b/i.test(lowerContent) ||
      /\b(?:file|doc|docx|word|document|resume|cv|report)\s+(?:of|for|from)\s+(?:this|it|above)\b/i.test(lowerContent) ||
      /\b(?:document|docx|word\s+document|word\s+doc|word\s+file|doc|report|pdf|resume|cv|cover\s+letter|essay|proposal)\b.{0,50}\b(?:about|on|for|regarding)\b/i.test(lowerContent);

    if (isDocxIntent && !generationHowToQuestion) {
      router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });
      try {
        await handleDocumentSend(content, 'docx');
      } finally {
        sendInFlightRef.current = false;
      }
      return;
    }

    // ── Credit gating ──────────────────────────────────────────────────────
    let guestCreditsSent: number | undefined;
    if (isGuest) {
      const remainingBefore = getGuestCredits();
      if (remainingBefore <= 0) {
        // Instead of opening a modal, reply with a default assistant message
        const noCreditsMsg: ChatMessage = {
          id: createMessageId(),
          role: 'assistant',
          content: 'Oops! No credits left 😔 Sign up and connect your key to continue using e-Mate AI.',
          mode,
          timestamp: new Date().toISOString(),
          subject: selectedContext.subject,
        };
        const userMsg2: ChatMessage = {
          id: createMessageId(),
          role: 'user',
          content,
          mode,
          timestamp: new Date().toISOString(),
          subject: selectedContext.subject,
        };
        pendingQuestionScrollRef.current = userMsg2.id;
        setMessages((prev) => [...prev, userMsg2, noCreditsMsg]);
        sendInFlightRef.current = false;
        return;
      }
      guestCreditsSent = remainingBefore;
      // FIX 5: Credit deduction moved to occur ONLY on successful response generation
    }

    const formatTimestamp = () => {
      try {
        return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch (_) {
        const now = new Date();
        return `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
      }
    };

    const sendAttachments = actualAttachments ?? attachedFiles;
    const attachmentPreviewData: NonNullable<ChatMessage['attachments']> = sendAttachments.length > 0
      ? sendAttachments.map((file): NonNullable<ChatMessage['attachments']>[number] => {
          const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
          const id = `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`;
          return {
            id,
            fileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            kind: isImage ? 'image' : 'doc',
            size: file.size,
            data: URL.createObjectURL(file),
          };
        })
      : [];

    const userMsg: ChatMessage = {
      id: createMessageId(),
      role: 'user',
      content,
      mode,
      timestamp: formatTimestamp(),
      subject: selectedContext.subject,
      isGeneralChat: !isStudyMode,
      attachments: attachmentPreviewData.length > 0 ? attachmentPreviewData : undefined,
    };

    const newMessages = [...messages, userMsg];
    pendingQuestionScrollRef.current = userMsg.id;
    setMessages(newMessages);
    setIsStreaming(true);

    // Auto-redirect URL route to target prompt/chat session instantly
    router.push(`/ai-topper-chat?chatId=${targetChatId}`, { scroll: false });

    // Persist session metadata and transcript
    const existingHistory = typeof window !== 'undefined' ? (JSON.parse(localStorage.getItem('nk-chat-history') || '[]') as any[]) : [];
    const existingItem = existingHistory.find((item) => item.id === targetChatId);
    const sessionTitle = existingItem?.title || (content.length > 60 ? content.slice(0, 57) + '…' : content);

    saveChatSession({
      id: targetChatId,
      title: sessionTitle,
      subject: selectedContext.subject,
      unit: selectedContext.unit,
      mode,
      timestamp: Date.now(),
    });
    saveChatTranscript(targetChatId, newMessages);

    // FIX 5: Track credit deduction so it only occurs once on successful generation
    let creditDeducted = false;
    const deductCreditOnSuccess = () => {
      if (creditDeducted) return;
      creditDeducted = true;
      if (isGuest) {
        const remainingAfter = spendGuestCredit();
        setGuestCreditsState(remainingAfter);
      } else {
        spendAuthCredit();
      }
    };

    const assistantMsgId = createMessageId();

    let accumulatedText = '';
    try {
      const notebookContext = isStudyMode ? buildNotebookContext(selectedContext.subject) : '';
      // actualAttachments lets the PromptInput pass fresh attachments that haven't
      // flushed to React state yet when handleSend is called synchronously.
      const finalPayloadMessages = [...newMessages];
      const base64Attachments =
        sendAttachments.length > 0 ? await convertFilesToBase64(sendAttachments) : [];
      if (base64Attachments.length > 0) {
        const lastMsg = finalPayloadMessages[finalPayloadMessages.length - 1];
        const preview = await Promise.all(
          attachmentPreviewData.map(async (file) => {
            const matched = base64Attachments.find((att) => att.fileName === file.fileName);
            const b64 = matched?.data || '';
            const fullDataUrl = b64
              ? `data:${file.mimeType || 'application/octet-stream'};base64,${b64}`
              : file.data;

            // Compress large image previews to a compact thumbnail so they persist safely in chat history
            let displayData = fullDataUrl;
            if (file.kind === 'image' && fullDataUrl.startsWith('data:image/') && fullDataUrl.length > 250_000) {
              try {
                const compressed = await new Promise<string>((resolve) => {
                  const img = new Image();
                  img.onload = () => {
                    const maxDim = 480;
                    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                    const canvas = document.createElement('canvas');
                    canvas.width = Math.max(1, Math.round(img.width * scale));
                    canvas.height = Math.max(1, Math.round(img.height * scale));
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return resolve(fullDataUrl);
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL('image/jpeg', 0.72));
                  };
                  img.onerror = () => resolve(fullDataUrl);
                  img.src = fullDataUrl;
                });
                displayData = compressed;
              } catch {
                displayData = fullDataUrl;
              }
            }

            return {
              ...file,
              data: displayData,
              text: matched?.text,
            };
          })
        );
        (lastMsg as any).attachments = preview;
        const updatedWithPreviews = newMessages.map((m) =>
          m.id === userMsg.id ? { ...m, attachments: preview } : m
        );
        // Update React state and persist compact image thumbnails immediately
        setMessages((prev) =>
          prev.map((m) =>
            m.id === userMsg.id ? { ...m, attachments: preview } : m
          )
        );
        saveChatTranscript(targetChatId, updatedWithPreviews);
      }

      // If we have attachments, modify the last user message to include them
      if (base64Attachments.length > 0) {
        const lastMsg = finalPayloadMessages[finalPayloadMessages.length - 1];
        // Store original string for UI, but payload will have array format
        (lastMsg as any)._attachments = base64Attachments;
      }

      // Read the BYOK key to send as Authorization header fallback
      const byokKey = typeof window !== 'undefined'
        ? (localStorage.getItem('user_openrouter_key') ||
           document.cookie.split('; ').find((r) => r.startsWith('user_openrouter_key='))
             ?.split('=')[1]?.replace(/^"|"$/g, '') || '')
        : '';

      const fetchHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (byokKey) {
        // Send as Authorization header so server can pick it up even if cookie isn't set
        fetchHeaders['Authorization'] = `Bearer ${byokKey}`;
      }

      const localTranscripts = getAllChatTranscripts();
      const localUserPatterns = buildRecurringUserPatternContext(
        Object.entries(localTranscripts).map(([id, transcript]) => ({ id, messages: transcript })),
        targetChatId
      );
      let skillPermissions: SkillPermissionPreferences = {};
      try {
        const savedPermissions = localStorage.getItem(skillPermissionStorageKey(currentUserId));
        if (savedPermissions) skillPermissions = JSON.parse(savedPermissions);
      } catch {
        skillPermissions = {};
      }

      // Cancel any stale in-flight request before opening a new stream.
      chatAbortControllerRef.current?.abort();
      const abortController = new AbortController();
      chatAbortControllerRef.current = abortController;

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: fetchHeaders,
        signal: abortController.signal,
        body: JSON.stringify({
          messages: finalPayloadMessages,
          chatId: targetChatId,
          userPatterns: localUserPatterns,
          mode,
          subject: isStudyMode ? selectedContext.subject : undefined,
          unit: isStudyMode ? selectedContext.unit : undefined,
          model: isGuest ? 'emate' : selectedModel,
          notebookContext,
          isGeneralChat: !isStudyMode,
          attachments: base64Attachments,
          credits: guestCreditsSent, // sent for the server-side guest guard
          userApiKey: byokKey || undefined,
          skillPermissions,
        }),
      });

      // Clear attachments immediately after sending
      setAttachedFiles([]);
      setPreviewUrls([]);

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const statusFallback =
          res.status === 504
            ? 'The response timed out before finishing. Click Regenerate to try again.'
            : res.status === 502 || res.status === 503
              ? 'The AI service is momentarily busy. Click Regenerate to try again.'
              : res.status === 429
                ? 'Too many requests right now. Please wait a moment and click Regenerate.'
                : `Could not generate a response (${res.status}). Please try again.`;
        const msg = data.error || statusFallback;
        // FIX 3: Do NOT fire toast.error(msg) to avoid duplicate notification surface; render inline in chat only
        throw new Error(msg);
      }

      let initialCitations: import('@/lib/prompts').Citation[] = [];
      const citationsHeader = res.headers.get('X-Citations');
      if (citationsHeader) {
        try {
          initialCitations = JSON.parse(decodeURIComponent(citationsHeader));
        } catch {
          // Ignore header parse error
        }
      }

      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '',
          mode,
          timestamp: formatTimestamp(),
          subject: selectedContext.subject,
          isGeneralChat: !isStudyMode,
          citations: initialCitations.length > 0 ? initialCitations : undefined,
        },
      ]);

      const reader = res.body?.getReader();
      if (!reader) throw new Error('No response body stream available.');

      const decoder = new TextDecoder();
      let activeCitations = initialCitations;
      let sseBuffer = '';
      let streamRafId: number | null = null;
      const scheduleContentFlush = () => {
        if (streamRafId !== null) return;
        streamRafId = window.requestAnimationFrame(() => {
          streamRafId = null;
          const snapshot = accumulatedText;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId ? { ...m, content: snapshot } : m
            )
          );
        });
      };
      const flushContentNow = () => {
        if (streamRafId !== null) {
          window.cancelAnimationFrame(streamRafId);
          streamRafId = null;
        }
        const snapshot = accumulatedText;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId ? { ...m, content: snapshot } : m
          )
        );
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split(/\r?\n\r?\n/);
        sseBuffer = lines.pop() ?? '';

        for (let line of lines) {
          line = line.trim();
          if (!line || line.startsWith(':')) continue;
          if (line.startsWith('data:')) {
            const dataStr = line.replace(/^data:\s*/, '');
            if (dataStr === '[DONE]') continue;
            const parsed = parseChatStreamEvent(dataStr);
            if (parsed) {
              if (parsed.type === 'skill') {
                setAgentSkillStatus(`Using ${parsed.name}`);
              } else if (parsed.type === 'skill_notice') {
                setAgentSkillStatus(parsed.message);
              } else if (parsed.type === 'skill_tool') {
                setAgentSkillStatus(`${parsed.success ? 'Used' : 'Could not use'} ${parsed.tool}`);
              } else if (parsed.type === 'model') {
                // Do not disrupt guest users or users who explicitly chose the 'emate' flagship mesh
                if (!isGuest && selectedModel !== 'emate') {
                  const workingModel = MODELS.find((item) => item.id === parsed.model);
                  if (workingModel) setSelectedModel(workingModel.id);
                }
              } else if (parsed.type === 'citations') {
                activeCitations = parsed.citations as import('@/lib/prompts').Citation[];
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId ? { ...m, citations: activeCitations } : m
                  )
                );
              } else if (parsed.type === 'error') {
                flushContentNow();
                throw new Error(parsed.message);
              } else if (parsed.type === 'content') {
                // Response generation was successful, now deduct credit
                deductCreditOnSuccess();
                accumulatedText += parsed.text;
                scheduleContentFlush();
              }
            }
          }
        }
      }

      // Flush any remaining buffer content
      if (sseBuffer.trim() && sseBuffer.trim() !== 'data: [DONE]' && sseBuffer.startsWith('data: ')) {
        const dataStr = sseBuffer.replace(/^data:\s*/, '');
        const event = parseChatStreamEvent(dataStr);
        if (event?.type === 'content') {
          deductCreditOnSuccess();
          accumulatedText += event.text;
        } else if (event?.type === 'error') {
          flushContentNow();
          throw new Error(event.message);
        }
      }

      flushContentNow();

      if (!accumulatedText.trim()) {
        throw new Error('The model returned an empty response. Please try again.');
      }

      // Persist the completed transcript
      saveChatTranscript(sessionIdRef.current, [
        ...messages,
        userMsg,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: accumulatedText,
          mode,
          timestamp: formatTimestamp(),
          subject: selectedContext.subject,
          isGeneralChat: !isStudyMode,
          citations: activeCitations.length > 0 ? activeCitations : undefined,
        },
      ]);

      if (selectedContext.subject && accumulatedText) {
        appendToNotebook(
          selectedContext.subject,
          `Q: ${content.slice(0, 200)}${content.length > 200 ? '...' : ''}\nA: ${accumulatedText.slice(0, 300)}${accumulatedText.length > 300 ? '...' : ''}`,
          'ai'
        );
      }

      // Extract code blocks from finished response and attach as structured OutputBlock[]
      // so CodeManifestCard can render multi-file download tabs automatically.
      const { codeBlocks: extractedBlocks } = extractCodeBlocks(accumulatedText);
      if (extractedBlocks.length >= 1) {
        const hasFilenames = extractedBlocks.some((b) => b.filename);
        const hasMultipleBlocks = extractedBlocks.length > 1;
        // Only attach structured block when there are named files or multiple code blocks
        if (hasFilenames || hasMultipleBlocks) {
          const outputBlock: import('@/lib/multimodal/types').CodeOutputBlock = {
            id: `${assistantMsgId}-code`,
            type: 'code',
            language: extractedBlocks[0].language,
            code: extractedBlocks[0].code,
            files: extractedBlocks.map((b) => ({
              filename: b.filename || `snippet.${b.language === 'typescript' ? 'ts' : b.language === 'python' ? 'py' : b.language === 'javascript' ? 'js' : 'txt'}`,
              language: b.language,
              content: b.code,
            })),
            timestamp: new Date().toISOString(),
          };
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, blocks: [outputBlock] }
                : m
            )
          );
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return;
      }
      const rawMsg = err.message || 'Failed to connect to server.';

      // Restore the user's prompt if the request failed before any content arrived.
      if (!accumulatedText.trim() && !isSystemAction) {
        setInputValue(content);
      }

      // If the chat history ALREADY contains an OpenRouter API key error,
      // render a concise, non-disruptive 1-line note instead of repeating full error block.
      const isOpenRouterError = rawMsg.toLowerCase().includes('openrouter');
      const alreadyHasOpenRouterError = messages.some(
        (m) => m.role === 'assistant' && m.content.toLowerCase().includes('openrouter')
      );

      const displayContent =
        isOpenRouterError && alreadyHasOpenRouterError
          ? '⚠️ OpenRouter account connection required to continue.'
          : rawMsg;
      const assistantContent = accumulatedText.trim()
        ? `${accumulatedText}\n\n⚠️ *[Response interrupted: ${displayContent}]*`
        : displayContent;

      setMessages((prev) => {
        const existing = prev.find((m) => m.id === assistantMsgId);
        if (existing) {
          if (existing.content.trim().length > 0) {
            // Partial text already rendered: preserve it and append error notice
            return prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: assistantContent,
                  }
                : m
            );
          } else {
            // No content yet: display the error message in the bubble
            return prev.map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    content: assistantContent,
                  }
                : m
            );
          }
        }
        return [
          ...prev,
          {
            id: assistantMsgId,
            role: 'assistant',
            content: assistantContent,
            mode,
            timestamp: formatTimestamp(),
            subject: selectedContext.subject,
            isGeneralChat: !isStudyMode,
          },
        ];
      });
      saveChatTranscript(targetChatId, [
        ...newMessages,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: assistantContent,
          mode,
          timestamp: formatTimestamp(),
          subject: selectedContext.subject,
          isGeneralChat: !isStudyMode,
        },
      ]);
    } finally {
      chatAbortControllerRef.current = null;
      sendInFlightRef.current = false;
      setIsStreaming(false);
    }
  };

  const hasMessages = messages.length > 0;
  const greetingLabel = getTimeGreeting();
  const greetingText = greetingLabel;

  if (maintenanceMode) {
    return (
      <main className="flex h-full min-h-0 flex-1 items-center justify-center bg-zinc-50 px-6 text-center text-zinc-900 dark:bg-zinc-950 dark:text-white">
        <div className="max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">
            <Clock size={20} aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">We’ll be right back</h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            e-Mate is undergoing scheduled maintenance. Please check back shortly.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div
      onDragEnter={handleWindowDragEnter}
      onDragLeave={handleWindowDragLeave}
      onDragOver={handleWindowDragOver}
      onDrop={handleWindowDrop}
      className="flex-1 flex flex-col min-w-0 h-full min-h-0 max-h-full overflow-hidden relative transition-colors duration-500"
      style={{
        background: theme === 'dark' ? '#080809' : '#f9f9fb',
        color: theme === 'dark' ? '#ffffff' : '#000000',
        fontFamily: "'Inter', sans-serif",
      }}
    >
      {/* Full-window drop zone overlay when a file is dragged over the chat */}
      {isWindowDragging && !isGuest && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center border-2 border-dashed border-blue-500 bg-blue-50/70 dark:bg-blue-950/50 backdrop-blur-sm pointer-events-none transition-all duration-200 animate-in fade-in">
          <UploadCloud className="w-12 h-12 text-blue-600 dark:text-blue-400 animate-bounce mb-3" />
          <p className="text-base font-semibold text-blue-900 dark:text-blue-100">
            Drop your files here
          </p>
          <p className="text-xs text-blue-600 dark:text-blue-300 mt-1">
            Images, PDFs, and notes supported
          </p>
        </div>
      )}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600&display=swap"
      />
      <style>{`
                button { cursor: pointer; }
                button:disabled { cursor: not-allowed; }
                @media (prefers-reduced-motion: reduce){ *,*::before,*::after { animation:none !important; transition:none !important } }
            `}</style>
      {showFeatureModal && (
        <div className="absolute inset-0 z-50 flex items-center justify-center px-4 py-6">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setShowFeatureModal(false)}
          />
          <div
            className="relative w-full max-w-md rounded-3xl border p-6 shadow-2xl"
            style={{
              background: theme === 'dark' ? 'rgba(17,17,17,0.95)' : 'rgba(255,255,255,0.97)',
              borderColor: theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
            }}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.24em] text-zinc-500">
                  Extra features
                </p>
                <h3
                  className="mt-2 text-lg font-semibold"
                  style={{ color: theme === 'dark' ? '#ffffff' : '#000000' }}
                >
                  Unlock smarter study tools
                </h3>
                <p className="mt-2 text-sm text-zinc-400">
                  Open quick study helpers without leaving your chat flow.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFeatureModal(false)}
                className="rounded-full p-2 transition-colors hover:bg-black/5 hover:text-zinc-900 dark:hover:bg-white/10 dark:hover:text-white"
                aria-label="Close features"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 grid gap-3">
              {[
                {
                  title: 'Flashcards',
                  desc: 'Turn any topic into bite-sized revision cards.',
                },
                {
                  title: 'Practice Quiz',
                  desc: 'Generate exam-style questions and instant answers.',
                },
                {
                  title: 'Study Planner',
                  desc: 'Build a focused plan for your next study sprint.',
                },
              ].map((item) => (
                <button
                  key={item.title}
                  type="button"
                  className="rounded-2xl border p-4 text-left transition-colors hover:border-zinc-300 dark:hover:border-zinc-700"
                  style={{
                    background: theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
                    borderColor: theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
                  }}
                >
                  <p
                    className="text-sm font-semibold"
                    style={{ color: theme === 'dark' ? '#ffffff' : '#000000' }}
                  >
                    {item.title}
                  </p>
                  <p className="mt-1 text-sm text-zinc-400">{item.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Floating Top Overlay Components (no static section dividing the screen) ── */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 z-30 flex h-9 items-center justify-between gap-2 md:left-6 md:right-6 md:top-4">
        {/* Left spacer */}
        <div className="flex items-center" />

        {/* Floating Center: Study / General Switcher Pill */}
        <div className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center rounded-full border border-zinc-200/80 bg-white/80 p-1 shadow-md backdrop-blur-md transition-all dark:border-zinc-800 dark:bg-zinc-900/80">
          {isStudyModeEnabled && (
            <button
              onClick={() => {
                if (!isStudyMode) {
                  setIsStudyMode(true);
                  window.dispatchEvent(new Event('nk-new-chat'));
                }
              }}
              aria-pressed={isStudyMode}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] transition-all sm:px-3.5 sm:text-xs ${
                isStudyMode
                  ? 'bg-white font-semibold text-gray-900 shadow-xs ring-1 ring-black/5 dark:bg-zinc-700 dark:text-zinc-100 dark:ring-white/10'
                  : 'text-gray-500 hover:text-gray-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <GraduationCap
                size={12}
                className={isStudyMode ? 'text-gray-900 dark:text-zinc-100' : 'text-zinc-400 dark:text-zinc-500'}
              />
              <span>Study</span>
            </button>
          )}
          <button
            onClick={() => {
              if (isStudyMode) {
                setIsStudyMode(false);
                window.dispatchEvent(new Event('nk-new-chat'));
              }
            }}
            aria-pressed={!isStudyMode}
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] transition-all sm:px-3.5 sm:text-xs ${
              !isStudyMode
                ? 'bg-white font-semibold text-gray-900 shadow-xs ring-1 ring-black/5 dark:bg-zinc-700 dark:text-zinc-100 dark:ring-white/10'
                : 'text-gray-500 hover:text-gray-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <MessageSquare
              size={12}
              className={!isStudyMode ? 'text-gray-900 dark:text-zinc-100' : 'text-zinc-400 dark:text-zinc-500'}
            />
            <span>General</span>
          </button>
        </div>

        {/* Floating Right: Sources Pill + Invite Button */}
        <div className="pointer-events-auto ml-auto flex items-center gap-1.5 sm:gap-2">
          {selectedContext.subject && (
            <button
              type="button"
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent('nk-open-sources-modal', { detail: { subject: selectedContext.subject } })
                );
              }}
              className="flex h-8 items-center gap-1 text-[9px] font-semibold text-zinc-800 shadow-xs transition-all hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800 sm:h-9 sm:gap-1.5 sm:text-xs"
              title="View sources referenced by AI in this notebook"
            >
              <Paperclip size={12} className="text-zinc-500 dark:text-zinc-400" />
              <span>Sources</span>
              <span className="rounded-full bg-zinc-200/80 px-1.5 py-0.2 text-[8px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                {notebookSources.length}
              </span>
            </button>
          )}

          {/* Claude-style Artifacts / Files Drawer Toggle — only shown when documents/files are generated in chat */}
          {hasGeneratedDocs && (
            <button
              type="button"
              onClick={() => setIsArtifactsOpen((v) => !v)}
              className={`flex h-8 items-center gap-1.5 px-3 rounded-full text-xs font-semibold shadow-xs transition-all cursor-pointer border ${
                isArtifactsOpen
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-white/80 dark:bg-zinc-900/80 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
              title="View artifacts & generated documents"
            >
              <Layers size={13} className={isArtifactsOpen ? 'text-amber-400' : 'text-zinc-400'} />
              <span>Files</span>
              {conversationArtifacts.length > 0 && (
                <span className="flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-amber-500 text-[10px] font-bold text-black">
                  {conversationArtifacts.length}
                </span>
              )}
            </button>
          )}

          {/* Upgrade to Pro Button */}
          <UpgradeProButton />

          {/* Invite Button with 48h reward card (if referral program enabled and within 48h) */}
          {isReferralProgramEnabled && !isPast48Hours ? (
            /* Invite Button with 48h reward card */
            <div
              className="relative flex items-center"
              onMouseEnter={handleInviteMouseEnter}
              onMouseLeave={handleInviteMouseLeave}
            >
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    navigator.clipboard.writeText(referralLink);
                  }
                  toast.success('Referral link copied to clipboard!');
                }}
                className="flex h-8 items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white/90 px-2.5 text-[10px] font-semibold text-zinc-900 shadow-xs transition-all hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/90 dark:text-zinc-100 dark:hover:bg-zinc-800 sm:h-9 sm:gap-2 sm:px-4 sm:text-xs"
              >
                <Gift size={13} className="text-zinc-800 dark:text-zinc-200" />
                <span>Invite</span>
              </button>

              {/* Invite Hover Card Popup */}
              {showInviteHover && (
                <div
                  onMouseEnter={handleInviteMouseEnter}
                  onMouseLeave={handleInviteMouseLeave}
                  className="absolute right-0 top-11 z-50 w-80 rounded-[32px] border border-zinc-200/80 bg-white p-6 text-zinc-900 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-white sm:w-96"
                >
                  <div className="mb-3 flex w-full justify-center">
                    <img
                      src="/images/3d_blue_gift_box.jpg"
                      alt="3D Blue Referral Gift Box for Study Tokens"
                      className="h-32 w-32 object-contain"
                    />
                  </div>
                  <h4 className="mb-2 text-left text-lg font-bold text-zinc-900 dark:text-white">
                    Invite friends
                  </h4>
                  <p className="mb-4 text-left text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                    Stand a chance to win 1 billion e-Mate tokens when your friend redeems your invite code in Settings within 48 hours of joining. 30 uses left.
                  </p>
                  <div className="mb-3 w-full rounded-2xl bg-zinc-100 px-4 py-3 text-center text-sm font-bold tracking-widest text-zinc-900 select-all dark:bg-zinc-800 dark:text-white">
                    {referralCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof navigator !== 'undefined' && navigator.clipboard) {
                        navigator.clipboard.writeText(referralLink);
                      }
                      toast.success('Referral link copied to clipboard!');
                    }}
                    className="flex w-full items-center justify-center rounded-full bg-[#0060df] px-3.5 py-3.5 text-sm font-semibold text-white shadow-xs transition-all hover:bg-[#0052cc] active:scale-95"
                  >
                    Copy invite link
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Glassmorphic Connect Modal / Paywall Modal */}
      {showConnectModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{
            background: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
          }}
          onClick={() => setShowConnectModal(false)}
        >
          <div
            className="relative w-full max-w-sm mx-4 rounded-2xl p-6 flex flex-col items-center text-center gap-4"
            style={{
              background: theme === 'dark' ? 'rgba(24, 24, 27, 0.92)' : 'rgba(255, 255, 255, 0.95)',
              border:
                theme === 'dark'
                  ? '1px solid rgba(255,255,255,0.08)'
                  : '1px solid rgba(0,0,0,0.08)',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowConnectModal(false)}
              className="absolute top-3 right-3 p-1 rounded-lg transition-colors"
              style={{ color: theme === 'dark' ? '#71717a' : '#a1a1aa' }}
            >
              <X size={16} />
            </button>

            <div
              className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{
                background: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
              }}
            >
              {isGuestOutOfCredits ? (
                <Lock size={22} style={{ color: theme === 'dark' ? '#a1a1aa' : '#52525b' }} />
              ) : (
                <Plus size={22} style={{ color: theme === 'dark' ? '#a1a1aa' : '#52525b' }} />
              )}
            </div>

            <div>
              <h3
                className="text-base font-semibold mb-1"
                style={{ color: theme === 'dark' ? '#fafafa' : '#09090b' }}
              >
                {isGuestOutOfCredits
                  ? "You've reached your 20 free searches"
                  : 'Connect Your API Key'}
              </h3>
              <p
                className="text-xs leading-relaxed"
                style={{ color: theme === 'dark' ? '#71717a' : '#a1a1aa' }}
              >
                {isGuestOutOfCredits
                  ? 'Connect your OpenRouter account to unlock unlimited access. It takes one click and is completely free.'
                  : 'Link your OpenRouter account to unlock AI processing. It takes one click and is completely free.'}
              </p>
            </div>

            {isGuestOutOfCredits ? (
              <>
                <button
                  onClick={() => router.push('/sign-up-login-screen')}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#0060df] hover:bg-[#0052cc] text-white text-xs sm:text-sm font-medium transition-all cursor-pointer shadow-xs active:scale-95"
                >
                  <Sparkles size={14} />
                  Sign up / Log in — keep chatting
                </button>
                <button
                  onClick={handleOpenRouterConnect}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs sm:text-sm font-medium transition-all cursor-pointer active:scale-95"
                >
                  <Plus size={14} />
                  Connect OpenRouter instead
                </button>
              </>
            ) : (
              <button
                onClick={handleOpenRouterConnect}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#0060df] hover:bg-[#0052cc] text-white text-xs sm:text-sm font-medium transition-all cursor-pointer shadow-xs active:scale-95"
              >
                <Plus size={14} />
                Connect OpenRouter (1-Click)
              </button>
            )}

            <button
              onClick={() => setShowConnectModal(false)}
              className="text-[11px] font-medium transition-colors"
              style={{ color: theme === 'dark' ? '#52525b' : '#a1a1aa' }}
            >
              Maybe later
            </button>
          </div>
        </div>
      )}

      {/* Linking OpenRouter — Glassmorphic Connecting Modal */}
      {isConnectingOpenRouter && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center"
          style={{
            background: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
          }}
        >
          <style
            dangerouslySetInnerHTML={{
              __html: `
                        @keyframes or-pulse-ring {
                            0% { transform: scale(0.85); opacity: 0.6; }
                            50% { transform: scale(1.15); opacity: 0.2; }
                            100% { transform: scale(0.85); opacity: 0.6; }
                        }
                        @keyframes or-icon-float {
                            0%, 100% { transform: translateY(0); }
                            50% { transform: translateY(-4px); }
                        }
                        @keyframes or-dots {
                            0%, 80%, 100% { opacity: 0.2; }
                            40% { opacity: 1; }
                        }
                    `,
            }}
          />
          <div
            className="relative w-full max-w-sm mx-4 rounded-3xl p-8 flex flex-col items-center text-center gap-5"
            style={{
              background: theme === 'dark' ? 'rgba(14, 14, 16, 0.92)' : 'rgba(255, 255, 255, 0.95)',
              border:
                theme === 'dark'
                  ? '1px solid rgba(255,255,255,0.08)'
                  : '1px solid rgba(0,0,0,0.06)',
              boxShadow: '0 32px 64px -12px rgba(0,0,0,0.6)',
            }}
          >
            {/* Animated pulsing icon area */}
            <div className="relative w-20 h-20 flex items-center justify-center">
              {/* Pulse rings */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  border:
                    theme === 'dark'
                      ? '2px solid rgba(255, 255, 255, 0.18)'
                      : '2px solid rgba(0, 0, 0, 0.14)',
                  animation: 'or-pulse-ring 2s ease-in-out infinite',
                }}
              />
              <div
                className="absolute rounded-full"
                style={{
                  inset: '-8px',
                  border:
                    theme === 'dark'
                      ? '1px solid rgba(255, 255, 255, 0.10)'
                      : '1px solid rgba(0, 0, 0, 0.08)',
                  animation: 'or-pulse-ring 2s ease-in-out 0.5s infinite',
                }}
              />
              {/* Icon container */}
              <div
                className="relative z-10 w-14 h-14 rounded-2xl flex items-center justify-center"
                style={{
                  background:
                    theme === 'dark'
                      ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.02))'
                      : 'linear-gradient(135deg, rgba(0, 0, 0, 0.04), rgba(0, 0, 0, 0.02))',
                  border:
                    theme === 'dark'
                      ? '1px solid rgba(255, 255, 255, 0.12)'
                      : '1px solid rgba(0, 0, 0, 0.10)',
                  animation: 'or-icon-float 3s ease-in-out infinite',
                }}
              >
                <Sparkles size={24} style={{ color: theme === 'dark' ? '#e4e4e7' : '#52525b' }} />
              </div>
            </div>

            {/* Text */}
            <div>
              <h3
                className="text-lg font-bold tracking-tight mb-1.5"
                style={{ color: theme === 'dark' ? '#fafafa' : '#09090b' }}
              >
                Linking OpenRouter Account
              </h3>
              <p
                className="text-sm leading-relaxed"
                style={{ color: theme === 'dark' ? '#71717a' : '#a1a1aa' }}
              >
                Please complete authorization in the popup window
                <span style={{ animation: 'or-dots 1.4s infinite 0s', display: 'inline-block' }}>
                  .
                </span>
                <span style={{ animation: 'or-dots 1.4s infinite 0.2s', display: 'inline-block' }}>
                  .
                </span>
                <span style={{ animation: 'or-dots 1.4s infinite 0.4s', display: 'inline-block' }}>
                  .
                </span>
              </p>
            </div>

            {/* Cancel button */}
            <button
              onClick={() => {
                if (popupRef.current && !popupRef.current.closed) {
                  popupRef.current.close();
                }
                popupRef.current = null;
                setIsConnectingOpenRouter(false);
              }}
              className="px-5 py-2 rounded-xl text-xs font-semibold transition-all hover:opacity-80 active:scale-[0.97]"
              style={{
                background: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                border:
                  theme === 'dark'
                    ? '1px solid rgba(255,255,255,0.1)'
                    : '1px solid rgba(0,0,0,0.08)',
                color: theme === 'dark' ? '#a1a1aa' : '#52525b',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Connection Toast — bottom-right removable */}
      {showToast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-2.5 bg-card/95 backdrop-blur-md text-text-primary rounded-xl shadow-xl border border-border animate-in fade-in slide-in-from-bottom-3 text-xs font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>Connected to OpenRouter</span>
          <button onClick={() => setShowToast(false)} className="ml-2 text-text-muted hover:text-text-primary">
            ✕
          </button>
        </div>
      )}

      {/* Messages area with scrollable viewport */}
      <div ref={chatScrollContainerRef} className="flex-1 overflow-y-auto min-h-0 flex flex-col">
        {!hasMessages ? (
          <div className="flex-1 flex flex-col items-start justify-start px-6 py-8 max-w-4xl mx-auto w-full h-full pt-16 sm:pt-20">
            {/* Hidden File Input */}
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setInputValue((prev) => `${prev} Attached: ${e.target.files![0].name} `);
                  setTimeout(() => centerInputRef.current?.focus(), 50);
                }
              }}
            />

            {/* Empty space for the top of the chat area without the visible greeting bubble */}
            <div className="w-full max-w-2xl mx-auto flex justify-center pt-8 sm:pt-12" aria-hidden="true" />

            {/* Notebook Hero Header when a notebook is active */}
            {selectedContext.subject ? (
              <div className="flex flex-col items-start w-full max-w-2xl mx-auto mb-6 px-2 mt-2">
                <div className="text-3xl mb-2 flex items-center justify-center">
                  📔
                </div>
                <div className="flex items-center justify-between w-full">
                  <div>
                    <h1 className="text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100 capitalize">
                      {selectedContext.subject}
                    </h1>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      {greetingLabel}! What would you like to study in this notebook today?
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const evt = new CustomEvent('nk-open-sources-modal', { detail: { subject: selectedContext.subject } });
                      window.dispatchEvent(evt);
                    }}
                    className="px-4 py-2 rounded-full border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-100/90 dark:bg-zinc-800/90 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-all cursor-pointer shadow-2xs active:scale-95 flex items-center gap-1.5"
                  >
                    <span>Add sources</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Basic Chat Screen Heading */
              <div className="text-center mb-6 max-w-xl mx-auto pt-8 sm:pt-10 w-full">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100 text-center">
                  {welcomeHeadline}
                </h1>
              </div>
            )}

            {/* Elevated Command Input — PromptInput composer */}
            {agentSkillStatus && <div role="status" className="mx-auto mb-1 w-full max-w-2xl truncate px-2 text-xs text-muted-foreground">{agentSkillStatus}</div>}
            <PromptInput
              value={inputValue}
              onChange={setInputValue}
              onSubmit={(text, meta) => {
                // Map the display name back to a real model id for the API
                const model = MODELS.find((m) => m.name === meta.model);
                if (model) setSelectedModel(model.id);
                if (meta.attachments.length) {
                  setAttachedFiles(meta.attachments);
                  setPreviewUrls(meta.attachments.map((f) => URL.createObjectURL(f)));
                }
                handleSend(text, meta.attachments, undefined, meta.enhanceImagePrompts);
              }}
              enhanceImagePrompts={enhanceImagePrompts}
              models={visibleModelNames}
              modelSelectorEnabled={isGuest || isModelSelectorEnabled}
              selectedModel={activeModelName}
              onModelChange={(name) => {
                const model = MODELS.find((item) => item.name === name);
                if (model) setSelectedModel(model.id);
              }}
              efforts={['Quick', 'Balanced', 'Deep']}
              allowAttachments={!isGuest}
              placeholder={
                !isStudyMode
                  ? "Ask anything, brainstorm ideas, debug code, or type / for commands..."
                  : "Ask a study question, paste notes, or type / for commands..."
              }
              className="mx-auto w-full max-w-2xl mb-3.5"
            />

            {/* Framer AI / v0 Inspired Pre-Suggestion Card with Category Tabs & Hover Arrows */}
            <div className="w-full max-w-2xl mx-auto rounded-3xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40 backdrop-blur-md p-3 sm:p-3.5 shadow-2xs transition-all">
              {/* Category Pills Header */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-2 scroll-smooth">
                {availableCategories.map((cat) => {
                  const isActive = activeSuggestionCategory === cat.id;
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveSuggestionCategory(cat.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer select-none shrink-0 ${
                        isActive
                          ? 'bg-zinc-200/90 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-semibold shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 font-medium'
                      }`}
                    >
                      <Icon
                        size={13}
                        className={isActive ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-400'}
                      />
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Suggestions List */}
              <div className="space-y-1">
                {currentCategory.items.map((item, idx) => {
                  const ItemIcon = item.icon;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setInputValue(item.prompt);
                        setTimeout(() => {
                          const ta = document.querySelector('textarea');
                          if (ta) ta.focus();
                        }, 50);
                      }}
                      className="w-full text-left flex items-center justify-between p-2.5 sm:p-3 rounded-2xl hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 transition-all group cursor-pointer active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-2">
                        <ItemIcon
                          size={15}
                          className="text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200 shrink-0 transition-colors"
                        />
                        <span className="text-xs sm:text-[13px] text-zinc-700 dark:text-zinc-300 group-hover:text-zinc-900 dark:group-hover:text-white transition-colors truncate">
                          {item.text}
                        </span>
                      </div>
                      <ArrowRight
                        size={14}
                        className="text-zinc-400 group-hover:text-zinc-800 dark:group-hover:text-zinc-100 opacity-0 group-hover:opacity-100 transition-all transform group-hover:translate-x-0.5 shrink-0"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Below Suggestions: Notebook Chat History if active subject and chats exist */}
            {selectedContext.subject && notebookSessions.length > 0 && (
              <div className="w-full max-w-2xl mt-4 px-1 text-left">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 flex items-center gap-1.5">
                    <MessageSquare size={13} strokeWidth={2} />
                    <span>Chat history</span>
                  </h3>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {notebookSessions.map((session) => (
                    <button
                      key={session.id}
                      type="button"
                      onClick={() => {
                        const transcript = getChatTranscript(session.id);
                        window.dispatchEvent(
                          new CustomEvent('nk-chat-load', {
                            detail: {
                              id: session.id,
                              subject: session.subject,
                              unit: session.unit,
                              mode: session.mode,
                              messages: transcript,
                            },
                          })
                        );
                      }}
                      className="w-full text-left p-3 rounded-2xl bg-zinc-100/60 dark:bg-zinc-900/50 hover:bg-zinc-200/70 dark:hover:bg-zinc-800/70 border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800 transition-all flex items-center justify-between group cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-3">
                        <MessageSquare size={14} className="text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300 shrink-0 transition-colors" />
                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100 truncate">
                          {session.title || 'Untitled notebook chat'}
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500 shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                        {formatChatTime(session.timestamp)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-3xl mx-auto w-full px-4 pt-14 sm:pt-16 pb-36 space-y-6">
            {messages.map((msg, idx) => (
              <div key={msg.id} data-chat-message-id={msg.id}>
                <ChatMessageBubble
                  message={msg}
                  theme={theme}
                  onRegenerateImage={handleRegenerateImage}
                  onReinforce={(topics, submission) => handleReinforce(topics, submission, msg.quiz)}
                  onQuizSubmit={(submission) => msg.quiz && handleQuizSubmission(submission, msg.quiz, msg.id)}
                  onPresentationChoice={handlePresentationChoice}
                  onOpenArtifact={openArtifact}
                  isStreaming={isStreaming && idx === messages.length - 1 && msg.role === 'assistant'}
                />
              </div>
            ))}
            {isStreaming && messages[messages.length - 1]?.role === 'user' && <StreamingIndicator />}
          </div>
        )}
      </div>

      {/* Floating Slim Pill Input Bar — permanently stuck to bottom when conversation is active */}
      {hasMessages && (
        <div className="absolute bottom-0 left-0 right-0 z-30 pb-5 pt-8 px-4 flex flex-col items-center justify-center pointer-events-none bg-gradient-to-t from-[#f9f9fb] dark:from-[#080809] via-[#f9f9fb]/90 dark:via-[#080809]/90 to-transparent">
          <div className="w-full max-w-2xl pointer-events-auto">
            {agentSkillStatus && <div role="status" className="mb-1 w-full truncate px-2 text-xs text-muted-foreground">{agentSkillStatus}</div>}
            <PromptInput
              isSlim={true}
              onSubmit={(text, meta) => {
                const model = MODELS.find((m) => m.name === meta.model);
                if (model) setSelectedModel(model.id);
                if (meta.attachments.length) {
                  setAttachedFiles(meta.attachments);
                  setPreviewUrls(meta.attachments.map((f) => URL.createObjectURL(f)));
                }
                handleSend(text, meta.attachments, undefined, meta.enhanceImagePrompts);
              }}
              enhanceImagePrompts={enhanceImagePrompts}
              models={visibleModelNames}
              modelSelectorEnabled={isGuest || isModelSelectorEnabled}
              selectedModel={activeModelName}
              onModelChange={(name) => {
                const model = MODELS.find((item) => item.name === name);
                if (model) setSelectedModel(model.id);
              }}
              efforts={['Quick', 'Balanced', 'Deep']}
              allowAttachments={!isGuest}
              placeholder={
                !isStudyMode
                  ? 'Ask e-Mate a question, debug code, or request help...'
                  : mode === 'sprint'
                    ? 'Ask for a rapid summary, formula, or exam cram tip...'
                    : 'Ask for a step-by-step explanation, proof, or derivation...'
              }
            />
          </div>
        </div>
      )}

      {/* Claude-style Artifacts Sidebar Drawer */}
      <ArtifactsSidebar
        isOpen={isArtifactsOpen}
        onClose={() => setIsArtifactsOpen(false)}
        artifacts={conversationArtifacts}
        selectedArtifactId={selectedArtifactId}
        onSelectArtifact={setSelectedArtifactId}
        theme={theme}
      />

    </div>
  );
}
