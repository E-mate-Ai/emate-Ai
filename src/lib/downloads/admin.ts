import { timingSafeEqual, randomUUID } from 'node:crypto';
import {
  CreateMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  HeadObjectCommand,
  UploadPartCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createClient } from '@/lib/supabase/server';
import { database, store, signedFile } from './storage';
import { allowed, origin } from './server';
import { keys, platforms, partSize, filename, type Platform } from './model';

async function authorize(req: Request) {
  const source = req.headers.get('origin');
  if (source && source !== new URL(req.url).origin && source !== origin(req)) return null;
  const key = Buffer.from(process.env.ADMIN_API_KEY?.trim() || '');
  const supplied = Buffer.from(req.headers.get('x-admin-key') || '');
  if (key.length && key.length === supplied.length && timingSafeEqual(key, supplied))
    return 'api-key';
  try {
    const {
      data: { user },
      error,
    } = await (await createClient()).auth.getUser();
    if (
      !error &&
      user?.email_confirmed_at &&
      user.email &&
      (process.env.ADMIN_EMAILS || '')
        .toLowerCase()
        .split(',')
        .map((x) => x.trim())
        .includes(user.email.toLowerCase())
    )
      return user.id;
  } catch {
    /* Missing or malformed values are ignored. */
  }
  return null;
}
function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private,no-store' } });
}
const fail = (error: string, status = 400) => reply({ error }, status);
const validVersion = (v: unknown) =>
  typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9.+_-]{0,63}$/.test(v);
const validNotes = (v: unknown) => typeof v === 'string' && v.length <= 8000;
const fields =
  'id,platform,filename,version,file_size,release_notes,status,created_at,uploaded_at,updated_at,published_at,sha256,download_count,error';
export async function admin(req: Request, path: string[]) {
  try {
    const actor = await authorize(req);
    if (!actor) return fail('Administrator access required', 403);
    const db = database(),
      route = path.join('/'),
      method = req.method;
    if (!(await allowed(db, req, 'admin', 150))) return fail('Too many requests', 429);
    const max = Number(process.env.DOWNLOAD_MAX_BYTES || 2147483648);
    if (!Number.isSafeInteger(max) || max <= 0 || max > partSize * 1000) throw Error('Limit');
    if (method === 'GET' && route === 'releases') {
      const offset = Number(new URL(req.url).searchParams.get('offset') || 0);
      if (!Number.isSafeInteger(offset) || offset < 0) return fail('Invalid offset');

      const { data, error } = await db
        .from('app_releases')
        .select(fields)
        .is('deleted_at', null)
        .order('is_latest', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id')
        .range(offset, offset + 100);
      if (error) throw error;
      return reply({
        releases: data.slice(0, 100),
        more: data.length > 100,
        max,
        origin: origin(req),
      });
    }
    if (method === 'GET' && route === 'analytics') {
      const { data, error } = await db.rpc('download_summary');
      if (error) throw error;
      return reply(data);
    }
    if (
      method !== 'GET' &&
      !req.headers.get('content-type')?.startsWith('application/json') &&
      req.headers.get('content-length') !== '0' &&
      req.body
    )
      return fail('JSON required', 415);
    if (Number(req.headers.get('content-length')) > 65536) return fail('Request too large', 413);
    const body = req.body ? await req.json().catch(() => null) : {};
    if (!body || typeof body !== 'object') return fail('Invalid JSON');
    if (method === 'POST' && route === 'upload/init') {
      const p = body.platform as Platform;
      if (!keys.includes(p) || !validVersion(body.version) || !validNotes(body.releaseNotes ?? ''))
        return fail('Invalid platform, version or notes');
      const name = filename(body.filename, p),
        n = body.fileSize;
      if (!name || !Number.isSafeInteger(n) || n < 1 || n > max)
        return fail('Invalid filename or file size');
      const { Bucket, client } = store(),
        id = randomUUID(),
        Key = 'installers/' + p + '/' + id + '.' + platforms[p].ext;
      const { UploadId } = await client.send(
        new CreateMultipartUploadCommand({
          Bucket,
          Key,
          ContentType: platforms[p].mime,
          ContentDisposition: 'attachment; filename="' + name + '"',
          CacheControl: 'private, no-store',
        })
      );
      if (!UploadId) throw Error('Upload unavailable');
      const { error } = await db.from('app_releases').insert({
        id,
        storage_key: Key,
        upload_id: UploadId,
        filename: name,
        platform: p,
        version: body.version,
        release_notes: body.releaseNotes || '',
        file_size: n,
        mime_type: platforms[p].mime,
        uploaded_by: actor,
      });
      if (error) {
        await client.send(new AbortMultipartUploadCommand({ Bucket, Key, UploadId }));
        throw error;
      }
      return reply({ id, partSize }, 201);
    }
    const upload = route === 'upload/complete' || route === 'upload/parts';
    const id = upload ? body.id : path[1];
    if (
      (!upload && path[0] !== 'releases') ||
      typeof id !== 'string' ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) ||
      path.length > 3
    )
      return fail('Unknown release', 404);
    const { data: r, error } = await db
      .from('app_releases')
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (error) throw error;
    if (!r) return fail('Release not found', 404);
    async function change(op: string, changes = {}) {
      const result = await db.rpc('manage_release', { rid: id, op, actor, changes });
      return result.error
        ? fail('Release changed or action not allowed. Refresh and retry.', 409)
        : reply({ success: true });
    }
    if (upload && method === 'POST') {
      if (r.uploaded_by !== actor) return fail('Not your upload', 403);
      // A response can be lost after storage and the database already committed.
      if (
        route === 'upload/complete' &&
        r.sha256 &&
        r.sha256 === body.sha256 &&
        r.uploaded_at &&
        r.status !== 'failed'
      )
        return reply({ success: true });
      if (r.status !== 'uploading' || r.lease) return fail('Upload already closed', 409);
      const { Bucket, client } = store(),
        Key = r.storage_key,
        UploadId = r.upload_id;
      const count = Math.ceil(r.file_size / partSize);
      const length = (i: number) => (i === count ? r.file_size - (count - 1) * partSize : partSize);
      if (route === 'upload/parts') {
        const start = body.start;
        if (!Number.isInteger(start) || start < 1 || start > count) return fail('Invalid part');
        const urls = await Promise.all(
          Array.from({ length: Math.min(16, count - start + 1) }, (_, k) =>
            getSignedUrl(
              client,
              new UploadPartCommand({
                Bucket,
                Key,
                UploadId,
                PartNumber: start + k,
                ContentLength: length(start + k),
              }),
              { expiresIn: 1800, signableHeaders: new Set(['content-length']) }
            )
          )
        );
        return reply({ urls });
      }
      if (typeof body.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(body.sha256))
        return fail('Expected SHA-256');
      try {
        const tags: unknown = body.etags;
        if (
          !Array.isArray(tags) ||
          tags.length !== count ||
          tags.some((t) => typeof t !== 'string' || !/^"?[a-zA-Z0-9._-]{1,128}"?$/.test(t))
        )
          return fail('Incomplete upload', 409);
        await client.send(
          new CompleteMultipartUploadCommand({
            Bucket,
            Key,
            UploadId,
            MultipartUpload: {
              Parts: tags.map((ETag, i) => ({ PartNumber: i + 1, ETag })),
            },
          })
        );
      } catch (err) {
        if (
          err instanceof Error &&
          ['InvalidPart', 'InvalidPartOrder', 'EntityTooSmall'].includes(err.name)
        )
          return fail('Storage could not confirm all parts', 409);
        if (!(err instanceof Error) || err.name !== 'NoSuchUpload') throw err;
      }
      const info = await client.send(new HeadObjectCommand({ Bucket, Key }));
      if (info.ContentLength !== r.file_size) return fail('Size mismatch', 409);
      return change('complete', { sha256: body.sha256 });
    }
    if (upload) return fail('Method not allowed', 405);
    if (method === 'GET' && path[2] === 'file' && r.verified_at)
      return reply({ url: await signedFile(r) });
    if (method === 'DELETE' && path.length === 2) return change('delete');
    if (method === 'PATCH' && path.length === 2) {
      if (
        (body.version !== undefined && !validVersion(body.version)) ||
        (body.releaseNotes !== undefined && !validNotes(body.releaseNotes)) ||
        (body.version === undefined && body.releaseNotes === undefined)
      )
        return fail('Invalid version or notes');
      return change('edit', { version: body.version, releaseNotes: body.releaseNotes });
    }
    if (method === 'POST' && ['publish', 'unpublish', 'rollback'].includes(path[2]))
      return change(path[2]);
    return fail('Action unavailable', 404);
  } catch {
    return fail('Download service unavailable. Check database and storage configuration.', 503);
  }
}
