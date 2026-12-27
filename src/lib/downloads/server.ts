import { createHash } from 'node:crypto';
import { database } from './storage';
export type DB = ReturnType<typeof database>;
export const origin = (request: Request) =>
  new URL(process.env.DOWNLOAD_PUBLIC_ORIGIN || new URL(request.url).origin).origin;
export async function allowed(db: DB, req: Request, scope: string, ceiling: number) {
  const ip =
    req.headers.get('x-vercel-forwarded-for') ||
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0] ||
    'local';
  const visitor_id = createHash('sha256')
    .update(scope + ':' + ip + ':' + new Date().toISOString().slice(0, 10))
    .digest('hex');
  const { data, error } = await db.rpc('download_allowed', { visitor_id, ceiling });
  if (error) throw error;
  return data === true;
}
