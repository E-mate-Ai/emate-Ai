export const platforms = {
  windows: { name: 'Windows', ext: 'exe', mime: 'application/vnd.microsoft.portable-executable' },
  macos: { name: 'macOS', ext: 'dmg', mime: 'application/x-apple-diskimage' },
  android: { name: 'Android', ext: 'apk', mime: 'application/vnd.android.package-archive' },
};
export type Platform = keyof typeof platforms;
export const keys = Object.keys(platforms) as Platform[];
export const partSize = 16 * 1024 * 1024;
export function size(n: number) {
  return n >= 2 ** 30
    ? (n / 2 ** 30).toFixed(2) + ' GB'
    : n >= 2 ** 20
      ? +(n / 2 ** 20).toFixed(2) + ' MB'
      : n.toLocaleString('en-US') + ' bytes';
}
export interface Release {
  id: string;
  platform: Platform;
  filename: string;
  version: string;
  release_notes: string;
  file_size: number;
  status: 'draft' | 'published' | 'archived' | 'processing' | 'failed' | 'uploading';
  created_at: string;
  uploaded_at: string | null;
  updated_at: string;
  published_at: string | null;
  sha256: string | null;
  download_count: number;
  error: string | null;
}
export interface Stats {
  total: number;
  today: number;
  week: number;
  month: number;
  platforms: Record<string, number> | null;
  daily: Record<string, number> | null;
  versions: Record<string, number> | null;
  referrers: Record<string, number> | null;
}
export function metadata(
  r: Pick<
    Release,
    'platform' | 'filename' | 'version' | 'file_size' | 'release_notes' | 'published_at' | 'sha256'
  >,
  origin: string
) {
  return {
    application: 'eMate AI',
    platform: r.platform,
    version: r.version,
    extension: platforms[r.platform].ext,
    filename: r.filename,
    fileSize: r.file_size,
    fileSizeFormatted: size(r.file_size),
    downloadUrl: origin + '/api/v1/downloads/' + r.platform + '/file',
    releaseNotes: r.release_notes,
    publishedAt: r.published_at,
    sha256: r.sha256,
    available: true,
  };
}
export function filename(name: string, p: Platform) {
  if (
    typeof name !== 'string' ||
    name.length > 160 ||
    /[\\/]/.test(name) ||
    Array.from(name).some((c) => c.charCodeAt(0) < 32) ||
    name.includes('..') ||
    !name.toLowerCase().endsWith('.' + platforms[p].ext)
  )
    return null;
  const safe = name.replace(/[^a-zA-Z0-9._ -]/g, '_').trim();
  return /^[a-zA-Z0-9_-]/.test(safe) ? safe : null;
}
