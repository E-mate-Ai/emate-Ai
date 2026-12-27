'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { clearGuestModeEnabled } from '@/lib/guest-mode';
import { applyTheme } from '@/lib/theme';
import {
  getSubjects,
  addSubject,
  deleteSubject,
  renameSubject,
  appendToNotebook,
  Subject,
} from '@/lib/notebook';
import {
  getChatHistory,
  getChatTranscript,
  deleteChatSession,
  formatChatTime,
  type ChatHistoryItem,
} from '@/lib/chatHistory';
import dynamic from 'next/dynamic';
import { getLibraryItems, type LibraryItem } from '@/lib/library';
import { Trash2, MoreHorizontal, Pin, NotebookText } from 'lucide-react';
import { toast } from 'sonner';

export const ChatSearchModal = dynamic(() => import('./ChatSearchModal'), { ssr: false });

// Data now fetched dynamically from localStorage

export interface SidebarProps {
  onToggle?: () => void;
  width?: number;
  onOpenSettings?: () => void;
  onOpenNotebook?: (subjectName: string) => void;
}

export function useSidebar({
  onToggle,
  width = 248,
  onOpenSettings,
  onOpenNotebook,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isGuest, setIsGuest] = useState(false);
  const [profileName, setProfileName] = useState('Guest');
  const [profileSubtitle, setProfileSubtitle] = useState('Guest mode');
  const [avatarLabel, setAvatarLabel] = useState('G');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [profileLoading, setProfileLoading] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [selectedSubject, setSelectedSubject] = useState('');
  const [, setSelectedUnit] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [, setNewSubjectIcon] = useState('book');
  const [newSubjectType, setNewSubjectType] = useState('');
  const [portalMounted, setPortalMounted] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([]);

  useEffect(() => {
    setPortalMounted(true);
    setLibraryItems(getLibraryItems());

    const handleLibraryChange = () => setLibraryItems(getLibraryItems());
    window.addEventListener('nk-library-change', handleLibraryChange);
    return () => window.removeEventListener('nk-library-change', handleLibraryChange);
  }, []);

  // Global Cmd/Ctrl+K shortcut to open chat search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setSubjects(getSubjects());
    const handleSubjectsChanged = () => {
      setSubjects(getSubjects());
    };
    const syncSelectedSubject = () => {
      const saved = localStorage.getItem('nk-subject') || '';
      setSelectedSubject(saved);
    };
    syncSelectedSubject();
    window.addEventListener('nk-subjects-changed', handleSubjectsChanged);
    window.addEventListener('nk-context-change', syncSelectedSubject);
    return () => {
      window.removeEventListener('nk-subjects-changed', handleSubjectsChanged);
      window.removeEventListener('nk-context-change', syncSelectedSubject);
    };
  }, []);

  // Allow any component to open the Create Notebook modal via a custom event.
  useEffect(() => {
    const handleOpenCreate = () => handleCreateNotebook();
    window.addEventListener('nk-create-notebook', handleOpenCreate);
    return () => window.removeEventListener('nk-create-notebook', handleOpenCreate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Real-time chat history sync ────────────────────────────────────────
  const [chatHistory, setChatHistory] = useState<ChatHistoryItem[]>([]);
  const [pinnedChatIds, setPinnedChatIds] = useState<string[]>([]);
  const [openChatMenuId, setOpenChatMenuId] = useState<string | null>(null);

  useEffect(() => {
    setChatHistory(getChatHistory());
    const readPinnedChats = () => {
      try {
        const saved = JSON.parse(localStorage.getItem('nk-pinned-chat-ids') || '[]');
        setPinnedChatIds(
          Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
        );
      } catch {
        setPinnedChatIds([]);
      }
    };
    readPinnedChats();
    const handleHistoryChange = () => {
      setChatHistory(getChatHistory());
      readPinnedChats();
    };
    window.addEventListener('nk-chat-history-change', handleHistoryChange);
    // Also sync when another tab writes to localStorage
    window.addEventListener('storage', handleHistoryChange);

    // On mount, fetch remote sessions for authenticated users to supplement
    // the local cache — ensures history shows on fresh browsers.
    import('@/lib/supabase/notebookAndHistory')
      .then(({ fetchChatSessions }) =>
        fetchChatSessions().then((remote) => {
          if (remote.length > 0) {
            import('@/lib/chatHistory').then(({ mergeRemoteHistory }) => {
              mergeRemoteHistory(remote);
              // mergeRemoteHistory dispatches nk-chat-history-change,
              // which triggers handleHistoryChange above.
            });
          }
        })
      )
      .catch(() => {});

    return () => {
      window.removeEventListener('nk-chat-history-change', handleHistoryChange);
      window.removeEventListener('storage', handleHistoryChange);
    };
  }, []);

  const togglePinnedChat = (chatId: string) => {
    const next = pinnedChatIds.includes(chatId)
      ? pinnedChatIds.filter((id) => id !== chatId)
      : [chatId, ...pinnedChatIds];
    setPinnedChatIds(next);
    localStorage.setItem('nk-pinned-chat-ids', JSON.stringify(next));
    setOpenChatMenuId(null);
    toast.success(next.includes(chatId) ? 'Chat pinned' : 'Chat unpinned');
  };

  const saveChatToNotebook = async (chat: ChatHistoryItem) => {
    try {
      const subject = chat.subject?.trim() || selectedSubject || 'Saved Chats';
      if (!getSubjects().some((item) => item.name.toLowerCase() === subject.toLowerCase())) {
        await addSubject(subject);
      }
      const transcript = getChatTranscript(chat.id);
      const conversation = transcript
        .map((message) => {
          const text = [message.content, message.generatedDoc?.content]
            .filter((value): value is string => Boolean(value?.trim()))
            .join('\n\n');
          return text ? `${message.role === 'user' ? 'You' : 'e-Mate'}: ${text}` : '';
        })
        .filter(Boolean)
        .join('\n\n');
      await appendToNotebook(
        subject,
        `Chat: ${chat.title}\n\n${conversation || 'No text transcript is available.'}`
      );
      handleSelectNotebook(subject);
      setOpenChatMenuId(null);
      toast.success('Chat added to notebook');
      onOpenNotebook?.(subject);
    } catch {
      toast.error('Could not add this chat to the notebook. Please try again.');
    }
  };

  const sortedChatHistory = [...chatHistory].sort(
    (a, b) => Number(pinnedChatIds.includes(b.id)) - Number(pinnedChatIds.includes(a.id))
  );
  const pinnedChats = sortedChatHistory.filter((chat) => pinnedChatIds.includes(chat.id));
  const recentChats = sortedChatHistory.filter((chat) => !pinnedChatIds.includes(chat.id));

  const renderChatRow = (chat: ChatHistoryItem) => (
    <div
      key={chat.id}
      onClick={() => {
        setOpenChatMenuId(null);
        const messages = getChatTranscript(chat.id);
        router.push(`/ai-topper-chat?chatId=${chat.id}`);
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
      className="group relative w-full cursor-pointer rounded-lg px-3 py-1.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-zinc-800/40"
      style={{ background: 'transparent' }}
    >
      <div className="flex items-center justify-between gap-2 pr-8">
        <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-zinc-400">
          {pinnedChatIds.includes(chat.id) && (
            <Pin size={11} className="shrink-0 text-blue-500" aria-label="Pinned" />
          )}
          <span className="truncate">{chat.title}</span>
        </span>
        <span className="shrink-0 text-[9px] text-gray-400 dark:text-zinc-650">
          {formatChatTime(chat.timestamp)}
        </span>
      </div>
      <button
        type="button"
        title="Chat options"
        aria-label={`Options for ${chat.title}`}
        aria-haspopup="menu"
        aria-expanded={openChatMenuId === chat.id}
        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 opacity-0 transition-opacity hover:bg-slate-200 hover:text-gray-800 focus:opacity-100 group-hover:opacity-100 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
        onClick={(event) => {
          event.stopPropagation();
          setOpenChatMenuId((openId) => (openId === chat.id ? null : chat.id));
        }}
      >
        <MoreHorizontal size={17} />
      </button>
      {openChatMenuId === chat.id && (
        <div
          role="menu"
          aria-label={`Options for ${chat.title}`}
          className="absolute right-2 bottom-8 z-50 w-44 overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            onClick={() => togglePinnedChat(chat.id)}
          >
            <Pin size={14} />
            {pinnedChatIds.includes(chat.id) ? 'Unpin chat' : 'Pin chat'}
          </button>
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            onClick={() => void saveChatToNotebook(chat)}
          >
            <NotebookText size={14} />
            Add to notebook
          </button>
          <button
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
            onClick={() => {
              deleteChatSession(chat.id);
              setOpenChatMenuId(null);
              const remainingPinned = pinnedChatIds.filter((id) => id !== chat.id);
              setPinnedChatIds(remainingPinned);
              localStorage.setItem('nk-pinned-chat-ids', JSON.stringify(remainingPinned));
            }}
          >
            <Trash2 size={14} />
            Delete chat
          </button>
        </div>
      )}
    </div>
  );

  const handleCreateNotebook = () => {
    setNewSubjectName('');
    setNewSubjectIcon('book');
    setNewSubjectType('');
    setShowCreateModal(true);
  };

  const handleConfirmCreate = async () => {
    const name = newSubjectName.trim();
    if (!name) return;
    await addSubject(name);
    handleSelectNotebook(name);
    setShowCreateModal(false);
  };

  // ── Manage Notebooks Modal ────────────────────────────────────────────────
  const [showManageModal, setShowManageModal] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editingSubjectName, setEditingSubjectName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearChats, setConfirmClearChats] = useState(false);

  const handleDeleteSubject = async (id: string) => {
    const updated = await deleteSubject(id);
    setConfirmDeleteId(null);
    // If active subject was deleted, switch to first remaining
    const deletedSubject = subjects.find((s) => s.id === id);
    if (deletedSubject && selectedSubject === deletedSubject.name) {
      const remaining = updated;
      if (remaining.length > 0) {
        handleSelectNotebook(remaining[0].name);
      }
    }
  };

  const handleStartRename = (subj: Subject) => {
    setEditingSubjectId(subj.id);
    setEditingSubjectName(subj.name);
  };

  const handleConfirmRename = async (id: string) => {
    const trimmed = editingSubjectName.trim();
    if (!trimmed) return;
    await renameSubject(id, trimmed);
    setEditingSubjectId(null);
  };

  useEffect(() => {
    const updateTheme = () => {
      const saved = localStorage.getItem('nk-theme') as 'light' | 'dark' | null;
      const t = saved || 'light';
      setTheme(t);
      applyTheme(t);
    };
    updateTheme();
    window.addEventListener('storage', updateTheme);
    return () => window.removeEventListener('storage', updateTheme);
  }, []);

  useEffect(() => {
    let authSubscription: { unsubscribe: () => void } | null = null;

    const syncProfileState = async () => {
      setProfileLoading(true);
      try {
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          // User is authenticated — ensure guest mode is cleared so they get full access!
          clearGuestModeEnabled();

          const fullName =
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            user.email?.split('@')[0] ||
            'User';
          const displayName = String(fullName).trim() || 'User';
          const avatar = user.user_metadata?.avatar_url || user.user_metadata?.picture || '';

          setIsGuest(false);
          setProfileName(displayName);
          setProfileSubtitle(user.email || 'Signed in');
          setAvatarLabel(displayName.charAt(0).toUpperCase());
          setAvatarUrl(avatar);
          setProfileLoading(false);
          return;
        }
      } catch (_) {
        /* Optional operation, continue on failure. */
      }

      setIsGuest(true);
      setAvatarUrl('');
      setProfileName('Guest');
      setProfileSubtitle('Guest mode');
      setAvatarLabel('G');
      setProfileLoading(false);
    };

    syncProfileState();

    import('@/lib/supabase/client')
      .then(({ createClient }) => {
        const supabase = createClient();
        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange(() => {
          syncProfileState();
        });
        authSubscription = subscription;
      })
      .catch(() => {});

    window.addEventListener('storage', syncProfileState);
    window.addEventListener('nk-guest-mode-change', syncProfileState);

    return () => {
      authSubscription?.unsubscribe();
      window.removeEventListener('storage', syncProfileState);
      window.removeEventListener('nk-guest-mode-change', syncProfileState);
    };
  }, []);

  const handleSignOut = async () => {
    clearGuestModeEnabled();
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch (_) {
      /* Optional operation, continue on failure. */
    }
    router.push('/sign-up-login-screen');
  };

  const handleSelectNotebook = (subjName: string) => {
    const subj = subjects.find((s) => s.name === subjName);
    const firstUnit = subj?.units?.[0]?.name ?? '';
    setSelectedSubject(subjName);
    if (firstUnit) setSelectedUnit(firstUnit);
    localStorage.setItem('nk-subject', subjName);
    if (firstUnit) localStorage.setItem('nk-unit', firstUnit);
    window.dispatchEvent(new Event('nk-context-change'));
  };

  const [, setIsGeneralWorkspaceActive] = useState(false);
  useEffect(() => {
    const handleSyncGeneralChat = () => {
      const active = localStorage.getItem('nk-general-chat-active') === 'true';
      setIsGeneralWorkspaceActive(active);
    };
    handleSyncGeneralChat();
    window.addEventListener('nk-general-chat-change', handleSyncGeneralChat);
    return () => {
      window.removeEventListener('nk-general-chat-change', handleSyncGeneralChat);
    };
  }, []);

  return {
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
  };
}
