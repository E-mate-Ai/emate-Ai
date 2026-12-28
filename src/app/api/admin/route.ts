import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { getFreeModels, enabledModels } from '@/lib/freeModelCatalog';
import {
  getAdminSettings,
  saveFeatureFlag,
  saveModelConfig,
  type FeatureFlagId,
} from '@/lib/adminSettings';

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

const ADMIN_API_KEY = (process.env.ADMIN_API_KEY || '').trim();

/** Build a Supabase client using the service role key (if available), else the anon/publishable key. */
function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const key = serviceKey || anonKey;
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function authorizeAdmin(request: Request) {
  const isDev = process.env.NODE_ENV !== 'production';

  // Keep local development convenient, but fail closed in production.
  if (isDev) {
    return { mode: 'dev' as const, db: getSupabaseClient() };
  }

  const headerKey = request.headers.get('x-admin-key');
  if (ADMIN_API_KEY && headerKey === ADMIN_API_KEY) {
    return { mode: 'api-key' as const, db: getSupabaseClient() };
  }
  if (ADMIN_EMAILS.length === 0) return null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) return null;

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user?.email) return null;

    if (!ADMIN_EMAILS.includes(user.email.toLowerCase())) return null;

    return { mode: 'session' as const, db: getSupabaseClient() };
  } catch {
    return null;
  }
}

/** Safely query count from a table. Returns 0 on error. */
async function getCount(db: ReturnType<typeof getSupabaseClient>, table: string): Promise<number> {
  if (!db) return 0;
  try {
    const { count, error } = await db.from(table).select('*', { count: 'exact', head: true });
    return error ? 0 : Number(count ?? 0);
  } catch {
    return 0;
  }
}

/** Safely query rows from a table. */
async function queryRows<T = Record<string, string>>(
  db: ReturnType<typeof getSupabaseClient>,
  table: string,
  select: string,
  options?: { orderBy?: string; limit?: number; eq?: [string, string] }
): Promise<T[]> {
  if (!db) return [];
  try {
    let q = db.from(table).select(select);
    if (options?.eq) q = q.eq(options.eq[0], options.eq[1]);
    if (options?.orderBy) q = q.order(options.orderBy, { ascending: false });
    if (options?.limit) q = q.limit(options.limit);
    const { data, error } = await q;
    return (error ? [] : (data ?? [])) as T[];
  } catch {
    return [];
  }
}

type MergedAdminUser = {
  id: string;
  email: string | null;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string | null;
  last_sign_in_at: string | null;
  updated_at: string | null;
  provider: string | null;
};

/**
 * Loads real registered users by merging Supabase Auth (auth.users via service role)
 * with public.profiles. Falls back to public.profiles if service role isn't configured.
 */
async function loadAllRegisteredUsers(db: ReturnType<typeof getSupabaseClient>): Promise<{
  users: MergedAdminUser[];
  totalUsers: number;
  activeUsers: number;
  source: 'auth+profiles' | 'profiles' | 'none';
  warning: string | null;
}> {
  if (!db) {
    return {
      users: [],
      totalUsers: 0,
      activeUsers: 0,
      source: 'none',
      warning: 'Supabase URL or key is not configured.',
    };
  }

  const hasServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;

  // 1. Load public.profiles (may be empty if RLS blocks anon key or trigger missed old rows)
  const profileMap = new Map<
    string,
    Pick<MergedAdminUser, 'id' | 'email' | 'full_name' | 'avatar_url' | 'created_at' | 'updated_at'>
  >();
  let profileError: string | null = null;
  try {
    const { data, error } = await db
      .from('profiles')
      .select('id, email, full_name, avatar_url, created_at, updated_at')
      .order('updated_at', { ascending: false })
      .limit(1000);
    if (error) {
      profileError = error.message;
      console.warn('[Admin API] profiles query failed:', error.message);
    } else {
      for (const row of data ?? []) {
        if (row?.id) profileMap.set(row.id, row);
      }
    }
  } catch (err) {
    profileError = err?.message || 'profiles query failed';
  }

  // 2. If service role is present, pull authoritative user list from Supabase Auth
  if (hasServiceRole) {
    const authUsers: import('@supabase/supabase-js').User[] = [];
    let authError: string | null = null;
    try {
      const perPage = 200;
      for (let page = 1; page <= 10; page++) {
        const { data, error } = await db.auth.admin.listUsers({ page, perPage });
        if (error) {
          authError = error.message;
          console.warn('[Admin API] auth.admin.listUsers failed:', error.message);
          break;
        }
        const batch = data?.users ?? [];
        authUsers.push(...batch);
        if (batch.length < perPage) break;
      }
    } catch (err) {
      authError = err?.message || 'auth.admin.listUsers exception';
    }

    if (authUsers.length > 0 || !authError) {
      const merged: MergedAdminUser[] = authUsers
        .filter((u) => !u.is_anonymous)
        .map((u) => {
          const profile = profileMap.get(u.id);
          const meta = (u.user_metadata || {}) as Record<string, unknown>;
          const lastActive =
            u.last_sign_in_at || profile?.updated_at || u.updated_at || u.created_at || null;
          return {
            id: u.id,
            email: u.email || profile?.email || null,
            full_name:
              profile?.full_name ||
              (typeof meta.full_name === 'string' ? meta.full_name : null) ||
              (typeof meta.name === 'string' ? meta.name : null) ||
              null,
            avatar_url:
              profile?.avatar_url ||
              (typeof meta.avatar_url === 'string' ? meta.avatar_url : null) ||
              (typeof meta.picture === 'string' ? meta.picture : null) ||
              null,
            created_at: u.created_at || profile?.created_at || null,
            last_sign_in_at: u.last_sign_in_at || null,
            updated_at: lastActive,
            provider: (u.app_metadata?.provider as string) || null,
          };
        });

      // Include any profile-only rows not returned above (defensive merge)
      const seenIds = new Set(merged.map((u) => u.id));
      for (const [id, p] of profileMap.entries()) {
        if (seenIds.has(id)) continue;
        merged.push({
          id,
          email: p.email || null,
          full_name: p.full_name || null,
          avatar_url: p.avatar_url || null,
          created_at: p.created_at || null,
          last_sign_in_at: null,
          updated_at: p.updated_at || p.created_at || null,
          provider: null,
        });
      }

      merged.sort((a, b) => {
        const ta = new Date(a.updated_at || a.created_at || 0).getTime();
        const tb = new Date(b.updated_at || b.created_at || 0).getTime();
        return tb - ta;
      });

      const activeUsers = merged.filter((u) => {
        const t = new Date(u.last_sign_in_at || u.updated_at || 0).getTime();
        return Number.isFinite(t) && t >= thirtyDaysAgoMs;
      }).length;

      return {
        users: merged,
        totalUsers: merged.length,
        activeUsers,
        source: 'auth+profiles',
        warning: null,
      };
    }
  }

  // 3. Fallback: profiles table only (warn if service role key is missing)
  const fallbackUsers: MergedAdminUser[] = Array.from(profileMap.values()).map((p) => ({
    id: p.id,
    email: p.email || null,
    full_name: p.full_name || null,
    avatar_url: p.avatar_url || null,
    created_at: p.created_at || null,
    last_sign_in_at: null,
    updated_at: p.updated_at || p.created_at || null,
    provider: null,
  }));
  const activeUsers = fallbackUsers.filter((u) => {
    const t = new Date(u.updated_at || 0).getTime();
    return Number.isFinite(t) && t >= thirtyDaysAgoMs;
  }).length;

  return {
    users: fallbackUsers,
    totalUsers: fallbackUsers.length,
    activeUsers,
    source: 'profiles',
    warning: !hasServiceRole
      ? 'Add SUPABASE_SERVICE_ROLE_KEY to Vercel / .env.local to read all registered users from Supabase Auth.'
      : profileError
        ? `Could not read profiles: ${profileError}`
        : null,
  };
}

/** Ping a URL, return latency in ms and whether it succeeded. */
async function pingUrl(
  url: string,
  opts?: { headers?: Record<string, string>; timeoutMs?: number }
): Promise<{ ok: boolean; latencyMs: number; status: number }> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), opts?.timeoutMs ?? 5000);
    const res = await fetch(url, { headers: opts?.headers, signal: controller.signal });
    clearTimeout(tid);
    return { ok: res.ok, latencyMs: Date.now() - start, status: res.status };
  } catch {
    return { ok: false, latencyMs: Date.now() - start, status: 0 };
  }
}

export async function GET(request: Request) {
  const admin = await authorizeAdmin(request);

  if (!admin) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized. Add ADMIN_EMAILS or ADMIN_API_KEY to .env.local.' },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const action = searchParams.get('action') || 'overview';

  try {
    // ── Overview ────────────────────────────────────────────────────────────────
    if (action === 'overview') {
      const [userSummary, totalChatSessions, totalNotebooks] = await Promise.all([
        loadAllRegisteredUsers(admin.db),
        getCount(admin.db, 'chat_sessions'),
        getCount(admin.db, 'user_notebooks'),
      ]);

      return NextResponse.json({
        ok: true,
        mode: admin.mode,
        timestamp: new Date().toISOString(),
        userSource: userSummary.source,
        warning: userSummary.warning,
        metrics: {
          totalUsers: userSummary.totalUsers,
          totalChatSessions,
          totalNotebooks,
          activeUsers: userSummary.activeUsers,
          guestUsers: 0, // guests aren't stored in DB by design
          referrals: 0,
          healthIssues: userSummary.warning ? 1 : 0,
        },
      });
    }

    // ── Users ────────────────────────────────────────────────────────────────────
    if (action === 'users') {
      const userSummary = await loadAllRegisteredUsers(admin.db);
      return NextResponse.json({
        ok: true,
        total: userSummary.totalUsers,
        source: userSummary.source,
        warning: userSummary.warning,
        users: userSummary.users.slice(0, 200),
      });
    }

    // ── Activity ─────────────────────────────────────────────────────────────────
    if (action === 'activity') {
      const [sessions, notebooks] = await Promise.all([
        queryRows(admin.db, 'chat_sessions', 'id, user_id, title, subject, timestamp, updated_at', {
          orderBy: 'updated_at',
          limit: 15,
        }),
        queryRows(admin.db, 'user_notebooks', 'id, user_id, subject, updated_at', {
          orderBy: 'updated_at',
          limit: 10,
        }),
      ]);

      // Also get recent profiles for join
      const profileMap: Record<string, string> = {};
      if (admin.db && sessions.length > 0) {
        const userIds = [...new Set(sessions.map((s) => s.user_id).filter(Boolean))];
        if (userIds.length > 0) {
          try {
            const { data: profileRows } = await admin.db
              .from('profiles')
              .select('id, email, full_name')
              .in('id', userIds.slice(0, 20));
            (profileRows ?? []).forEach((p) => {
              profileMap[p.id] = p.email || p.full_name || p.id.slice(0, 8);
            });
          } catch {
            /* Optional operation, continue on failure. */
          }
        }
      }

      const activity = [
        ...sessions.map((s) => ({
          id: s.id,
          type: 'chat',
          user: profileMap[s.user_id] || s.user_id?.slice(0, 8) || 'unknown',
          description: s.title ? `Chat: ${s.title}` : `Chat session (${s.subject || 'General'})`,
          time: s.updated_at || new Date(s.timestamp).toISOString() || new Date().toISOString(),
        })),
        ...notebooks.map((n) => ({
          id: n.id,
          type: 'notebook',
          user: n.user_id?.slice(0, 8) || 'unknown',
          description: `Notebook updated: ${n.subject || 'General'}`,
          time: n.updated_at || new Date().toISOString(),
        })),
      ]
        .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
        .slice(0, 20);

      return NextResponse.json({ ok: true, activity });
    }

    // ── Recent Users ─────────────────────────────────────────────────────────────
    if (action === 'recent-users') {
      const userSummary = await loadAllRegisteredUsers(admin.db);
      return NextResponse.json({
        ok: true,
        total: userSummary.totalUsers,
        source: userSummary.source,
        warning: userSummary.warning,
        users: userSummary.users.slice(0, 100),
      });
    }

    // ── Referrals ────────────────────────────────────────────────────────────────
    if (action === 'referrals') {
      // Try real table first, gracefully fallback to empty
      const rows = await queryRows(
        admin.db,
        'referrals',
        'id, referrer_id, referred_id, code, status, reward, created_at',
        { orderBy: 'created_at', limit: 25 }
      );
      return NextResponse.json({ ok: true, referrals: rows });
    }

    // ── Credits (real users with activity) ───────────────────────────────────────
    if (action === 'credits') {
      const userSummary = await loadAllRegisteredUsers(admin.db);

      const credits = userSummary.users.slice(0, 100).map((u) => ({
        id: u.id,
        email: u.email || `user-${u.id.slice(0, 6)}`,
        name: u.full_name || u.email?.split('@')[0] || 'Unknown',
        plan: 'Free',
        lastActive: u.last_sign_in_at || u.updated_at || u.created_at,
        status: 'active',
      }));

      return NextResponse.json({ ok: true, credits });
    }

    // ── Health ───────────────────────────────────────────────────────────────────
    if (action === 'health') {
      const openrouterKey =
        process.env.OPENROUTER_API_KEY || process.env.OPENROUTER_SERVER_FREE_KEY;
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

      const [orPing, sbPing] = await Promise.all([
        openrouterKey
          ? pingUrl('https://openrouter.ai/api/v1/auth/key', {
              headers: { Authorization: `Bearer ${openrouterKey}` },
              timeoutMs: 6000,
            })
          : Promise.resolve({ ok: false, latencyMs: 0, status: 0 }),
        supabaseUrl
          ? pingUrl(`${supabaseUrl}/rest/v1/`, {
              headers: {
                apikey:
                  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
                  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
                  '',
              },
              timeoutMs: 5000,
            })
          : Promise.resolve({ ok: false, latencyMs: 0, status: 0 }),
      ]);

      const health = [
        {
          id: 'openrouter',
          name: 'OpenRouter API',
          status: openrouterKey ? (orPing.ok ? 'healthy' : 'warning') : 'critical',
          detail: openrouterKey
            ? orPing.ok
              ? `Connected • ${orPing.latencyMs}ms response`
              : `Reachable but returned ${orPing.status ?? 'error'}`
            : 'No API key configured',
          value: orPing.ok ? `${orPing.latencyMs}ms` : 'unreachable',
        },
        {
          id: 'supabase',
          name: 'Supabase Database',
          status: supabaseUrl
            ? sbPing.ok || sbPing.status === 401 // 401 = reachable, just no anon access
              ? 'healthy'
              : 'warning'
            : 'critical',
          detail: supabaseUrl
            ? sbPing.ok || sbPing.status === 401
              ? `Connected • ${sbPing.latencyMs}ms response`
              : `Returned ${sbPing.status ?? 'error'} (${sbPing.latencyMs}ms)`
            : 'NEXT_PUBLIC_SUPABASE_URL not set',
          value: sbPing.ok || sbPing.status === 401 ? `${sbPing.latencyMs}ms` : 'unreachable',
        },
        {
          id: 'service-role',
          name: 'Service Role Access',
          status: process.env.SUPABASE_SERVICE_ROLE_KEY ? 'healthy' : 'warning',
          detail: process.env.SUPABASE_SERVICE_ROLE_KEY
            ? 'Service role key present — full admin DB access'
            : 'Using anon key — add SUPABASE_SERVICE_ROLE_KEY for full admin access',
          value: process.env.SUPABASE_SERVICE_ROLE_KEY ? 'full access' : 'limited',
        },
      ];

      return NextResponse.json({ ok: true, health });
    }

    // ── Feature Flags ─────────────────────────────────────────────────────────────
    if (action === 'flags') {
      const settings = await getAdminSettings();
      return NextResponse.json({
        ok: true,
        flags: settings.flags,
        storageAvailable: settings.storageAvailable,
        storageError: settings.storageError,
      });
    }

    // ── Model Config ──────────────────────────────────────────────────────────────
    if (action === 'model-config') {
      const [settings, allModels] = await Promise.all([getAdminSettings(), getFreeModels()]);
      return NextResponse.json({
        ok: true,
        config: {
          ...settings.modelConfig,
          enabledModelIds: enabledModels(allModels, settings.modelConfig).map((m) => m.id),
        },
        allModels,
        storageAvailable: settings.storageAvailable,
        storageError: settings.storageError,
      });
    }

    // ── Stats (aggregated metrics) ────────────────────────────────────────────────
    if (action === 'stats') {
      const [userSummary, totalSessions, totalNotebooks] = await Promise.all([
        loadAllRegisteredUsers(admin.db),
        getCount(admin.db, 'chat_sessions'),
        getCount(admin.db, 'user_notebooks'),
      ]);

      // Active in last 7 days
      let weeklyActive = 0;
      if (admin.db) {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        try {
          const { count } = await admin.db
            .from('chat_sessions')
            .select('*', { count: 'exact', head: true })
            .gte('updated_at', sevenDaysAgo);
          weeklyActive = Number(count ?? 0);
        } catch {
          /* Optional operation, continue on failure. */
        }
      }

      return NextResponse.json({
        ok: true,
        stats: {
          totalUsers: userSummary.totalUsers,
          totalSessions,
          totalNotebooks,
          weeklyActive,
        },
      });
    }

    return NextResponse.json({ ok: false, error: 'Unknown action.' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error?.message || 'Admin API failure' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const admin = await authorizeAdmin(request);

  if (!admin) {
    return NextResponse.json({ ok: false, error: 'Unauthorized.' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const action = body?.action;

    if (action === 'ping') {
      return NextResponse.json({
        ok: true,
        message: 'Admin API is active.',
        mode: admin.mode,
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'toggle-flag') {
      const flagId = body?.flagId;
      if (
        ![
          'maintenanceMode',
          'referralProgram',
          'openrouterModelSelector',
          'newStudyMode',
          'experimentalAI',
        ].includes(flagId)
      ) {
        return NextResponse.json({ ok: false, error: 'Unknown flag id.' }, { status: 400 });
      }
      if (typeof body?.enabled !== 'boolean') {
        return NextResponse.json(
          { ok: false, error: 'enabled must be a boolean.' },
          { status: 400 }
        );
      }
      const flag = await saveFeatureFlag(flagId as FeatureFlagId, body.enabled);
      return NextResponse.json({ ok: true, flag });
    }

    if (action === 'update-model-config') {
      const allModels = await getFreeModels();
      const patch = body?.config;
      if (!patch || typeof patch !== 'object') {
        return NextResponse.json({ ok: false, error: 'Invalid config payload.' }, { status: 400 });
      }
      const allowedKeys = ['activeEngineForEmate', 'enabledModelIds'];
      if (Object.keys(patch).some((key) => !allowedKeys.includes(key))) {
        return NextResponse.json(
          { ok: false, error: 'Unsupported model configuration field.' },
          { status: 400 }
        );
      }
      if (
        patch.activeEngineForEmate !== undefined &&
        !allModels.some((model) => !model.isFlagship && model.id === patch.activeEngineForEmate)
      ) {
        return NextResponse.json({ ok: false, error: 'Unknown active model.' }, { status: 400 });
      }
      if (
        patch.enabledModelIds !== undefined &&
        (!Array.isArray(patch.enabledModelIds) ||
          patch.enabledModelIds.some(
            (id: unknown) => typeof id !== 'string' || !allModels.some((model) => model.id === id)
          ))
      ) {
        return NextResponse.json(
          { ok: false, error: 'enabledModelIds contains an unknown model.' },
          { status: 400 }
        );
      }
      if (patch.enabledModelIds) {
        patch.autoIncludeNewModels = allModels.every(
          (m) => m.isFlagship || patch.enabledModelIds.includes(m.id)
        );
      }
      const updated = await saveModelConfig(patch);
      return NextResponse.json({ ok: true, config: updated });
    }

    if (action === 'switch-active-model') {
      const activeModelId = body?.modelId;
      if (!activeModelId) {
        return NextResponse.json({ ok: false, error: 'modelId is required.' }, { status: 400 });
      }
      if (
        !(await getFreeModels()).some((model) => !model.isFlagship && model.id === activeModelId)
      ) {
        return NextResponse.json({ ok: false, error: 'Unknown active model.' }, { status: 400 });
      }
      const updated = await saveModelConfig({ activeEngineForEmate: activeModelId });
      return NextResponse.json({ ok: true, config: updated });
    }

    return NextResponse.json({ ok: false, error: 'Unknown POST action.' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error?.message || 'Invalid request payload' },
      { status: 500 }
    );
  }
}
