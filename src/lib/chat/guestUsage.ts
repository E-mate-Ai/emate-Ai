import { createClient } from '@supabase/supabase-js';
import { GUEST_LIMIT } from '../credits';

export async function reserveGuestChat(request: Request) {
  const existing = request.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)emate_trial=([a-f0-9-]{36})(?:;|$)/i)?.[1];
  const g = existing || crypto.randomUUID();
  const r = crypto.randomUUID();
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );
  async function apply(operation: 'reserve' | 'commit' | 'release') {
    const { data, error } = await db
      .rpc('guest_chat_credit', { g, r, operation, allowance: GUEST_LIMIT })
      .abortSignal(AbortSignal.timeout(4000));
    if (error || !Number.isInteger(data)) throw new Error('Guest usage storage unavailable');
    return Number(data);
  }
  const remaining = await apply('reserve');
  const headers: Record<string, string> = { 'X-Guest-Remaining': String(Math.max(0, remaining)) };
  if (!existing)
    headers['Set-Cookie'] =
      'emate_trial=' +
      g +
      '; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000' +
      (process.env.NODE_ENV === 'production' ? '; Secure' : '');
  return { remaining, headers, settle: (ok: boolean) => apply(ok ? 'commit' : 'release') };
}
