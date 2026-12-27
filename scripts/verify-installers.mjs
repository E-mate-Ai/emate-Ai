import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  AbortMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { database, store } from '../src/lib/downloads/storage.ts';

// Inspect bounded windows only. Never extract, mount or launch an installer.
export function validBinary(platform, head, tail, size) {
  if (platform === 'windows') {
    if (head.length < 64 || head.readUInt16LE() !== 0x5a4d) return false;
    const p = head.readUInt32LE(60);
    return (
      p >= 64 &&
      p + 26 <= head.length &&
      head.readUInt32LE(p) === 0x4550 &&
      head.readUInt16LE(p + 6) > 0 &&
      (head.readUInt16LE(p + 22) & 2) !== 0 &&
      [0x10b, 0x20b].includes(head.readUInt16LE(p + 24))
    );
  }
  if (platform === 'macos') {
    const p = tail.length - 512;
    return (
      p > 0 &&
      tail.toString('ascii', p, p + 4) === 'koly' &&
      tail.readUInt32BE(p + 8) === 512 &&
      tail.readBigUInt64BE(p + 24) + tail.readBigUInt64BE(p + 32) <= BigInt(size - 512)
    );
  }
  if (platform !== 'android' || head.length < 30 || head.readUInt32LE() !== 0x04034b50)
    return false;
  const end = tail.lastIndexOf(Buffer.from('504b0506', 'hex'));
  if (end < 0 || end + 22 > tail.length || end + 22 + tail.readUInt16LE(end + 20) !== tail.length)
    return false;
  let pos = tail.readUInt32LE(end + 16) - (size - tail.length);
  if (pos < 0 || pos + tail.readUInt32LE(end + 12) !== end) return false;
  let manifest = false;
  for (let i = 0; i < tail.readUInt16LE(end + 10); i++) {
    if (pos + 46 > end || tail.readUInt32LE(pos) !== 0x02014b50) return false;
    const len = tail.readUInt16LE(pos + 28);
    if (
      tail.toString('utf8', pos + 46, pos + 46 + len) === 'AndroidManifest.xml' &&
      tail.readUInt32LE(pos + 24) > 0
    )
      manifest = true;
    pos += 46 + len + tail.readUInt16LE(pos + 30) + tail.readUInt16LE(pos + 32);
  }
  return manifest && pos === end;
}

export async function verify(row, body, scan) {
  const hash = createHash('sha256');
  const head = Buffer.alloc(Math.min(1024 * 1024, row.file_size));
  const tail = Buffer.alloc(
    Math.min(row.platform === 'android' ? 16 * 1024 * 1024 : 1024, row.file_size)
  );
  let size = 0;
  const av = scan
    ? spawn(
        'clamscan',
        ['--alert-exceeds-max=yes', '--max-filesize=4095M', '--max-scansize=4095M', '-'],
        { stdio: ['pipe', 'ignore', 'ignore'] }
      )
    : null;
  const exit = av
    ? once(av, 'close')
        .then(([code]) => code)
        .catch(() => 2)
    : null;
  av?.stdin.on('error', () => av.kill());
  try {
    for await (const chunk of body) {
      if (size + chunk.length > row.file_size) throw Error('Size mismatch');
      if (size < head.length) chunk.copy(head, size);
      const offset = size - (row.file_size - tail.length);
      if (offset + chunk.length > 0) chunk.copy(tail, Math.max(0, offset), Math.max(0, -offset));
      size += chunk.length;
      hash.update(chunk);
      if (av) {
        if (!av.stdin.writable) throw Error('Scanner unavailable');
        await new Promise((resolve, reject) =>
          av.stdin.write(chunk, (err) => (err ? reject(err) : resolve()))
        );
      }
    }
    av?.stdin.end();
    if (size !== row.file_size || hash.digest('hex') !== row.sha256)
      throw Error('Integrity check failed');
    if (!validBinary(row.platform, head, tail, size)) throw Error('Invalid installer signature');
    if (av && (await exit) !== 0) throw Error('Malware scan rejected or unavailable');
  } finally {
    if (av && av.exitCode === null) av.kill();
  }
}
export async function processNext(db, storage, scan) {
  const { data, error } = await db.rpc('claim_installer');
  if (error) throw error;
  const row = data[0];
  if (!row) return false;
  const { client, Bucket } = storage;
  const params = { Bucket, Key: row.storage_key };
  let update;
  if (row.deleted_at || row.status === 'uploading') {
    if (row.upload_id) {
      try {
        await client.send(new AbortMultipartUploadCommand({ ...params, UploadId: row.upload_id }));
      } catch (e) {
        if (e.name !== 'NoSuchUpload') throw e;
      }
    }
    await client.send(new DeleteObjectCommand(params));
    update = {
      purged_at: new Date().toISOString(),
      upload_id: null,
      ...(!row.deleted_at ? { status: 'failed', error: 'Upload expired' } : {}),
    };
  } else {
    try {
      const { Body } = await client.send(new GetObjectCommand(params), {
        abortSignal: AbortSignal.timeout(45 * 60 * 1000),
      });
      await verify(row, Body, scan);
      update = { status: 'draft', verified_at: new Date().toISOString() };
    } catch (e) {
      const safe = [
        'Integrity check failed',
        'Invalid installer signature',
        'Malware scan rejected or unavailable',
        'Size mismatch',
      ];
      update = {
        status: 'failed',
        error: safe.includes(e.message) ? e.message : 'Storage or scanner failure',
      };
    }
  }
  const result = await db
    .from('app_releases')
    .update({ ...update, lease: null, lease_until: null })
    .eq('id', row.id)
    .eq('lease', row.lease);
  if (result.error) throw result.error;
  return true;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = database(),
    storage = store();
  const scan = process.env.DOWNLOAD_SCANNER || 'clamav';
  if (!['clamav', 'disabled'].includes(scan)) throw Error('Invalid DOWNLOAD_SCANNER');
  if (scan === 'disabled') console.warn('Malware scanning explicitly disabled');
  while (true) {
    try {
      if (!(await processNext(db, storage, scan === 'clamav'))) await sleep(5000);
    } catch {
      console.error(
        'Installer queue unavailable. Check migration, worker credentials and storage access.'
      );
      await sleep(15000);
    }
  }
}
