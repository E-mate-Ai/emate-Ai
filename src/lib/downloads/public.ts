import { createHash } from 'node:crypto';
import { database, signedFile } from './storage';
import { allowed, origin } from './server';
import { keys, metadata, type Platform } from './model';
export function cors(req: Request) {
  const origins = (process.env.DOWNLOAD_CORS_ORIGINS || '*').split(',').map((x) => x.trim());
  const source = req.headers.get('origin') || '';
  const h = new Headers({
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'If-None-Match, Range',
    'Access-Control-Expose-Headers': 'ETag',
  });
  if (origins.includes('*')) h.set('Access-Control-Allow-Origin', '*');
  else if (origins.includes(source)) h.set('Access-Control-Allow-Origin', source);
  return h;
}
export async function serve(req: Request, path: string[]) {
  const headers = cors(req);
  const fail = (status: number, error: string) =>
    Response.json({ success: false, error }, { status, headers });
  const p = path[0] as Platform;
  const missing = () => fail(404, 'Installer unavailable');
  if (
    path.length > 2 ||
    (path.length && !keys.includes(p)) ||
    (path.length === 2 && path[1] !== 'file')
  )
    return missing();
  try {
    const db = database();
    const file = path.length === 2;
    if (!(await allowed(db, req, file ? 'file' : 'meta', file ? 30 : 180))) {
      headers.set('Retry-After', '60');
      return fail(429, 'Please retry later');
    }
    let query = db
      .from('app_releases')
      .select(
        'id,platform,filename,version,file_size,mime_type,storage_key,release_notes,published_at,sha256'
      )
      .eq('status', 'published')
      .order('platform');
    if (p) query = query.eq('platform', p);
    const { data, error } = await query;
    if (error) throw error;
    if (p && !data.length) return missing();
    if (file) {
      const r = data[0],
        url = await signedFile(r);
      const ua = req.headers.get('user-agent') || '';
      if (
        req.method === 'GET' &&
        !/bot|crawler|spider|preview|slurp/i.test(ua) &&
        !req.headers.get('purpose')?.includes('prefetch') &&
        !req.headers.get('sec-purpose')?.includes('prefetch') &&
        (!req.headers.has('range') || /^bytes=0-/i.test(req.headers.get('range') || ''))
      ) {
        let site = 'Direct';
        try {
          site = new URL(req.headers.get('referer') || '').hostname || site;
        } catch {
          /* Missing or malformed values are ignored. */
        }
        const result = await db.rpc('record_download', { rid: r.id, site });
        if (result.error) throw result.error;
        if (!result.data) return missing();
      }
      headers.set('Location', url);
      headers.set('Referrer-Policy', 'no-referrer');
      return new Response(null, { status: 307, headers });
    }
    const rows = data.map((r) => metadata(r, origin(req)));
    const body = JSON.stringify({ success: true, data: p ? rows[0] : rows });
    const etag = '"' + createHash('sha256').update(body).digest('hex') + '"';
    headers.set('ETag', etag);
    headers.set('Cache-Control', 'public, no-cache, must-revalidate');
    if (req.headers.get('if-none-match') === etag)
      return new Response(null, { status: 304, headers });
    headers.set('Content-Type', 'application/json');
    return new Response(body, { headers });
  } catch {
    return fail(503, 'Downloads temporarily unavailable');
  }
}
