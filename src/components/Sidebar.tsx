'use client';
import NextImage from 'next/image';

import { createPortal } from 'react-dom';
import Link from 'next/link';
import { getNotebook } from '@/lib/notebook';
import { clearChatHistory } from '@/lib/chatHistory';
import StudyFileButton from './StudyFileButton';
import { removeLibraryItem } from '@/lib/library';
import DeleteButton from '@/components/ui/DeleteButton';
import {
  Search,
  PenSquare,
  Settings,
  BookOpen,
  Clock,
  ChevronLeft,
  LogOut,
  Trash2,
  PlusCircle,
  Plus,
  X,
  Lightbulb,
  Edit2,
  Check,
  Folder,
  User,
  Hammer,
  NotebookText,
  ArrowRight,
  GraduationCap,
  Layers,
  Calendar,
} from 'lucide-react';
import { toast } from 'sonner';

import { useSidebar, ChatSearchModal, SidebarProps } from './useSidebar';
export default function Sidebar(props: SidebarProps) {
  const {
    onToggle,
    width,
    onOpenSettings,
    pathname,
    router,
    isGuest,
    profileName,
    profileSubtitle,
    avatarLabel,
    avatarUrl,
    profileLoading,
    theme,
    selectedSubject,
    setSelectedSubject,
    setSelectedUnit,
    subjects,
    showCreateModal,
    setShowCreateModal,
    newSubjectName,
    setNewSubjectName,
    newSubjectType,
    setNewSubjectType,
    portalMounted,
    searchOpen,
    setSearchOpen,
    libraryOpen,
    setLibraryOpen,
    libraryItems,
    chatHistory,
    setPinnedChatIds,
    setOpenChatMenuId,
    pinnedChats,
    recentChats,
    renderChatRow,
    handleCreateNotebook,
    handleConfirmCreate,
    showManageModal,
    setShowManageModal,
    editingSubjectId,
    setEditingSubjectId,
    editingSubjectName,
    setEditingSubjectName,
    confirmDeleteId,
    setConfirmDeleteId,
    confirmClearChats,
    setConfirmClearChats,
    handleDeleteSubject,
    handleStartRename,
    handleConfirmRename,
    handleSignOut,
    handleSelectNotebook,
  } = useSidebar(props);
  return (
    <>
      <aside
        className="relative flex flex-col shrink-0 transition-colors duration-300"
        style={{
          width: `${width}px`,
          background: theme === 'dark' ? '#252525' : '#fafafa',
          borderRight:
            theme === 'dark' ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(0,0,0,0.07)',
          position: 'sticky',
          top: 0,
          height: '100vh',
          overflow: 'hidden',
          fontFamily: 'var(--font-inter), sans-serif',
        }}
      >
        {/* ── Sticky top section: brand, search, and primary action ── */}
        <div className="px-3 pt-2.5 pb-1.5 shrink-0">
          {/* Brand + header actions */}
          <div className="flex items-center justify-between mb-2">
            <Link
              href="/"
              className="flex items-center gap-2.5 hover:opacity-80 transition-opacity"
              title="Return to Home Landing Page"
            >
              <div
                className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-xl"
                style={{
                  border: '1px solid rgba(0,0,0,0.06)',
                  background: '#f8f9fa',
                }}
              >
                <NextImage
                  unoptimized
                  width={64}
                  height={64}
                  src="/asset/images/e.svg"
                  alt="e-Mate AI Logo"
                  className="h-full w-full object-contain"
                />
              </div>
              <span
                className="text-sm font-semibold"
                style={{ color: theme === 'dark' ? '#d4d4d8' : '#3f3f46' }}
              >
                e-Mate AI
              </span>
            </Link>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                style={{ color: theme === 'dark' ? '#a1a1aa' : '#71717a' }}
                onClick={() => setSearchOpen(true)}
                title="Search chats"
                aria-label="Search chats"
              >
                <Search size={18} />
              </button>
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                style={{ color: theme === 'dark' ? '#a1a1aa' : '#71717a' }}
                onClick={onToggle}
                title="Close sidebar"
                aria-label="Close sidebar"
              >
                <ChevronLeft size={18} />
              </button>
            </div>
          </div>

          {/* Nav */}
          <nav className="space-y-0.5">
            <a
              href="/ai-topper-chat"
              onClick={(e) => {
                e.preventDefault();
                localStorage.setItem('nk-subject', '');
                localStorage.setItem('nk-unit', '');
                setSelectedSubject('');
                setSelectedUnit('');
                window.dispatchEvent(new Event('nk-context-change'));
                window.dispatchEvent(new CustomEvent('nk-new-chat'));
                if (pathname !== '/ai-topper-chat') {
                  router.push('/ai-topper-chat');
                }
              }}
              className="mb-1 flex w-full items-center justify-start gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors hover:opacity-85 cursor-pointer"
              style={{
                background: theme === 'dark' ? '#2b2b2b' : '#e9e9e9',
                color: theme === 'dark' ? '#f4f4f5' : '#3f3f46',
              }}
            >
              <PenSquare size={18} />
              <span>New Chat</span>
            </a>

            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
              style={{ color: theme === 'dark' ? '#71717a' : '#71717a' }}
            >
              <BookOpen size={16} />
              <span>Library</span>
            </button>

            <Link
              href="/ai-flashcard-generator"
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5 ${
                pathname === '/ai-flashcard-generator' || pathname === '/flashcards'
                  ? 'bg-blue-600/10 text-blue-700 dark:text-blue-300 font-semibold'
                  : ''
              }`}
              style={{
                color:
                  pathname === '/ai-flashcard-generator' || pathname === '/flashcards'
                    ? undefined
                    : theme === 'dark'
                      ? '#71717a'
                      : '#52525b',
              }}
            >
              <div className="flex items-center gap-3">
                <Layers
                  size={16}
                  className={
                    pathname === '/ai-flashcard-generator' || pathname === '/flashcards'
                      ? 'text-blue-600 dark:text-blue-400'
                      : ''
                  }
                />
                <span>Flashcards</span>
              </div>
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                AI
              </span>
            </Link>

            <Link
              href="/ai-study-planner"
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5 ${
                pathname === '/ai-study-planner'
                  ? 'bg-blue-600/10 text-blue-700 dark:text-blue-300 font-semibold'
                  : ''
              }`}
              style={{
                color:
                  pathname === '/ai-study-planner'
                    ? undefined
                    : theme === 'dark'
                      ? '#71717a'
                      : '#52525b',
              }}
            >
              <div className="flex items-center gap-3">
                <Calendar
                  size={16}
                  className={
                    pathname === '/ai-study-planner' ? 'text-blue-600 dark:text-blue-400' : ''
                  }
                />
                <span>Study Planner</span>
              </div>
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                Plan
              </span>
            </Link>

            <button
              type="button"
              onClick={() =>
                toast.info('Builder X is coming soon!', {
                  description: 'We are building an advanced AI agent workspace. Stay tuned!',
                })
              }
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium transition-colors hover:bg-black/5 dark:hover:bg-white/5"
              style={{ color: theme === 'dark' ? '#71717a' : '#52525b' }}
            >
              <div className="flex items-center gap-3">
                <Hammer size={16} />
                <span>Builder X</span>
              </div>
              <span
                className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full"
                style={{
                  background: theme === 'dark' ? 'rgba(20,119,242,0.16)' : 'rgba(20,119,242,0.08)',
                  color: theme === 'dark' ? '#8aa2ff' : '#1f51ff',
                  border: `1px solid ${theme === 'dark' ? 'rgba(138,162,255,0.2)' : 'rgba(31,81,255,0.15)'}`,
                }}
              >
                Soon
              </span>
            </button>
          </nav>
        </div>

        {/* ── Scrollable section: notebooks + recent chats only ── */}
        <div className="px-3 pb-2 flex-1 overflow-y-auto" style={{ minHeight: 0 }}>
          {/* Scrollable workspace groups: pinned chats, notebooks, and recents */}
          <div className="mt-1.5 space-y-2.5">
            {pinnedChats.length > 0 && (
              <section aria-label="Pinned chats">
                <div className="mb-1 px-3 pt-1">
                  <p className="text-[11px] font-medium text-gray-400">Pinned</p>
                </div>
                <div className="space-y-0.5">{pinnedChats.map(renderChatRow)}</div>
              </section>
            )}

            {/* Notebooks Section */}
            <div>
              <div className="flex items-center justify-between mb-2 px-3">
                <p className="text-[11px] font-medium text-gray-400">Notebooks</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleCreateNotebook}
                    title="Create notebook"
                    aria-label="Create notebook"
                    className="p-1 rounded-md text-zinc-400 hover:text-zinc-200 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition-colors"
                  >
                    <Plus size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowManageModal(true)}
                    className="text-[10px] font-medium px-2 py-0.5 rounded-md transition hover:opacity-80"
                    style={{
                      color: theme === 'dark' ? '#71717a' : '#71717a',
                      background: theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                    }}
                  >
                    Manage
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                {subjects.length === 0 ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-border bg-card/40 px-3 py-2.5">
                    <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-brand/10 text-brand">
                      <BookOpen size={12} strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium leading-tight text-text-primary">
                        No notebooks yet
                      </p>
                      <p className="truncate text-[9px] leading-tight text-text-muted">
                        Add a subject to organize notes & quizzes
                      </p>
                    </div>
                  </div>
                ) : (
                  subjects.map((subject) => {
                    const isActive = selectedSubject === subject.name;
                    return (
                      <div
                        key={subject.id}
                        className={`group flex items-center transition-all ${
                          isActive
                            ? 'bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 font-medium rounded-lg px-2.5 py-1.5'
                            : 'rounded-lg px-3 py-2 text-gray-600 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectNotebook(subject.name)}
                          className="flex-1 text-left text-xs font-semibold truncate flex items-center gap-2"
                        >
                          <Folder size={11} className="shrink-0 opacity-70" />
                          {subject.name}
                        </button>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-1">
                          <button
                            onClick={() => {
                              handleStartRename(subject);
                              setShowManageModal(true);
                            }}
                            className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 transition"
                            title="Rename"
                          >
                            <Edit2 size={10} style={{ color: '#a1a1aa' }} />
                          </button>
                          <DeleteButton
                            size="sm"
                            label="Delete"
                            title="Delete"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(subject.id);
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Recent chats Section */}
            <div>
              <div className="flex items-center justify-between mb-2 px-3">
                <p className="text-[11px] font-medium text-gray-400">Recents</p>
                {chatHistory.length > 0 && (
                  <button
                    type="button"
                    title="Clear history"
                    aria-label="Clear chat history"
                    className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-zinc-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    onClick={() => setConfirmClearChats(true)}
                  >
                    <Trash2 size={13} />
                    <span>Clear</span>
                  </button>
                )}
              </div>
              {recentChats.length === 0 ? (
                <div className="text-center py-5 px-3 flex flex-col items-center gap-1">
                  <div className="w-6 h-6 rounded-lg bg-card-hover text-text-muted flex items-center justify-center mb-0.5">
                    <Clock size={13} strokeWidth={1.75} />
                  </div>
                  <p className="text-xs font-medium text-text-secondary">No recent chats</p>
                  <p className="text-[10px] text-text-muted">
                    Your study conversations and quizzes will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-1">{recentChats.slice(0, 15).map(renderChatRow)}</div>
              )}
            </div>
          </div>
        </div>

        {/* Pinned settings + profile at bottom */}
        <div
          className="mt-auto border-t p-3 space-y-2 shrink-0"
          style={{
            borderColor: theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
          }}
        >
          <button
            onClick={() => onOpenSettings?.()}
            className="flex items-center gap-3 w-full rounded-2xl px-2.5 py-2 text-sm font-medium transition hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: theme === 'dark' ? '#d4d4d8' : '#3f3f46' }}
            title="Settings"
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>

          {/* Profile card */}
          {profileLoading ? (
            <div className="flex items-center gap-3 px-2.5 py-2.5 animate-pulse">
              <div className="w-9 h-9 rounded-full bg-zinc-300 dark:bg-zinc-700 shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3 bg-zinc-300 dark:bg-zinc-700 rounded w-24" />
                <div className="h-2.5 bg-zinc-200 dark:bg-zinc-800 rounded w-32" />
              </div>
            </div>
          ) : !isGuest && profileSubtitle.includes('@') ? (
            <div
              className="flex items-center justify-between rounded-2xl px-2.5 py-2 transition group"
              style={{
                background: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                border:
                  theme === 'dark'
                    ? '1px solid rgba(255,255,255,0.06)'
                    : '1px solid rgba(0,0,0,0.06)',
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                {/* Avatar: image or letter fallback */}
                <div
                  className="relative w-9 h-9 shrink-0 rounded-full overflow-hidden flex items-center justify-center font-semibold text-sm border border-zinc-300 dark:border-zinc-600"
                  style={{
                    background: theme === 'dark' ? '#52525b' : '#d4d4d8',
                    color: theme === 'dark' ? '#ffffff' : '#000000',
                  }}
                >
                  {avatarUrl ? (
                    <NextImage
                      unoptimized
                      width={64}
                      height={64}
                      src={avatarUrl}
                      alt={profileName || 'User profile'}
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  ) : null}
                  {avatarUrl ? null : <span className="relative z-10">{avatarLabel}</span>}
                </div>
                <div className="flex flex-col min-w-0 leading-tight">
                  <span
                    className="truncate text-xs font-semibold"
                    style={{ color: theme === 'dark' ? '#ffffff' : '#09090b' }}
                  >
                    {profileName}
                  </span>
                  <span className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                    {profileSubtitle}
                  </span>
                </div>
              </div>
              <button
                onClick={handleSignOut}
                className="p-1.5 rounded-lg hover:bg-red-500/10 text-zinc-400 hover:text-red-500 transition shrink-0 ml-1"
                title="Sign out"
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <div>
              <div
                className="flex items-center justify-between rounded-2xl px-2.5 py-2 transition group"
                style={{
                  background: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                  border:
                    theme === 'dark'
                      ? '1px solid rgba(255,255,255,0.06)'
                      : '1px solid rgba(0,0,0,0.06)',
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 shrink-0 rounded-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-200 shadow-2xs">
                    <User size={18} />
                  </div>
                  <div className="flex flex-col min-w-0 leading-tight">
                    <span
                      className="truncate text-xs font-semibold"
                      style={{ color: theme === 'dark' ? '#ffffff' : '#09090b' }}
                    >
                      Guest
                    </span>
                    <span className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                      Guest mode
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => window.dispatchEvent(new Event('nk-open-signup-popup'))}
                  className="text-xs font-semibold px-3.5 py-1.5 rounded-full bg-[#0060df] hover:bg-[#0052cc] text-white transition-all shadow-2xs cursor-pointer active:scale-95 shrink-0"
                  title="Sign in to your account"
                >
                  Sign In
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {libraryOpen &&
        portalMounted &&
        createPortal(
          <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/30 backdrop-blur-[2px]">
            <div className="w-[min(760px,92vw)] max-h-[80vh] overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                    Library
                  </p>
                  <h3 className="text-lg font-semibold text-zinc-900 dark:text-white">
                    e-Mate generated files
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setLibraryOpen(false)}
                  className="rounded-full p-2 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
                  aria-label="Close library"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="max-h-[70vh] overflow-y-auto p-4">
                {libraryItems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-zinc-200 bg-zinc-50 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900/40 dark:text-zinc-400">
                    No generated files yet. Images, notes, or exports created by e-Mate will appear
                    here.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {libraryItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/60"
                      >
                        <div className="mb-2 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                              {item.title}
                            </p>
                            <p className="text-[10px] uppercase tracking-[0.14em] text-zinc-400">
                              {item.type}
                            </p>
                          </div>
                          <DeleteButton
                            size="sm"
                            label="Remove"
                            title="Remove from library"
                            aria-label={`Remove ${item.title}`}
                            onClick={() => removeLibraryItem(item.id)}
                          />
                        </div>

                        {item.storedFile ? (
                          <StudyFileButton file={item.storedFile} />
                        ) : item.type === 'image' && item.url ? (
                          <NextImage
                            unoptimized
                            width={64}
                            height={64}
                            src={item.url}
                            alt={item.title}
                            className="h-36 w-full rounded-xl object-cover"
                          />
                        ) : (
                          <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-white text-center text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950/50 dark:text-zinc-400">
                            {item.type === 'document'
                              ? item.fileName || 'Document'
                              : item.content
                                ? item.content.slice(0, 100)
                                : 'Saved note'}
                          </div>
                        )}

                        <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                            >
                              Open
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* All modals rendered via portal to escape sidebar overflow/transform */}
      {portalMounted &&
        createPortal(
          <>
            {/* Create Notebook Modal */}
            {showCreateModal && (
              <div className="fixed inset-0 z-[999] flex items-center justify-center w-screen h-screen bg-black/50 backdrop-blur-md p-4 sm:p-6">
                <div className="relative w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-3xl shadow-2xl p-8 flex flex-col items-center text-center animate-in zoom-in-95 duration-200">
                  <button
                    onClick={() => setShowCreateModal(false)}
                    className="absolute top-5 right-5 p-2 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>

                  {/* Top Icon */}
                  <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mb-4 text-zinc-700 dark:text-zinc-300">
                    <NotebookText className="w-6 h-6" strokeWidth={1.75} />
                  </div>

                  {/* Title */}
                  <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 mb-6">
                    What are you working on?
                  </h2>

                  {/* Inline Prompt Title Input with Action Button */}
                  <div className="w-full relative flex items-center mb-8">
                    <input
                      id="new-subject-name"
                      name="newSubjectName"
                      autoFocus
                      type="text"
                      placeholder="Weekly meal prep, project x..."
                      value={newSubjectName}
                      onChange={(e) => setNewSubjectName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleConfirmCreate();
                      }}
                      className="w-full text-2xl sm:text-3xl font-medium bg-transparent border-b-2 border-zinc-200 dark:border-zinc-800 pb-3 pr-14 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-300 dark:placeholder:text-zinc-600 focus:outline-none focus:border-blue-500 transition-all"
                    />
                    <button
                      onClick={handleConfirmCreate}
                      disabled={!newSubjectName.trim()}
                      className="absolute right-0 bottom-3 w-10 h-10 rounded-full bg-blue-500 hover:bg-blue-600 disabled:opacity-30 disabled:hover:bg-blue-500 text-white flex items-center justify-center transition-all shadow-md active:scale-95 cursor-pointer"
                      title="Create Notebook"
                    >
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Purpose Selector Cards */}
                  <div className="grid grid-cols-2 gap-4 w-full">
                    <button
                      type="button"
                      onClick={() => setNewSubjectType('Organize your ideas')}
                      className={`p-5 rounded-2xl text-left border transition-all duration-200 cursor-pointer flex flex-col justify-between h-32 ${
                        newSubjectType === 'Organize your ideas' || !newSubjectType
                          ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 ring-2 ring-blue-500/20'
                          : 'bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-100/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Lightbulb className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                        {(newSubjectType === 'Organize your ideas' || !newSubjectType) && (
                          <div className="w-4 h-4 rounded-full bg-blue-500 text-white flex items-center justify-center text-[10px]">
                            ✓
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                          Organize your ideas
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Group chats by topic and ground on your sources.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setNewSubjectType('Study and learn')}
                      className={`p-5 rounded-2xl text-left border transition-all duration-200 cursor-pointer flex flex-col justify-between h-32 ${
                        newSubjectType === 'Study and learn'
                          ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 ring-2 ring-blue-500/20'
                          : 'bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-100/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <GraduationCap className="w-5 h-5 text-zinc-600 dark:text-zinc-400" />
                        {newSubjectType === 'Study and learn' && (
                          <div className="w-4 h-4 rounded-full bg-blue-500 text-white flex items-center justify-center text-[10px]">
                            ✓
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                          Study and learn
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Automated flashcards, quizzes & exam prep.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ── Manage Notebooks Modal ──────────────────────────────────────── */}
            {showManageModal && (
              <div
                className="fixed inset-0 z-[999] flex items-center justify-center w-screen h-screen px-4"
                style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(12px)' }}
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setShowManageModal(false);
                    setEditingSubjectId(null);
                  }
                }}
              >
                <div
                  className="relative w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden"
                  style={{
                    background: theme === 'dark' ? '#404040' : '#ffffff',
                    border:
                      theme === 'dark'
                        ? '1px solid rgba(255,255,255,0.1)'
                        : '1px solid rgba(0,0,0,0.08)',
                    fontFamily: 'var(--font-inter), sans-serif',
                  }}
                >
                  {/* Header */}
                  <div
                    className="px-6 pt-6 pb-5 flex items-start justify-between"
                    style={{
                      background: theme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.02)',
                      borderBottom:
                        theme === 'dark'
                          ? '1px solid rgba(255,255,255,0.07)'
                          : '1px solid rgba(0,0,0,0.06)',
                    }}
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <BookOpen
                          size={16}
                          style={{ color: theme === 'dark' ? '#ffffff' : '#000000' }}
                        />
                        <span
                          className="text-xs font-semibold uppercase tracking-widest"
                          style={{ color: theme === 'dark' ? '#ffffff' : '#000000' }}
                        >
                          My Notebooks
                        </span>
                      </div>
                      <h2
                        className="text-xl font-bold"
                        style={{ color: theme === 'dark' ? '#ffffff' : '#111111' }}
                      >
                        Manage Notebooks
                      </h2>
                      <p className="text-sm mt-0.5" style={{ color: '#a1a1aa' }}>
                        Rename or delete your study notebooks.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setShowManageModal(false);
                        setEditingSubjectId(null);
                      }}
                      className="p-1.5 rounded-xl transition hover:opacity-70 ml-4 shrink-0"
                      style={{ color: '#a1a1aa' }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Notebook list */}
                  <div className="px-5 py-4 space-y-2 max-h-[420px] overflow-y-auto">
                    {subjects.length === 0 && (
                      <div className="text-center py-8 px-4 flex flex-col items-center justify-center">
                        <div className="w-11 h-11 rounded-2xl bg-brand/10 border border-brand/20 text-brand flex items-center justify-center mb-2.5 shadow-glow-subtle">
                          <BookOpen size={20} strokeWidth={1.75} />
                        </div>
                        <h4 className="text-sm font-semibold font-display text-text-primary">
                          No notebooks created yet
                        </h4>
                        <p className="text-xs text-text-secondary mt-1 max-w-xs leading-relaxed">
                          Create your first subject notebook to store lecture notes, flashcards, and
                          quiz results.
                        </p>
                      </div>
                    )}

                    {subjects.map((subj) => (
                      <div
                        key={subj.id}
                        className="rounded-2xl border px-4 py-3 flex items-center gap-3 transition group"
                        style={{
                          borderColor:
                            theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)',
                          background:
                            selectedSubject === subj.name
                              ? theme === 'dark'
                                ? 'rgba(16,163,127,0.08)'
                                : 'rgba(16,163,127,0.04)'
                              : theme === 'dark'
                                ? 'rgba(255,255,255,0.03)'
                                : 'rgba(0,0,0,0.02)',
                        }}
                      >
                        {/* Subject Icon */}
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border"
                          style={{
                            background:
                              theme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                            borderColor:
                              theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)',
                            color: theme === 'dark' ? '#d4d4d8' : '#52525b',
                          }}
                        >
                          <BookOpen size={18} strokeWidth={2} />
                        </div>

                        {/* Name / Edit input */}
                        <div className="flex-1 min-w-0">
                          {editingSubjectId === subj.id ? (
                            <input
                              autoFocus
                              className="w-full text-sm font-semibold rounded-lg px-2 py-1 focus:outline-none"
                              style={{
                                background:
                                  theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
                                color: theme === 'dark' ? '#ffffff' : '#111111',
                                border: '1px solid #10a37f',
                              }}
                              value={editingSubjectName}
                              onChange={(e) => setEditingSubjectName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleConfirmRename(subj.id);
                                if (e.key === 'Escape') setEditingSubjectId(null);
                              }}
                            />
                          ) : (
                            <div
                              onClick={() => {
                                setShowManageModal(false);
                                handleSelectNotebook(subj.name);
                              }}
                              className="cursor-pointer"
                            >
                              <p
                                className="text-sm font-semibold truncate"
                                style={{ color: theme === 'dark' ? '#ffffff' : '#111111' }}
                              >
                                {subj.name}
                              </p>
                              <p className="text-xs" style={{ color: '#a1a1aa' }}>
                                {getNotebook(subj.name).entries.length} saved notes
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Active badge */}
                        {selectedSubject === subj.name && editingSubjectId !== subj.id && (
                          <span
                            className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full shrink-0"
                            style={{
                              background:
                                theme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)',
                              color: theme === 'dark' ? '#ffffff' : '#000000',
                            }}
                          >
                            Active
                          </span>
                        )}

                        {/* Actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          {editingSubjectId === subj.id ? (
                            <>
                              <button
                                onClick={() => handleConfirmRename(subj.id)}
                                className="p-1.5 rounded-full transition"
                                style={{
                                  background:
                                    theme === 'dark'
                                      ? 'rgba(255,255,255,0.12)'
                                      : 'rgba(0,0,0,0.06)',
                                  color: theme === 'dark' ? '#ffffff' : '#000000',
                                }}
                                title="Save rename"
                              >
                                <Check size={13} />
                              </button>
                              <button
                                onClick={() => setEditingSubjectId(null)}
                                className="p-1.5 rounded-lg transition hover:opacity-70"
                                style={{ color: '#a1a1aa' }}
                                title="Cancel"
                              >
                                <X size={13} />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => handleStartRename(subj)}
                                className="p-1.5 rounded-lg transition opacity-0 group-hover:opacity-100"
                                style={{ color: '#a1a1aa' }}
                                title="Rename notebook"
                              >
                                <Edit2 size={13} />
                              </button>
                              <DeleteButton
                                size="sm"
                                label="Delete"
                                title="Delete notebook"
                                className="opacity-0 group-hover:opacity-100 transition-opacity"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(subj.id);
                                }}
                              />
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Footer */}
                  <div
                    className="px-6 py-4 flex items-center justify-between"
                    style={{
                      borderTop:
                        theme === 'dark'
                          ? '1px solid rgba(255,255,255,0.07)'
                          : '1px solid rgba(0,0,0,0.06)',
                    }}
                  >
                    <button
                      onClick={() => {
                        setShowManageModal(false);
                        handleCreateNotebook();
                      }}
                      className="flex items-center gap-2 text-sm font-semibold transition hover:opacity-80"
                      style={{ color: theme === 'dark' ? '#ffffff' : '#000000' }}
                    >
                      <PlusCircle size={15} />
                      New Notebook
                    </button>
                    <button
                      onClick={() => {
                        setShowManageModal(false);
                        setEditingSubjectId(null);
                      }}
                      className="px-5 h-9 rounded-full border text-sm font-semibold transition hover:opacity-80"
                      style={{
                        borderColor:
                          theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)',
                        color: theme === 'dark' ? '#d4d4d8' : '#3f3f46',
                      }}
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Delete confirmation */}
            {confirmDeleteId && (
              <div
                className="fixed inset-0 z-[999] flex items-center justify-center w-screen h-screen px-4"
                style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(12px)' }}
              >
                <div
                  className="w-full max-w-sm rounded-2xl p-6 shadow-2xl"
                  style={{
                    background: theme === 'dark' ? '#303030' : '#ffffff',
                    border:
                      theme === 'dark'
                        ? '1px solid rgba(255,255,255,0.1)'
                        : '1px solid rgba(0,0,0,0.1)',
                    fontFamily: 'var(--font-inter), sans-serif',
                  }}
                >
                  {' '}
                  <div className="flex items-center gap-3 mb-3">
                    <div
                      className="h-10 w-10 rounded-2xl flex items-center justify-center"
                      style={{ background: 'rgba(239,68,68,0.12)' }}
                    >
                      <Trash2 size={18} style={{ color: '#ef4444' }} />
                    </div>
                    <div>
                      <p
                        className="font-bold text-sm"
                        style={{ color: theme === 'dark' ? '#ffffff' : '#111111' }}
                      >
                        Delete Notebook?
                      </p>
                      <p className="text-xs mt-0.5" style={{ color: '#a1a1aa' }}>
                        {subjects.find((s) => s.id === confirmDeleteId)?.name}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm mb-5" style={{ color: '#a1a1aa' }}>
                    All saved notes and personalization data for this notebook will be permanently
                    removed. This cannot be undone.
                  </p>
                  <div className="flex gap-3">
                    <button
                      onClick={() => setConfirmDeleteId(null)}
                      className="flex-1 h-10 rounded-xl border text-sm font-semibold transition hover:opacity-80"
                      style={{
                        borderColor:
                          theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)',
                        color: theme === 'dark' ? '#d4d4d8' : '#3f3f46',
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleDeleteSubject(confirmDeleteId)}
                      className="flex-1 h-10 rounded-xl text-sm font-bold transition"
                      style={{
                        background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                        color: '#ffffff',
                        boxShadow: '0 4px 16px rgba(239,68,68,0.3)',
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            )}

            {confirmClearChats && (
              <div
                className="fixed inset-0 z-[1000] flex h-screen w-screen items-center justify-center px-4"
                style={{ background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)' }}
                onClick={() => setConfirmClearChats(false)}
              >
                <div
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="clear-chats-title"
                  aria-describedby="clear-chats-description"
                  className="w-full max-w-sm rounded-2xl p-6 shadow-2xl"
                  style={{
                    background: theme === 'dark' ? '#303030' : '#ffffff',
                    border:
                      theme === 'dark'
                        ? '1px solid rgba(255,255,255,0.1)'
                        : '1px solid rgba(0,0,0,0.1)',
                    fontFamily: 'var(--font-inter), sans-serif',
                  }}
                  onClick={(event) => event.stopPropagation()}
                >
                  <div className="mb-3 flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-2xl"
                      style={{ background: 'rgba(239,68,68,0.12)' }}
                    >
                      <Trash2 size={18} style={{ color: '#ef4444' }} />
                    </div>
                    <p
                      id="clear-chats-title"
                      className="text-sm font-bold"
                      style={{ color: theme === 'dark' ? '#ffffff' : '#111111' }}
                    >
                      Clear all chats?
                    </p>
                  </div>
                  <p
                    id="clear-chats-description"
                    className="mb-5 text-sm"
                    style={{ color: '#a1a1aa' }}
                  >
                    Are you sure you want to delete all your chats? This action cannot be undone.
                  </p>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setConfirmClearChats(false)}
                      className="h-10 flex-1 rounded-xl border text-sm font-semibold transition hover:opacity-80"
                      style={{
                        borderColor:
                          theme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)',
                        color: theme === 'dark' ? '#d4d4d8' : '#3f3f46',
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearChatHistory();
                        setPinnedChatIds([]);
                        localStorage.removeItem('nk-pinned-chat-ids');
                        setOpenChatMenuId(null);
                        setConfirmClearChats(false);
                      }}
                      className="h-10 flex-1 rounded-xl text-sm font-bold text-white transition hover:brightness-95"
                      style={{
                        background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                        boxShadow: '0 4px 16px rgba(239,68,68,0.3)',
                      }}
                    >
                      Delete all chats
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>,
          document.body
        )}

      {/* In-chat search command palette (Cmd/Ctrl+K or Search button) */}
      <ChatSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={(chat, messages) => {
          // Resume the selected session in /ai-topper-chat (if mounted).
          setSearchOpen(false);
          window.dispatchEvent(
            new CustomEvent('nk-chat-load', {
              detail: {
                id: chat.id,
                title: chat.title,
                subject: chat.subject,
                unit: chat.unit,
                mode: chat.mode,
                messages,
              },
            })
          );
        }}
      />
    </>
  );
}
