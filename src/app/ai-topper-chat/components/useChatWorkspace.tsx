'use client';
import { readOpenRouterKey } from '@/lib/openRouterMessage';

import {
  STUDY_CATEGORIES,
  GENERAL_CATEGORIES,
  GENERAL_QUESTIONS,
  STUDY_QUESTIONS,
} from './chatSuggestions';

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Brain, Sparkles, Compass, File } from 'lucide-react';
import type { ChatMessage, SelectedContext, StudyMode } from './AITopperChatScreen';
import { applyTheme } from '@/lib/theme';
import { getSubjects, getNotebook, type Subject } from '@/lib/notebook';
import { type SourceItem } from '@/components/AddSourcesModal';
import { getChatHistory, type ChatHistoryItem } from '@/lib/chatHistory';
import { GUEST_LIMIT, getGuestCredits } from '@/lib/credits';
import { toast } from 'sonner';
import { ALL_FREE_MODELS } from '@/lib/modelConfig';

import type { MCQQuiz } from '@/lib/agents/types';

export interface ChatMainAreaProps {
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  mode: StudyMode;
  setMode: (m: StudyMode) => void;
  sessionId: string;
  selectedContext: SelectedContext;
  selectedModel: string;
  setSelectedModel: (m: string) => void;
}

export const createMessageId = () =>
  `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const getTimeGreeting = (date = new Date()) => {
  const hour = date.getHours();

  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
};

export function useChatWorkspace({
  messages,
  setMessages,
  mode,
  sessionId,
  selectedContext,
  selectedModel,
  setSelectedModel,
}: ChatMainAreaProps) {
  const router = useRouter();
  const [inputValue, setInputValue] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [, setHeavyLoading] = useState<{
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
  const [, setSubjects] = useState<Subject[]>([]);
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
      availableCategories.find((c) => c.id === activeSuggestionCategory) || availableCategories[0]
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

  // Keep notebook chat history in sync for the active subject
  useEffect(() => {
    const syncNotebookSessions = () => {
      if (!selectedContext.subject) {
        setNotebookSessions([]);
        return;
      }
      const allHistory = getChatHistory();
      const filtered = allHistory.filter(
        (item) =>
          item.subject && item.subject.toLowerCase() === selectedContext.subject.toLowerCase()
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
          const displayTitle =
            e.title ||
            (e.content && !e.content.startsWith('http')
              ? e.content.slice(0, 35)
              : 'Untitled Source');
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
        const {
          data: { user },
        } = await supabase.auth.getUser();
        setCurrentUserId(user?.id ?? null);
        setIsSupabaseSignedUp(!!user);

        // Check if user account was created more than 48 hours ago
        if (user?.created_at) {
          const accountCreatedMs = new Date(user.created_at).getTime();
          if (!isNaN(accountCreatedMs) && Date.now() - accountCreatedMs >= 48 * 60 * 60 * 1000) {
            setIsPast48Hours(true);
          }
        }

        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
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
      } catch {
        setCurrentUserId(null);
        setIsSupabaseSignedUp(false);
      }
    };
    checkSupabase();
    return () => {
      authSub?.unsubscribe();
    };
  }, []);

  const referralCode = useMemo(() => {
    if (!currentUserId) return 'EMATE';

    const cleanId = currentUserId.replace(/[^a-zA-Z0-9]/g, '');
    const seed = cleanId.length
      ? cleanId.split('').reduce((total, char) => total + char.charCodeAt(0), 0)
      : 1;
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

  // Identity: signed-up users (Supabase) OR connected OpenRouter users get full unlocked access!
  const isAuthenticated = isSupabaseSignedUp || isOpenRouterConnected;
  const isGuest = !isAuthenticated;

  // True once a guest has burned through the trial allowance. Drives the soft
  // conversion gate (sign-up CTA) while preserving their chat context.
  const isGuestOutOfCredits = isGuest && guestCredits <= 0;

  // Build study action tiles dynamically from the active notebook context
  useMemo(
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
    const localKey =
      typeof window !== 'undefined' ? localStorage.getItem('user_openrouter_key') : null;

    // 2. Check document cookies
    const cookieKey =
      typeof document !== 'undefined'
        ? document.cookie
            .split('; ')
            .find((row) => row.startsWith('user_openrouter_key='))
            ?.split('=')[1]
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
        const cookieKey = document.cookie
          .split('; ')
          .find((row) => row.startsWith('user_openrouter_key='))
          ?.split('=')[1];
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
      const key = readOpenRouterKey(event, window.location.origin);
      if (!key) return;
      // Persist to localStorage (client-side check)
      localStorage.setItem('user_openrouter_key', key);
      // Also persist to cookie so the server-side route can read it from the Cookie header
      const maxAge = 60 * 60 * 24 * 30; // 30 days
      const secure = location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `user_openrouter_key=${encodeURIComponent(key)}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
      setIsConnectingOpenRouter(false);
      setIsOpenRouterConnected(true);
      popupRef.current = null;
      setShowToast(true);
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
  const [, setPreviewUrls] = useState<string[]>([]);
  const [, setIsSidebarOpen] = useState(true);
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
      (m) =>
        m.generatedDoc &&
        (m.generatedDoc.status === 'done' || m.generatedDoc.status === 'generating')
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
        if (
          params.get('test48h') === 'true' ||
          localStorage.getItem('nk-simulate-48h') === 'true'
        ) {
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
      const validFiles = droppedFiles.filter((f) => f.type.startsWith('image/') || f.type !== '');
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

  const [, setIsModelMenuOpen] = useState(false);
  const modelMenuRef = useRef<HTMLDivElement>(null);

  // All free models are selectable in both guest and signed-in sessions.
  const MODELS = ALL_FREE_MODELS;

  const visibleModelNames = MODELS.filter(
    (model) =>
      model.isFlagship ||
      ((availableModelIds === null || availableModelIds.includes(model.id)) &&
        (experimentalModelsEnabled || !model.badge.toLowerCase().includes('experimental')))
  ).map((model) => model.name);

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

  return {
    messages,
    setMessages,
    mode,
    selectedContext,
    selectedModel,
    setSelectedModel,
    router,
    inputValue,
    setInputValue,
    isStreaming,
    setIsStreaming,
    setHeavyLoading,
    showFeatureModal,
    setShowFeatureModal,
    isStudyMode,
    setIsStudyMode,
    showConnectModal,
    setShowConnectModal,
    isConnectingOpenRouter,
    setIsConnectingOpenRouter,
    showToast,
    setShowToast,
    enhanceImagePrompts,
    setGuestCreditsState,
    currentUserId,
    isModelSelectorEnabled,
    isStudyModeEnabled,
    isReferralProgramEnabled,
    maintenanceMode,
    notebookSessions,
    notebookSources,
    activeSuggestionCategory,
    setActiveSuggestionCategory,
    popupRef,
    availableCategories,
    currentCategory,
    welcomeHeadline,
    referralCode,
    referralLink,
    isGuest,
    isGuestOutOfCredits,
    handleConnectOpenRouter,
    handleOpenRouterConnect,
    attachedFiles,
    setAttachedFiles,
    setPreviewUrls,
    isArtifactsOpen,
    setIsArtifactsOpen,
    selectedArtifactId,
    setSelectedArtifactId,
    openArtifact,
    conversationArtifacts,
    hasGeneratedDocs,
    quizLoading,
    setQuizLoading,
    agentSkillStatus,
    setAgentSkillStatus,
    lastQuizRef,
    isWindowDragging,
    isPast48Hours,
    showInviteHover,
    handleInviteMouseEnter,
    handleInviteMouseLeave,
    handleWindowDragEnter,
    handleWindowDragLeave,
    handleWindowDragOver,
    handleWindowDrop,
    MODELS,
    visibleModelNames,
    activeModelName,
    centerInputRef,
    chatScrollContainerRef,
    pendingQuestionScrollRef,
    sendInFlightRef,
    chatAbortControllerRef,
    sessionIdRef,
    fileInputRef,
    theme,
  };
}
