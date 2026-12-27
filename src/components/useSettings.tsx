'use client';
import { readOpenRouterKey } from '@/lib/openRouterMessage';

import React, { useState, useEffect } from 'react';
import {
  Cog6ToothIcon as Settings,
  Squares2X2Icon as LayoutGrid,
  WalletIcon as Wallet,
  ShieldCheckIcon as ShieldCheck,
  KeyIcon as Key,
  ChatBubbleLeftRightIcon as MessageSquare,
  ComputerDesktopIcon as Monitor,
  LockClosedIcon as Lock,
  QuestionMarkCircleIcon as HelpCircle,
  DocumentTextIcon as FileText,
  AcademicCapIcon as Compass,
  BookOpenIcon as BookOpen,
  ComputerDesktopIcon as Laptop,
  DevicePhoneMobileIcon as Smartphone,
  SparklesIcon as Sparkles,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { applyTheme } from '@/lib/theme';
import { fetchOpenRouterKeyInfo, type OpenRouterKeyInfo } from '@/lib/openrouter';
import {
  getGuestCredits,
  getUserTokens,
  getWalletBalance,
  getAutoRechargeEnabled,
} from '@/lib/credits';
import { getNotebook, getSubjects, Subject, NotebookEntry } from '@/lib/notebook';
import { clearGuestModeEnabled } from '@/lib/guest-mode';
import { createClient } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';

type SettingsTab =
  | 'general'
  | 'connectors'
  | 'wallet'
  | 'secure_store'
  | 'permissions'
  | 'messaging'
  | 'devices'
  | 'data_controls'
  | 'help'
  | 'legal'
  | 'context'
  | 'capabilities'
  | 'notebook';

export interface SettingsPageProps {
  onBack: () => void;
}

export function useSettings({ onBack }: SettingsPageProps) {
  const router = useRouter();
  const [, setTheme] = useState<'light' | 'dark'>('light');
  const [mode, setMode] = useState<'light' | 'dark' | 'system'>('light');
  const [selectedLanguage, setSelectedLanguage] = useState('English');
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [settingsSearch, setSettingsSearch] = useState('');

  // Existing e-Mate states preserved
  const [subjects, setSubjects] = useState<Subject[]>(() => getSubjects());
  const [selectedSubject, setSelectedSubject] = useState('');
  const [, setSelectedUnit] = useState('');
  const [notebookNotes, setNotebookNotes] = useState<NotebookEntry[]>([]);

  const [isGuest, setIsGuest] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [profileName, setProfileName] = useState('Account');
  const [profileSubtitle, setProfileSubtitle] = useState('Password, security, personal details');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [, setUserEmail] = useState('');
  const [, setProfileLoading] = useState(true);
  const [remainingCredits, setRemainingCredits] = useState(50);
  const [openRouterKey, setOpenRouterKey] = useState('');
  const [openRouterKeyInfo, setOpenRouterKeyInfo] = useState<OpenRouterKeyInfo | null>(null);
  const [userTokens, setUserTokensState] = useState(1_000_000_000);
  const [walletBalance, setWalletBalanceState] = useState(100.0);
  const [autoRecharge, setAutoRechargeState] = useState(false); // Default OFF per user request

  const [manualKeyInput, setManualKeyInput] = useState('');
  const [isConnectingOpenRouter, setIsConnectingOpenRouter] = useState(false);

  const deviceProfile = React.useMemo(() => {
    if (typeof navigator === 'undefined') {
      return {
        label: 'Current Device',
        subtitle: 'Browser · Unknown OS · Active Now',
        icon: Laptop,
        kind: 'desktop' as const,
      };
    }

    const ua = navigator.userAgent;
    const platform = navigator.platform || 'Unknown';
    const maxTouch = navigator.maxTouchPoints || 0;
    const isMobileDevice = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || maxTouch > 1;
    const isMac = /Mac/i.test(ua) || platform === 'MacIntel';
    const isWindows = /Windows/i.test(ua);
    const isAndroid = /Android/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouch > 1);
    const isLinux = /Linux/i.test(ua);

    let osName = 'Unknown OS';
    if (isMac) osName = 'macOS';
    else if (isWindows) osName = 'Windows';
    else if (isIOS) osName = 'iOS';
    else if (isAndroid) osName = 'Android';
    else if (isLinux) osName = 'Linux';

    let browserName = 'Browser';
    if (/EdgA?\//i.test(ua) || /EdgiOS\//i.test(ua)) browserName = 'Edge';
    else if (/OPR\//i.test(ua)) browserName = 'Opera';
    else if (/Chrome\//i.test(ua)) browserName = 'Chrome';
    else if (/Firefox\//i.test(ua)) browserName = 'Firefox';
    else if (/Safari\//i.test(ua)) browserName = 'Safari';

    let label = 'Current Device';
    let kind: 'desktop' | 'mobile' = 'desktop';
    if (isMobileDevice) {
      kind = 'mobile';
      if (isIOS) label = 'Current iPhone/iPad';
      else if (isAndroid) label = 'Current Android Device';
      else label = 'Current Mobile Device';
    } else if (isMac) {
      label = 'Current Mac Workstation';
    } else if (isWindows) {
      label = 'Current Windows PC';
    } else if (isLinux) {
      label = 'Current Linux Device';
    }

    return {
      label,
      subtitle: `${browserName} · ${osName} · Active Now`,
      icon: isMobileDevice ? Smartphone : Laptop,
      kind,
    };
  }, []);

  const handleOAuthConnect = () => {
    const w = 600,
      h = 700;
    const left = window.screenX + (window.outerWidth - w) / 2;
    const top = window.screenY + (window.outerHeight - h) / 2;
    window.open(
      '/api/auth/openrouter/connect',
      'OpenRouter Auth',
      `width=${w},height=${h},left=${left},top=${top},toolbar=no,menubar=no`
    );
    setIsConnectingOpenRouter(true);
  };

  const handleSaveManualKey = React.useCallback(
    (keyToSave?: string) => {
      const k = (keyToSave ?? manualKeyInput).trim();
      if (!k) {
        toast.error('Please enter an API key');
        return;
      }
      localStorage.setItem('user_openrouter_key', k);
      const maxAge = 60 * 60 * 24 * 30; // 30 days
      const secure =
        typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `user_openrouter_key=${encodeURIComponent(k)}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
      setOpenRouterKey(k);
      setManualKeyInput('');
      toast.success('OpenRouter API key saved successfully!');
      fetchOpenRouterKeyInfo(k).then((info) => {
        if (info) setOpenRouterKeyInfo(info);
      });
    },
    [manualKeyInput]
  );

  useEffect(() => {
    const handleMsg = (e: MessageEvent) => {
      const key = readOpenRouterKey(e, window.location.origin);
      if (key) {
        handleSaveManualKey(key);
        setIsConnectingOpenRouter(false);
      }
    };
    const handleOpenModal = () => {
      handleOAuthConnect();
    };
    window.addEventListener('message', handleMsg);
    window.addEventListener('nk-open-openrouter-modal', handleOpenModal);
    return () => {
      window.removeEventListener('message', handleMsg);
      window.removeEventListener('nk-open-openrouter-modal', handleOpenModal);
    };
  }, [handleSaveManualKey]);

  // Sync real OpenRouter key, trial credits, tokens, and wallet balance
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const key = localStorage.getItem('user_openrouter_key') || '';
      setRemainingCredits(getGuestCredits());
      setOpenRouterKey(key);
      setUserTokensState(getUserTokens());
      setWalletBalanceState(getWalletBalance());
      setAutoRechargeState(getAutoRechargeEnabled());

      if (key) {
        fetchOpenRouterKeyInfo(key).then((info) => {
          if (info) setOpenRouterKeyInfo(info);
        });
      }
    }
  }, []);

  // Connectors state
  const connectors = [
    {
      id: 'openrouter',
      name: 'OpenRouter AI Models',
      status: openRouterKey ? 'Connected (API Key Active)' : 'Not Connected',
      desc: 'Access 200+ LLMs & vision models',
    },
    {
      id: 'supabase',
      name: 'Supabase Vector DB',
      status: 'Connected',
      desc: 'Cloud embeddings & document search',
    },
    {
      id: 'google',
      name: 'Google Search API',
      status: 'Connected',
      desc: 'Live web citations & real-time grounding',
    },
  ];

  useEffect(() => {
    const saved = localStorage.getItem('nk-theme') as 'light' | 'dark' | null;
    const t = saved || 'light';
    setTheme(t);
    setMode(t);
    setSelectedSubject(localStorage.getItem('nk-subject') || '');
    setSelectedUnit(localStorage.getItem('nk-unit') || '');
    const savedLang = localStorage.getItem('nk-language');
    if (savedLang) setSelectedLanguage(savedLang);

    const updateTheme = () => {
      const t2 = (localStorage.getItem('nk-theme') as 'light' | 'dark') || 'light';
      setTheme(t2);
      setMode(t2);
    };
    window.addEventListener('storage', updateTheme);
    return () => window.removeEventListener('storage', updateTheme);
  }, []);

  useEffect(() => {
    const handleSubjectsChanged = () => setSubjects(getSubjects());
    window.addEventListener('nk-subjects-changed', handleSubjectsChanged);
    return () => window.removeEventListener('nk-subjects-changed', handleSubjectsChanged);
  }, []);

  useEffect(() => {
    if (activeTab === 'notebook' && selectedSubject) {
      setNotebookNotes(getNotebook(selectedSubject).entries);
    }
  }, [activeTab, selectedSubject]);

  useEffect(() => {
    const sync = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        setUserId(user.id);
        const fullName =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split('@')[0] ||
          'User Account';
        const displayName = String(fullName).trim() || 'User Account';
        const avatar = user.user_metadata?.avatar_url || user.user_metadata?.picture || '';
        setIsGuest(false);
        setProfileName(displayName);
        setUserEmail(user.email || '');
        setProfileSubtitle(
          user.email
            ? `${user.email} · Password & Security`
            : 'Password, security, personal details'
        );
        setAvatarUrl(avatar);
        setUserTokensState(getUserTokens(false));
        setWalletBalanceState(getWalletBalance(false));
        setProfileLoading(false);
        return;
      }
      setUserId(null);
      setIsGuest(true);
      setProfileName('Guest');
      setProfileSubtitle('Guest mode · Search & Study');
      setUserTokensState(getUserTokens(true));
      setWalletBalanceState(getWalletBalance(true));
      setProfileLoading(false);
    };
    sync();
  }, []);

  const handleSignOut = async () => {
    clearGuestModeEnabled();
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/sign-up-login-screen');
  };

  const handleThemeChange = (newMode: 'light' | 'dark' | 'system') => {
    setMode(newMode);
    let targetTheme: 'light' | 'dark' = 'light';
    if (newMode === 'system') {
      targetTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } else {
      targetTheme = newMode;
    }
    setTheme(targetTheme);
    localStorage.setItem('nk-theme', targetTheme);
    applyTheme(targetTheme);
    window.dispatchEvent(new Event('storage'));
  };

  const NAV_ITEMS: { id: SettingsTab; label: string; icon: React.ElementType }[] = [
    { id: 'general', label: 'General', icon: Settings },
    { id: 'connectors', label: 'Connectors', icon: LayoutGrid },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
    { id: 'secure_store', label: 'Secure store', icon: ShieldCheck },
    { id: 'permissions', label: 'Permissions', icon: Key },
    { id: 'capabilities', label: 'Capabilities', icon: Sparkles },
    { id: 'messaging', label: 'Messaging channels', icon: MessageSquare },
    { id: 'devices', label: 'Devices', icon: Monitor },
    { id: 'data_controls', label: 'Data controls', icon: Lock },
    { id: 'help', label: 'Help & support', icon: HelpCircle },
    { id: 'legal', label: 'Legal info', icon: FileText },
    { id: 'context', label: 'Study Context', icon: Compass },
    { id: 'notebook', label: 'My Notebook', icon: BookOpen },
  ];
  const filteredNavItems = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(settingsSearch.trim().toLowerCase())
  );
  const TAB_DESCRIPTIONS: Record<SettingsTab, string> = {
    general: 'Manage your account, usage, and appearance.',
    connectors: 'Connect the services that power your AI workspace.',
    wallet: 'Review your balance and manage how credits are used.',
    secure_store: 'Manage API keys and credentials connected to e-Mate.',
    permissions: 'Review access granted to workspace features.',
    messaging: 'Manage the channels available for e-Mate updates.',
    devices: 'See the device currently signed in to your account.',
    data_controls: 'Export or clear data saved in this workspace.',
    help: 'Get in touch with the e-Mate support team.',
    legal: 'View product, privacy, and service information.',
    context: 'Choose the subject e-Mate should use for study answers.',
    capabilities: 'Choose which AI skills are available for your requests.',
    notebook: 'Review notes saved from your study sessions.',
  };

  return {
    onBack,
    router,
    mode,
    selectedLanguage,
    setSelectedLanguage,
    showLanguageMenu,
    setShowLanguageMenu,
    activeTab,
    setActiveTab,
    settingsSearch,
    setSettingsSearch,
    subjects,
    selectedSubject,
    setSelectedSubject,
    setSelectedUnit,
    notebookNotes,
    setNotebookNotes,
    isGuest,
    userId,
    profileName,
    profileSubtitle,
    avatarUrl,
    remainingCredits,
    openRouterKey,
    setOpenRouterKey,
    openRouterKeyInfo,
    setOpenRouterKeyInfo,
    userTokens,
    walletBalance,
    setWalletBalanceState,
    autoRecharge,
    setAutoRechargeState,
    manualKeyInput,
    setManualKeyInput,
    isConnectingOpenRouter,
    deviceProfile,
    handleOAuthConnect,
    handleSaveManualKey,
    connectors,
    handleSignOut,
    handleThemeChange,
    NAV_ITEMS,
    filteredNavItems,
    TAB_DESCRIPTIONS,
  };
}
