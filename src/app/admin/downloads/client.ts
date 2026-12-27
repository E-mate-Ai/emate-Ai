import { toast } from 'sonner';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { filename, type Platform } from '@/lib/downloads/model';
export async function api<T = unknown>(
  path: string,
  method = 'GET',
  data?: object,
  signal?: AbortSignal
): Promise<T> {
  const res = await fetch('/api/admin/downloads/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
    signal,
    cache: 'no-store',
  });
  const value = await res.json();
  if (!res.ok) throw Error(value.error || 'Request failed');
  return value;
}
function put(url: string, part: Blob, progress: (bytes: number) => void, signal: AbortSignal) {
  return new Promise<string>((resolve, reject) => {
    signal.throwIfAborted();
    const xhr = new XMLHttpRequest();
    const stop = () => xhr.abort();
    xhr.open('PUT', url);
    xhr.timeout = 15 * 60 * 1000;
    xhr.upload.onprogress = (e) => progress(e.loaded);
    xhr.onload = () => {
      const tag = xhr.getResponseHeader('etag');
      if (xhr.status >= 200 && xhr.status < 300 && tag) resolve(tag);
      else reject(Error('Check storage permissions and the ETag CORS header'));
    };
    xhr.onerror = xhr.onabort = xhr.ontimeout = () => reject(Error('Transfer interrupted'));
    signal.addEventListener('abort', stop, { once: true });
    xhr.onloadend = () => signal.removeEventListener('abort', stop);
    xhr.send(part);
  });
}
export async function upload(
  file: File,
  platform: Platform,
  version: string,
  releaseNotes: string,
  max: number,
  progress: (n: number) => void,
  signal: AbortSignal
) {
  if (!filename(file.name, platform) || file.size < 1 || file.size > max)
    throw Error('Invalid installer name, type or size');
  const { id, partSize } = await api<{ id: string; partSize: number }>('upload/init', 'POST', {
    platform,
    filename: file.name,
    fileSize: file.size,
    version,
    releaseNotes,
  });
  const hash = sha256.create();
  const etags: string[] = [];
  let urls: string[] = [];
  let completing = false;
  try {
    for (let offset = 0, i = 1; offset < file.size; offset += partSize, i++) {
      signal.throwIfAborted();
      const part = file.slice(offset, offset + partSize);
      hash.update(new Uint8Array(await part.arrayBuffer()));
      for (let attempt = 0; ; attempt++) {
        try {
          if (!urls.length)
            urls = (await api<{ urls: string[] }>('upload/parts', 'POST', { id, start: i }, signal))
              .urls;
          const tag = await put(
            urls.shift()!,
            part,
            (n) => progress(Math.min(99, Math.floor((100 * (offset + n)) / file.size))),
            signal
          );
          etags.push(tag);
          break;
        } catch (e) {
          if (signal.aborted || attempt >= 3) throw e;
          urls = [];
          await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
        }
      }
    }
    signal.throwIfAborted();
    completing = true;
    const payload = { id, etags, sha256: bytesToHex(hash.digest()) };
    for (let attempt = 0; ; attempt++) {
      try {
        await api('upload/complete', 'POST', payload, signal);
        break;
      } catch (e) {
        if (signal.aborted || attempt >= 2) throw e;
        await new Promise((resolve) => setTimeout(resolve, 750 * 2 ** attempt));
      }
    }
    progress(100);
  } catch (e) {
    if (!completing || signal.aborted) await api('releases/' + id, 'DELETE').catch(() => {});
    throw e;
  }
}
export function copy(value: string) {
  navigator.clipboard
    .writeText(value)
    .then(() => toast.success('Copied'))
    .catch(() => toast.error('Clipboard unavailable'));
}
