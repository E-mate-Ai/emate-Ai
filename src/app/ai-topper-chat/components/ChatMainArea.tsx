'use client';

import NextImage from 'next/image';

import {
  Plus,
  Sparkles,
  MessageSquare,
  GraduationCap,
  X,
  Lock,
  UploadCloud,
  Gift,
  Paperclip,
  ArrowRight,
  Clock,
  Layers,
} from 'lucide-react';
import ChatMessageBubble from './ChatMessageBubble';
import StreamingIndicator from './StreamingIndicator';
import { PromptInput } from '@/components/ui/ai-chat-input';
import { getChatTranscript, formatChatTime } from '@/lib/chatHistory';
import { toast } from 'sonner';
import UpgradeProButton from '@/components/UpgradeProButton';
import ArtifactsSidebar from '@/components/multimodal/ArtifactsSidebar';

import { useChatWorkspace, type ChatMainAreaProps, getTimeGreeting } from './useChatWorkspace';
import { createChatActions } from './chatActions';
export default function ChatMainArea(props: ChatMainAreaProps) {
  const workspace = useChatWorkspace(props);
  const {
    messages,
    mode,
    selectedContext,
    setSelectedModel,
    router,
    inputValue,
    setInputValue,
    isStreaming,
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
    handleOpenRouterConnect,
    setAttachedFiles,
    setPreviewUrls,
    isArtifactsOpen,
    setIsArtifactsOpen,
    selectedArtifactId,
    setSelectedArtifactId,
    openArtifact,
    conversationArtifacts,
    hasGeneratedDocs,
    agentSkillStatus,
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
    fileInputRef,
    theme,
  } = workspace;
  const {
    handleRegenerateImage,
    handlePresentationChoice,
    handleQuizSubmission,
    handleReinforce,
    handleSend,
  } = createChatActions(workspace);
  const hasMessages = messages.length > 0;
  const greetingLabel = getTimeGreeting();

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
        fontFamily: 'var(--font-inter), sans-serif',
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
                className={
                  isStudyMode
                    ? 'text-gray-900 dark:text-zinc-100'
                    : 'text-zinc-400 dark:text-zinc-500'
                }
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
              className={
                !isStudyMode
                  ? 'text-gray-900 dark:text-zinc-100'
                  : 'text-zinc-400 dark:text-zinc-500'
              }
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
                  new CustomEvent('nk-open-sources-modal', {
                    detail: { subject: selectedContext.subject },
                  })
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
                    <NextImage
                      unoptimized
                      width={64}
                      height={64}
                      src="/images/3d_blue_gift_box.jpg"
                      alt="3D Blue Referral Gift Box for Study Tokens"
                      className="h-32 w-32 object-contain"
                    />
                  </div>
                  <h4 className="mb-2 text-left text-lg font-bold text-zinc-900 dark:text-white">
                    Invite friends
                  </h4>
                  <p className="mb-4 text-left text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                    Stand a chance to win 1 billion e-Mate tokens when your friend redeems your
                    invite code in Settings within 48 hours of joining. 30 uses left.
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
          <button
            onClick={() => setShowToast(false)}
            className="ml-2 text-text-muted hover:text-text-primary"
          >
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
            <div
              className="w-full max-w-2xl mx-auto flex justify-center pt-8 sm:pt-12"
              aria-hidden="true"
            />

            {/* Notebook Hero Header when a notebook is active */}
            {selectedContext.subject ? (
              <div className="flex flex-col items-start w-full max-w-2xl mx-auto mb-6 px-2 mt-2">
                <div className="text-3xl mb-2 flex items-center justify-center">📔</div>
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
                      const evt = new CustomEvent('nk-open-sources-modal', {
                        detail: { subject: selectedContext.subject },
                      });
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
            {agentSkillStatus && (
              <div
                role="status"
                className="mx-auto mb-1 w-full max-w-2xl truncate px-2 text-xs text-muted-foreground"
              >
                {agentSkillStatus}
              </div>
            )}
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
                  ? 'Ask anything, brainstorm ideas, debug code, or type / for commands...'
                  : 'Ask a study question, paste notes, or type / for commands...'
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
                        <MessageSquare
                          size={14}
                          className="text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300 shrink-0 transition-colors"
                        />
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
                  onReinforce={(topics, submission) =>
                    handleReinforce(topics, submission, msg.quiz)
                  }
                  onVerify={(answer) =>
                    void handleSend(
                      '/verify Check this answer and correct any mistakes.\n' + answer,
                      []
                    )
                  }
                  onQuizSubmit={(submission) =>
                    msg.quiz && handleQuizSubmission(submission, msg.quiz, msg.id)
                  }
                  onPresentationChoice={handlePresentationChoice}
                  onOpenArtifact={openArtifact}
                  isStreaming={
                    isStreaming && idx === messages.length - 1 && msg.role === 'assistant'
                  }
                />
              </div>
            ))}
            {isStreaming && messages[messages.length - 1]?.role === 'user' && (
              <StreamingIndicator />
            )}
          </div>
        )}
      </div>

      {/* Floating Slim Pill Input Bar — permanently stuck to bottom when conversation is active */}
      {hasMessages && (
        <div className="absolute bottom-0 left-0 right-0 z-30 pb-5 pt-8 px-4 flex flex-col items-center justify-center pointer-events-none bg-gradient-to-t from-[#f9f9fb] dark:from-[#080809] via-[#f9f9fb]/90 dark:via-[#080809]/90 to-transparent">
          <div className="w-full max-w-2xl pointer-events-auto">
            {agentSkillStatus && (
              <div
                role="status"
                className="mb-1 w-full truncate px-2 text-xs text-muted-foreground"
              >
                {agentSkillStatus}
              </div>
            )}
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
