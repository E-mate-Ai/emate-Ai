'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import ChatMainArea from './ChatMainArea';
import {
  getChatHistory,
  getChatTranscriptWithFallback,
  saveChatSession,
  saveChatTranscript,
  type ChatMessage,
} from '@/lib/chatHistory';
import {
  Sparkles,
  BookOpen,
  PanelLeft,
  Compass,
  Clock,
  ArrowRight,
  ChevronLeft,
  X,
} from 'lucide-react';
import { ALL_FREE_MODELS } from '@/lib/modelConfig';

export type StudyMode = 'deep-dive' | 'sprint';

// Single source of truth in the lib; re-exported so existing `from './AITopper...'`
// imports keep working while the search/persistence layer shares one type.
export type { ChatMessage } from '@/lib/chatHistory';

function normalizeMessageIds(messages: ChatMessage[]): ChatMessage[] {
  const seen = new Set<string>();
  return messages.map((message, index) => {
    const originalId = message.id || `msg-recovered-${index}`;
    if (!seen.has(originalId)) {
      seen.add(originalId);
      return message;
    }

    const baseId = `${originalId}-recovered-${index}`;
    let uniqueId = baseId;
    let suffix = 1;
    while (seen.has(uniqueId)) uniqueId = `${baseId}-${suffix++}`;
    seen.add(uniqueId);
    return { ...message, id: uniqueId };
  });
}

export interface SelectedContext {
  subject: string;
  unit: string;
}

export default function AITopperChatScreen() {
  const searchParams = useSearchParams();
  useRouter();
  const [mode, setMode] = useState<StudyMode>('sprint');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // Refs so event-handler closures always see the latest values without
  // needing to be re-registered on every state change.
  const messagesRef = useRef<ChatMessage[]>([]);
  const contextRef = useRef<SelectedContext>({ subject: '', unit: '' });
  const sessionIdRef = useRef('chat-new');

  const [selectedContext, setSelectedContext] = useState<SelectedContext>({
    subject: '',
    unit: '',
  });
  const [selectedModel, setSelectedModel] = useState('emate');
  const [modelPreferenceLoaded, setModelPreferenceLoaded] = useState(false);
  const [sessionId, setSessionId] = useState('chat-new');

  // Keep refs in sync with state so event-handler closures always see fresh values
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    contextRef.current = selectedContext;
  }, [selectedContext]);
  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    const savedModel = localStorage.getItem('nk-selected-model');
    if (savedModel && ALL_FREE_MODELS.some((model) => model.id === savedModel)) {
      setSelectedModel(savedModel);
    }
    setModelPreferenceLoaded(true);
  }, []);

  useEffect(() => {
    if (modelPreferenceLoaded) localStorage.setItem('nk-selected-model', selectedModel);
  }, [modelPreferenceLoaded, selectedModel]);

  useEffect(() => {
    const id = `chat-${Date.now()}`;
    setSessionId(id);
    sessionIdRef.current = id;
  }, []);

  // NOTE: Global cloud hydration is handled by AuthListener.tsx.
  // It listens for SIGNED_IN events and merges remote data into the local cache.

  // Safety net: if arrived with OAuth ?code= directly on /ai-topper-chat, forward to /auth/callback
  // to exchange it for persistent session cookies
  useEffect(() => {
    const code = searchParams.get('code');
    if (code) {
      window.location.href = `/auth/callback?code=${encodeURIComponent(code)}&next=/ai-topper-chat`;
    }
  }, [searchParams]);

  // Sync active session when URL searchParam `chatId` changes.
  // Uses getChatTranscriptWithFallback which tries local cache first, then Supabase.
  useEffect(() => {
    const urlChatId = searchParams.get('chatId');
    if (!urlChatId) return;

    // The first send promotes the current session into the URL. Its in-memory
    // stream may already be ahead of the user-only transcript in storage.
    if (urlChatId === sessionIdRef.current && messagesRef.current.length) return;
    let cancelled = false;
    setSessionId(urlChatId);

    async function loadSessionAndTranscript() {
      try {
        // Load transcript — tries local cache first, then falls back to Supabase
        const transcript = await getChatTranscriptWithFallback(urlChatId);
        if (cancelled) return;
        if (transcript.length > 0) {
          setMessages(normalizeMessageIds(transcript));
        }

        // Load session metadata — try local cache first, then Supabase
        const history = getChatHistory();
        let chatItem = history.find((c) => c.id === urlChatId);
        if (!chatItem) {
          const { fetchChatSessions } = await import('@/lib/supabase/notebookAndHistory');
          const remoteSessions = await fetchChatSessions();
          chatItem = remoteSessions.find((c) => c.id === urlChatId);
        }

        if (cancelled) return;
        if (chatItem) {
          if (chatItem.mode) setMode(chatItem.mode);
          if (chatItem.subject && chatItem.unit) {
            setSelectedContext({ subject: chatItem.subject, unit: chatItem.unit });
            localStorage.setItem('nk-subject', chatItem.subject);
            localStorage.setItem('nk-unit', chatItem.unit);
          }
        }
      } catch (err) {
        console.error('Error loading chat session:', err);
      }
    }

    void loadSessionAndTranscript();
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  // Onboarding Guide State
  const [showGuide, setShowGuide] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    // Read initial theme
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('nk-theme');
      setTheme(savedTheme === 'dark' ? 'dark' : 'light');

      // Auto-trigger guide for new users
      const guideCompleted = localStorage.getItem('nk-guide-completed');
      if (!guideCompleted) {
        setShowGuide(true);
      }
    }
  }, []);

  useEffect(() => {
    const syncContext = () => {
      const newSubject = localStorage.getItem('nk-subject') || '';
      const newUnit = localStorage.getItem('nk-unit') || '';

      const prevSubject = contextRef.current.subject;
      const prevUnit = contextRef.current.unit;
      const currentMsgs = messagesRef.current;

      // Notebook switched while a chat is in progress → save & reset
      if (newSubject && newSubject !== prevSubject && currentMsgs.length > 0) {
        const savedId = sessionIdRef.current || `chat-${Date.now() - 1}`;
        const firstUserMsg = currentMsgs.find((m) => m.role === 'user');
        const title = firstUserMsg
          ? firstUserMsg.content.slice(0, 60) + (firstUserMsg.content.length > 60 ? '\u2026' : '')
          : 'Untitled chat';

        // Persist the old session
        saveChatSession({
          id: savedId,
          title,
          subject: prevSubject,
          unit: prevUnit,
          mode: 'sprint',
          timestamp: Date.now(),
        });
        saveChatTranscript(savedId, currentMsgs);

        // Open a clean session for the new notebook
        const freshId = `chat-${Date.now()}`;
        sessionIdRef.current = freshId;
        setSessionId(freshId);
        setMessages([]);
        messagesRef.current = [];
      }

      // Always update context
      contextRef.current = { subject: newSubject, unit: newUnit };
      setSelectedContext({ subject: newSubject, unit: newUnit });
    };

    syncContext();
    window.addEventListener('nk-context-change', syncContext);

    const syncTheme = () => {
      const savedTheme = localStorage.getItem('nk-theme');
      setTheme(savedTheme === 'dark' ? 'dark' : 'light');
    };
    window.addEventListener('storage', syncTheme);

    const handleLaunchGuide = () => {
      setCurrentStep(0);
      setShowGuide(true);
    };
    window.addEventListener('nk-launch-guide', handleLaunchGuide);

    return () => {
      window.removeEventListener('nk-context-change', syncContext);
      window.removeEventListener('storage', syncTheme);
      window.removeEventListener('nk-launch-guide', handleLaunchGuide);
    };
  }, []);
  // ↑ empty deps — safe because we read from refs, not from stale closure state

  // Resume a chat session chosen from the sidebar Search / recent list.
  useEffect(() => {
    const handleChatLoad = (event: Event) => {
      const detail = (event as CustomEvent).detail as {
        id: string;
        subject: string;
        unit: string;
        mode: StudyMode;
        messages: ChatMessage[];
      };
      if (!detail?.id) return;
      sessionIdRef.current = detail.id;
      setSessionId(detail.id);
      const msgs = normalizeMessageIds(detail.messages ?? []);
      messagesRef.current = msgs;
      setMessages(msgs);
      setMode(detail.mode);
      const ctx = { subject: detail.subject, unit: detail.unit };
      contextRef.current = ctx;
      setSelectedContext(ctx);
      // Keep localStorage context in sync so notebooks / ChatMainArea follow.
      localStorage.setItem('nk-subject', detail.subject);
      localStorage.setItem('nk-unit', detail.unit);
    };

    const handleNewChat = () => {
      const freshId = `chat-${Date.now()}`;
      sessionIdRef.current = freshId;
      setSessionId(freshId);
      messagesRef.current = [];
      setMessages([]);
      const ctx = { subject: '', unit: '' };
      contextRef.current = ctx;
      setSelectedContext(ctx);
      localStorage.setItem('nk-subject', '');
      localStorage.setItem('nk-unit', '');
    };

    window.addEventListener('nk-chat-load', handleChatLoad);
    window.addEventListener('nk-new-chat', handleNewChat);
    return () => {
      window.removeEventListener('nk-chat-load', handleChatLoad);
      window.removeEventListener('nk-new-chat', handleNewChat);
    };
  }, []);

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleCloseGuide();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleCloseGuide = () => {
    localStorage.setItem('nk-guide-completed', 'true');
    setShowGuide(false);
  };

  const steps = [
    {
      title: 'Welcome to e-Mate AI',
      description:
        'Your intelligent academic copilot. e-Mate adapts its explanations, practice quizzes, and revision summaries to your exact syllabus notes and course topics.',
      icon: Sparkles,
      color: 'var(--primary)',
      badge: 'Getting Started',
    },
    {
      title: 'Subject Notebooks',
      description:
        'Organize notes by course or subject. e-Mate automatically captures key concepts, formulas, and quiz results to personalize your future study sessions.',
      icon: BookOpen,
      color: 'var(--primary)',
      badge: 'Personalization',
    },
    {
      title: 'Adaptive Workspace',
      description:
        'Need more breathing room for proofs and diagrams? Drag the divider line on the sidebar to resize your workspace to your ideal width.',
      icon: PanelLeft,
      color: 'var(--accent)',
      badge: 'Workspace',
    },
    {
      title: 'Syllabus Context Anchoring',
      description:
        'Anchor your study sessions to specific subjects and units for high-accuracy answers grounded directly in your syllabus.',
      icon: Compass,
      color: 'var(--primary)',
      badge: 'Exam Precision',
    },
    {
      title: 'Study Session History',
      description:
        'Review past explanations, re-take quizzes, and resume previous learning flows seamlessly from your recent chats list.',
      icon: Clock,
      color: 'var(--accent)',
      badge: 'Revision Flow',
    },
  ];

  const ActiveIcon = steps[currentStep].icon;

  return (
    <div className="relative flex flex-1 h-full min-h-0 overflow-hidden">
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="flex flex-1 h-full min-h-0 flex-col overflow-hidden">
          <ChatMainArea
            messages={messages}
            setMessages={setMessages}
            mode={mode}
            setMode={setMode}
            sessionId={sessionId}
            selectedContext={selectedContext}
            selectedModel={selectedModel}
            setSelectedModel={setSelectedModel}
          />
        </div>
      </div>

      {/* Dynamic Onboarding Guide Modal */}
      {showGuide && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center px-4"
          style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(16px)' }}
          onClick={handleCloseGuide}
          data-testid="onboarding-backdrop"
        >
          {/* Keyframe Animations */}
          <style
            dangerouslySetInnerHTML={{
              __html: `
            @keyframes guide-scale-up {
              0% { transform: scale(0.95); opacity: 0; }
              100% { transform: scale(1); opacity: 1; }
            }
            @keyframes content-slide-in {
              0% { transform: translateY(10px); opacity: 0; }
              100% { transform: translateY(0); opacity: 1; }
            }
            .guide-modal-glow {
              box-shadow: 0 0 40px rgba(31, 81, 255, 0.10), inset 0 1px 1px rgba(138, 162, 255, 0.12);
            }
            .mesh-grad {
              background-image: radial-gradient(at 0% 0%, rgba(31, 81, 255, 0.08) 0, transparent 50%), radial-gradient(at 50% 0%, rgba(138, 162, 255, 0.05) 0, transparent 50%);
            }
            button { cursor: pointer; }
            button:disabled { cursor: not-allowed; }
            @media (prefers-reduced-motion: reduce){ *,*::before,*::after { animation:none !important; transition:none !important } }
          `,
            }}
          />

          <div
            className="relative w-full max-w-lg rounded-[32px] overflow-hidden transition-all duration-500 guide-modal-glow animate-[guide-scale-up_0.35s_ease-out]"
            style={{
              background: theme === 'dark' ? '#141417' : '#ffffff',
              border:
                theme === 'dark'
                  ? '1px solid rgba(138,162,255,0.18)'
                  : '1px solid rgba(31,81,255,0.16)',
              fontFamily: 'var(--font-inter), sans-serif',
            }}
            onClick={(e) => e.stopPropagation()}
            data-testid="onboarding-modal"
          >
            {/* Glowing background accent behind the icon */}
            <div
              className="absolute -top-12 -left-12 w-48 h-48 rounded-full blur-[80px]"
              style={{ background: steps[currentStep].color + '15' }}
            />

            {/* Decorative Banner with Mesh Gradient */}
            <div
              className="h-36 flex items-center justify-center relative mesh-grad border-b"
              style={{
                borderColor: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                background: `linear-gradient(180deg, ${steps[currentStep].color}18 0%, transparent 100%)`,
              }}
            >
              <div
                className="h-20 w-20 rounded-[24px] flex items-center justify-center shadow-2xl transition-all duration-300 transform scale-110 relative"
                style={{
                  background: theme === 'dark' ? '#1b1b20' : '#f4f5fb',
                  border:
                    theme === 'dark'
                      ? '1px solid rgba(138,162,255,0.12)'
                      : '1px solid rgba(31,81,255,0.10)',
                }}
              >
                <div
                  className="absolute inset-0 rounded-[24px] blur-md opacity-40"
                  style={{ background: steps[currentStep].color }}
                />
                <ActiveIcon
                  size={36}
                  className="relative z-10"
                  style={{ color: steps[currentStep].color }}
                />
              </div>
              <button
                onClick={handleCloseGuide}
                data-testid="onboarding-close"
                aria-label="Close onboarding guide"
                className="absolute top-5 right-5 w-8 h-8 rounded-full flex items-center justify-center border transition-all hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 z-20"
                style={{
                  borderColor: theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                  color: theme === 'dark' ? '#a1a1aa' : '#71717a',
                }}
              >
                <X size={14} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="px-8 py-8 space-y-8 relative z-10">
              <div className="space-y-3 text-center animate-[content-slide-in_0.4s_ease-out]">
                <span
                  className="text-[10px] font-bold uppercase tracking-[0.25em] px-3.5 py-1.5 rounded-full inline-block"
                  style={{
                    background: theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)',
                    color: theme === 'dark' ? '#ffffff' : '#000000',
                    border:
                      theme === 'dark'
                        ? '1px solid rgba(255,255,255,0.08)'
                        : '1px solid rgba(0,0,0,0.08)',
                  }}
                >
                  {steps[currentStep].badge}
                </span>
                <h3
                  className="text-2xl font-black tracking-tight mt-2"
                  style={{ color: theme === 'dark' ? '#ffffff' : '#000000' }}
                >
                  {steps[currentStep].title}
                </h3>
                <p
                  className="text-sm leading-relaxed max-w-sm mx-auto"
                  style={{ color: theme === 'dark' ? '#a1a1aa' : '#52525b' }}
                >
                  {steps[currentStep].description}
                </p>
              </div>

              {/* Progress Indicator */}
              <div className="flex justify-center items-center gap-2">
                {steps.map((_, idx) => (
                  <div
                    key={idx}
                    className="h-1.5 rounded-full transition-all duration-500"
                    style={{
                      width: currentStep === idx ? '28px' : '6px',
                      background:
                        currentStep === idx
                          ? theme === 'dark'
                            ? '#8aa2ff'
                            : '#1f51ff'
                          : theme === 'dark'
                            ? 'rgba(255,255,255,0.15)'
                            : 'rgba(0,0,0,0.15)',
                    }}
                  />
                ))}
              </div>

              {/* Navigation Actions */}
              <div className="flex items-center justify-between pt-2">
                <button
                  onClick={handlePrev}
                  disabled={currentStep === 0}
                  className="flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-2xl border transition-all duration-200 disabled:opacity-20 disabled:cursor-not-allowed hover:bg-black/5 dark:hover:bg-white/5 active:scale-95"
                  style={{
                    borderColor: theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                    color: theme === 'dark' ? '#ffffff' : '#000000',
                  }}
                >
                  <ChevronLeft size={14} />
                  <span>Back</span>
                </button>

                <button
                  onClick={handleNext}
                  data-testid="onboarding-next"
                  className="px-6 py-3 rounded-2xl text-xs font-bold transition-all duration-200 flex items-center gap-1.5 hover:scale-[1.02] active:scale-[0.98] shadow-lg"
                  style={{
                    background: theme === 'dark' ? '#8aa2ff' : '#1f51ff',
                    color: theme === 'dark' ? '#0b0b0d' : '#ffffff',
                    boxShadow:
                      theme === 'dark'
                        ? '0 8px 24px rgba(31,81,255,0.35)'
                        : '0 8px 24px rgba(31,81,255,0.28)',
                  }}
                >
                  <span>{currentStep === steps.length - 1 ? 'Start Learning' : 'Continue'}</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
