'use client';
import { postAdminAction } from './DashboardPanels';
import { formatRelTime, fmtNum } from './DashboardPanels';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ALL_FREE_MODELS, type AIModelDefinition } from '@/lib/modelConfig';

// ─── Types ────────────────────────────────────────────────────────────────────

type Metrics = {
  totalUsers: number;
  totalChatSessions: number;
  totalNotebooks: number;
  activeUsers: number;
  guestUsers: number;
  referrals: number;
  healthIssues: number;
};

type ActivityRow = {
  id: string;
  type: string;
  user: string;
  description: string;
  time: string;
};

type UserRow = {
  id: string;
  email?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
  created_at?: string | null;
  last_sign_in_at?: string | null;
  updated_at?: string | null;
  provider?: string | null;
};

type CreditRow = {
  id: string;
  email: string;
  name: string;
  plan: string;
  lastActive: string;
  status: string;
};

type HealthRow = {
  id: string;
  name: string;
  status: 'healthy' | 'warning' | 'critical';
  detail: string;
  value: string;
};

type FeatureFlag = {
  id: string;
  label: string;
  enabled: boolean;
  description: string;
  updatedAt: string;
};

export type AdminSection =
  | 'downloads'
  | 'overview'
  | 'activity'
  | 'users'
  | 'system-health'
  | 'model-routing'
  | 'feature-controls';

export const SECTION_DETAILS: Record<AdminSection, { title: string; description: string }> = {
  downloads: {
    title: 'Download Manager',
    description: 'Manage desktop and mobile releases, distribution links and request traffic.',
  },
  overview: {
    title: 'Operations overview',
    description: 'Monitor usage, system health, and AI configuration.',
  },
  activity: {
    title: 'Activity log',
    description: 'Review recent chat and notebook activity across the workspace.',
  },
  users: {
    title: 'User management',
    description: 'Review registered accounts, profile details, and recent activity.',
  },
  'system-health': {
    title: 'System health',
    description: 'Inspect service connectivity, latency, and operational readiness.',
  },
  'model-routing': {
    title: 'Model routing',
    description: 'Choose the default AI engine and control which models are available.',
  },
  'feature-controls': {
    title: 'Feature controls',
    description: 'Manage maintenance, referrals, model selection, and experimental features.',
  },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function useAdminDashboard({ section = 'overview' }: { section?: AdminSection }) {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [credits, setCredits] = useState<CreditRow[]>([]);
  const [health, setHealth] = useState<HealthRow[]>([]);
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [modelConfig, setModelConfig] = useState<{
    activeEngineForEmate: string;
    enabledModelIds: string[];
    modelSelectorEnabled: boolean;
  }>({
    activeEngineForEmate: 'google/gemini-2.0-flash:free',
    enabledModelIds: [],
    modelSelectorEnabled: true,
  });
  const [availableModels, setAvailableModels] = useState<AIModelDefinition[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modelFeedback, setModelFeedback] = useState<string | null>(null);
  const [mode, setMode] = useState<string>('');
  const [settingsStorageAvailable, setSettingsStorageAvailable] = useState(false);
  const [settingsStorageError, setSettingsStorageError] = useState<string | null>(null);
  const [userDataWarning, setUserDataWarning] = useState<string | null>(null);
  const [savingFlagId, setSavingFlagId] = useState<string | null>(null);
  const [savingModelId, setSavingModelId] = useState<string | null>(null);
  const [savingEngine, setSavingEngine] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Data fetching ──────────────────────────────────────────────────────────

  const fetchAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError(null);

    try {
      const safeJson = async (res: Response | null) => {
        if (!res) throw new Error('Unable to reach the admin API. Check the server connection.');
        const data = await res.json().catch(() => null);
        if (!res.ok || data?.ok === false) {
          throw new Error(data?.error || `Admin API returned ${res.status}.`);
        }
        return data;
      };

      const [overviewRes, usersRes, activityRes, creditsRes, healthRes, flagsRes, modelConfigRes] =
        await Promise.all([
          fetch('/api/admin?action=overview').catch(() => null),
          fetch('/api/admin?action=users').catch(() => null),
          fetch('/api/admin?action=activity').catch(() => null),
          fetch('/api/admin?action=credits').catch(() => null),
          fetch('/api/admin?action=health').catch(() => null),
          fetch('/api/admin?action=flags').catch(() => null),
          fetch('/api/admin?action=model-config').catch(() => null),
        ]);

      const [
        overviewData,
        usersData,
        activityData,
        creditsData,
        healthData,
        flagsData,
        modelConfigData,
      ] = await Promise.all([
        safeJson(overviewRes),
        safeJson(usersRes),
        safeJson(activityRes),
        safeJson(creditsRes),
        safeJson(healthRes),
        safeJson(flagsRes),
        safeJson(modelConfigRes),
      ]);

      if (!overviewData) {
        throw new Error('Failed to connect to admin API. Make sure the dev server is running.');
      }

      setMetrics(overviewData.metrics ?? null);
      setMode(overviewData.mode ?? '');
      setUsers(usersData?.users ?? []);
      setUserDataWarning(usersData?.warning || overviewData?.warning || null);
      setActivity(activityData?.activity ?? []);
      setCredits(creditsData?.credits ?? []);
      setHealth(healthData?.health ?? []);
      setFlags(flagsData?.flags ?? []);
      const storageAvailable = Boolean(
        flagsData?.storageAvailable && modelConfigData?.storageAvailable
      );
      setSettingsStorageAvailable(storageAvailable);
      setSettingsStorageError(
        storageAvailable
          ? null
          : flagsData?.storageError ||
              modelConfigData?.storageError ||
              'Admin settings storage is unavailable.'
      );
      if (modelConfigData?.config) setModelConfig(modelConfigData.config);
      if (modelConfigData?.allModels) setAvailableModels(modelConfigData.allModels);
      setLastRefreshed(new Date().toISOString());
    } catch (err) {
      setError(err?.message ?? 'Unable to fetch admin data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial load + auto-refresh every 30 seconds
  useEffect(() => {
    if (section === 'downloads') {
      setLoading(false);
      return;
    }
    fetchAll(false);
    timerRef.current = setInterval(() => fetchAll(true), 30_000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [fetchAll, section]);

  // ── Actions ────────────────────────────────────────────────────────────────

  const toggleFlag = async (flagId: string, enabled: boolean) => {
    if (!settingsStorageAvailable || savingFlagId) return;
    setSavingFlagId(flagId);
    setError(null);
    try {
      const data = await postAdminAction({ action: 'toggle-flag', flagId, enabled });
      setFlags((cur) =>
        cur.map((f) =>
          f.id === flagId ? { ...f, enabled: data.flag.enabled, updatedAt: data.flag.updatedAt } : f
        )
      );
      if (flagId === 'openrouterModelSelector') {
        setModelConfig((current) => ({ ...current, modelSelectorEnabled: data.flag.enabled }));
      }
      setModelFeedback(`${data.flag.label} ${enabled ? 'enabled' : 'disabled'}`);
      window.setTimeout(() => setModelFeedback(null), 3000);
    } catch (err) {
      setError(err?.message ?? 'Unable to update feature flag');
    } finally {
      setSavingFlagId(null);
    }
  };

  const switchActiveEngine = async (engineId: string) => {
    if (!settingsStorageAvailable || savingEngine) return;
    setSavingEngine(true);
    setError(null);
    try {
      const data = await postAdminAction({ action: 'switch-active-model', modelId: engineId });
      if (data.config)
        setModelConfig((current) => ({
          ...current,
          activeEngineForEmate: data.config.activeEngineForEmate,
        }));
      setModelFeedback(`e-Mate engine switched to ${engineId}`);
      window.setTimeout(() => setModelFeedback(null), 3500);
    } catch (err) {
      setError(err?.message ?? 'Failed to switch engine');
    } finally {
      setSavingEngine(false);
    }
  };

  const toggleModelPermitted = async (modelId: string, enabled: boolean) => {
    if (!settingsStorageAvailable || savingModelId) return;
    setSavingModelId(modelId);
    setError(null);
    const nextList = enabled
      ? [...new Set([...modelConfig.enabledModelIds, modelId])]
      : modelConfig.enabledModelIds.filter((id) => id !== modelId);
    try {
      const data = await postAdminAction({
        action: 'update-model-config',
        config: { enabledModelIds: nextList },
      });
      if (data.config) setModelConfig(data.config);
      setModelFeedback(`${modelId} ${enabled ? 'enabled' : 'hidden'}`);
      window.setTimeout(() => setModelFeedback(null), 3000);
    } catch (err) {
      setError(err?.message ?? 'Failed to update model');
    } finally {
      setSavingModelId(null);
    }
  };

  const toggleModelSelectorVisibility = (enabled: boolean) =>
    toggleFlag('openrouterModelSelector', enabled);

  const enabledModels = modelConfig.enabledModelIds.length
    ? modelConfig.enabledModelIds.length
    : availableModels.length || ALL_FREE_MODELS.length;
  const healthyServices = health.filter((item) => item.status === 'healthy').length;
  const attentionServices = health.length - healthyServices;
  const enabledFlags = flags.filter((flag) => flag.enabled).length;
  const summaryBySection: Partial<
    Record<AdminSection, Array<{ label: string; value: string | number; note: string }>>
  > = {
    activity: [
      {
        label: 'Recent events',
        value: activity.length,
        note: 'Events in the latest activity feed',
      },
      {
        label: 'Chat sessions',
        value: activity.filter((item) => item.type === 'chat').length,
        note: 'Recent chat activity',
      },
      {
        label: 'Notebook updates',
        value: activity.filter((item) => item.type === 'notebook').length,
        note: 'Recent notebook activity',
      },
      {
        label: 'Latest event',
        value: activity[0] ? formatRelTime(activity[0].time) : '—',
        note: 'Most recent recorded event',
      },
    ],
    users: [
      {
        label: 'Total users',
        value: fmtNum(metrics?.totalUsers ?? 0),
        note: 'Registered profiles',
      },
      {
        label: 'Active users',
        value: fmtNum(metrics?.activeUsers ?? 0),
        note: 'Profiles updated in the last 30 days',
      },
      { label: 'Profiles shown', value: users.length, note: 'Latest registered users loaded' },
      { label: 'Account records', value: credits.length, note: 'Recent account activity loaded' },
    ],
    'system-health': [
      { label: 'Services checked', value: health.length, note: 'Configured dependency checks' },
      { label: 'Healthy', value: healthyServices, note: 'Services responding normally' },
      { label: 'Needs attention', value: attentionServices, note: 'Warnings or failed checks' },
      {
        label: 'Last check',
        value: lastRefreshed ? formatRelTime(lastRefreshed) : '—',
        note: 'Dashboard health refresh',
      },
    ],
    'model-routing': [
      {
        label: 'Models available',
        value: availableModels.length || ALL_FREE_MODELS.length,
        note: 'Curated free model catalog',
      },
      { label: 'Models enabled', value: enabledModels, note: 'Visible in the user model picker' },
      {
        label: 'User model picker',
        value: modelConfig.modelSelectorEnabled ? 'Enabled' : 'Disabled',
        note: 'Composer model selection',
      },
      {
        label: 'Default engine',
        value:
          modelConfig.activeEngineForEmate.split('/').pop() || modelConfig.activeEngineForEmate,
        note: 'Engine behind e-Mate',
      },
    ],
    'feature-controls': [
      {
        label: 'Features enabled',
        value: enabledFlags,
        note: `Of ${flags.length} configured controls`,
      },
      {
        label: 'Features disabled',
        value: flags.length - enabledFlags,
        note: 'Currently switched off',
      },
      {
        label: 'Settings storage',
        value: settingsStorageAvailable ? 'Connected' : 'Read-only',
        note: 'Persistent configuration status',
      },
      {
        label: 'Last refreshed',
        value: lastRefreshed ? formatRelTime(lastRefreshed) : '—',
        note: 'Current feature flag snapshot',
      },
    ],
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  return {
    section,
    metrics,
    users,
    activity,
    credits,
    health,
    flags,
    modelConfig,
    availableModels,
    loading,
    refreshing,
    lastRefreshed,
    error,
    modelFeedback,
    mode,
    settingsStorageAvailable,
    settingsStorageError,
    userDataWarning,
    savingFlagId,
    savingModelId,
    savingEngine,
    fetchAll,
    toggleFlag,
    switchActiveEngine,
    toggleModelPermitted,
    toggleModelSelectorVisibility,
    summaryBySection,
  };
}
