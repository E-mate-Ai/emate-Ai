'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  Apple,
  Smartphone,
  Upload,
  Copy,
  History,
  CloudUpload,
  Download,
  Pencil,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  keys,
  platforms,
  size,
  type Platform,
  type Release,
  type Stats,
} from '@/lib/downloads/model';
import { api, upload, copy } from './client';
import { Analytics, Playground } from './Reports';
import s from './manager.module.css';

interface Listing {
  more: boolean;
  releases: Release[];
  max: number;
  origin: string;
}
const icons = { windows: AppWindow, macos: Apple, android: Smartphone };
const date = (x: string | null) => (x ? new Date(x).toLocaleString() : '—');
function Line({ label, value }: { label: string; value: string }) {
  return (
    <button className={s.line} onClick={() => copy(value)} title={'Copy ' + label + ' · ' + value}>
      <span>
        {label}
        <code>{value}</code>
      </span>
      <Copy size={14} />
    </button>
  );
}
function Editor({
  platform: p,
  release,
  max,
  finish,
}: {
  platform: Platform;
  release?: Release;
  max: number;
  finish: (refresh: boolean) => void;
}) {
  const [version, setVersion] = useState(release?.version || ''),
    [notes, setNotes] = useState(release?.release_notes || ''),
    [file, setFile] = useState<File>(),
    [progress, setProgress] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  const ext = platforms[p].ext;
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError('');
    setProgress(0);
    const controller = new AbortController();
    control.current = controller;
    try {
      if (release) await api('releases/' + release.id, 'PATCH', { version, releaseNotes: notes });
      else if (file) await upload(file, p, version, notes, max, setProgress, controller.signal);
      else throw Error('Select an installer');
      toast.success(release ? 'Saved' : 'Upload received. Verification queued.');
      finish(true);
    } catch (e) {
      if (controller.signal.aborted) {
        toast.info('Upload canceled');
        finish(true);
      } else setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className={s.editor}
    >
      <strong>{release ? 'Edit release' : 'New ' + platforms[p].name + ' release'}</strong>
      {!release && (
        <label
          className={s.drop}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!busy) setFile(e.dataTransfer.files[0]);
          }}
        >
          <CloudUpload />
          <span>
            {file ? file.name + ' · ' + size(file.size) : 'Drop a .' + ext + ' here or browse'}
          </span>
          <small>Up to {size(max)}</small>
          <input
            className="sr-only"
            type="file"
            disabled={busy}
            accept={'.' + ext}
            onChange={(e) => setFile(e.target.files?.[0])}
          />
        </label>
      )}
      <label>
        Version
        <input
          required
          disabled={busy}
          value={version}
          placeholder="1.0.0"
          maxLength={64}
          onChange={(e) => setVersion(e.target.value)}
        />
      </label>
      <label>
        Release notes
        <textarea
          disabled={busy}
          rows={3}
          value={notes}
          maxLength={8000}
          onChange={(e) => setNotes(e.target.value)}
        />
      </label>
      {busy && !release && (
        <div role="status">
          {progress}% · {file && size(file.size)}
          <div className={s.track}>
            <div style={{ width: progress + '%' }} />
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className={s.danger}>
          {error}
        </p>
      )}
      <div className={s.actions}>
        <button disabled={busy} className={s.primary}>
          {busy ? 'Saving…' : error ? 'Retry' : release ? 'Save' : 'Upload'}
        </button>
        <button
          type="button"
          disabled={busy && !!release}
          onClick={() => (busy ? control.current?.abort() : finish(false))}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
function Card({
  p,
  listing,
  refresh,
  total,
}: {
  p: Platform;
  total: number;
  listing: Listing;
  refresh: () => void;
}) {
  const [edit, setEdit] = useState<Release | 'new' | null>(null),
    [history, setHistory] = useState(false),
    [busy, setBusy] = useState(false);
  const rows = listing.releases
      .filter((r) => r.platform === p)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    live = rows.find((r) => r.status === 'published'),
    current = live || rows[0],
    Icon = icons[p];
  async function act(r: Release, op: string) {
    if (
      op !== 'file' &&
      !window.confirm(
        op === 'delete'
          ? 'Delete ' + r.filename + ' permanently? This also removes it from distribution.'
          : op + ' ' + platforms[p].name + ' ' + r.version + '?'
      )
    )
      return;
    setBusy(true);
    try {
      const result = await api<{ url: string }>(
        'releases/' + r.id + (op === 'delete' ? '' : '/' + op),
        op === 'file' ? 'GET' : op === 'delete' ? 'DELETE' : 'POST'
      );
      if (op === 'file') window.location.assign(result.url);
      else {
        toast.success('Release updated');
        refresh();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }
  function details(r: Release) {
    const published = r.status === 'published',
      verified = ['draft', 'published', 'archived'].includes(r.status);
    return (
      <div className={s.detail} key={r.id}>
        <div className={s.row}>
          <strong>{r.version}</strong>
          <span data-status={r.status}>{r.status}</span>
        </div>
        <p>
          {r.filename} · {size(r.file_size)}
        </p>
        <small>
          Uploaded {date(r.uploaded_at)}
          <br />
          Updated {date(r.updated_at)}
          <br />
          {r.download_count.toLocaleString()} requests for this release
        </small>
        <p className="whitespace-pre-wrap">{r.release_notes || 'No release notes'}</p>
        {r.error && <p className={s.danger}>{r.error}</p>}
        {verified && r.sha256 && <Line label="SHA-256" value={r.sha256} />}
        <div className={s.actions}>
          {verified && (
            <button
              className={s.primary}
              disabled={busy}
              onClick={() =>
                act(
                  r,
                  published ? 'unpublish' : r.status === 'archived' && live ? 'rollback' : 'publish'
                )
              }
            >
              {published ? 'Unpublish' : r.status === 'archived' && live ? 'Roll back' : 'Publish'}
            </button>
          )}
          {verified && (
            <button disabled={busy} onClick={() => act(r, 'file')}>
              <Download size={14} />
              Download
            </button>
          )}
          <button disabled={busy} onClick={() => setEdit(r)}>
            <Pencil size={14} />
            Edit
          </button>
          <button disabled={busy} className={s.danger} onClick={() => act(r, 'delete')}>
            <Trash2 size={14} />
            Delete
          </button>
        </div>
      </div>
    );
  }
  return (
    <article className={s.panel}>
      <div className={s.row}>
        <h2>
          <Icon size={20} />
          {platforms[p].name}
        </h2>
        <small>.{platforms[p].ext}</small>
      </div>
      <small>{live ? 'Published · ' + live.version : 'No published installer'}</small>
      <div className={s.metric}>
        {total.toLocaleString()} <small>download requests</small>
      </div>
      {edit ? (
        <Editor
          key={edit === 'new' ? 'new' : edit.id}
          platform={p}
          max={listing.max}
          release={edit === 'new' ? undefined : edit}
          finish={(changed) => {
            setEdit(null);
            if (changed) {
              setHistory(true);
              refresh();
            }
          }}
        />
      ) : (
        <>
          <div className={s.actions}>
            <button className={s.primary} onClick={() => setEdit('new')}>
              <Upload size={15} />
              {current ? 'Replace application' : 'Upload application'}
            </button>
          </div>
          {current ? (
            details(current)
          ) : (
            <p className="my-5">Upload a signed installer to create the first draft.</p>
          )}
          <Line label="Permanent download URL" value={listing.origin + '/download/' + p} />
          <Line label="Metadata API" value={listing.origin + '/api/v1/downloads/' + p} />
          <div className={s.actions}>
            <button aria-expanded={history} onClick={() => setHistory(!history)}>
              <History size={14} />
              {history ? 'Hide' : 'Release'} history ({Math.max(0, rows.length - 1)})
            </button>
          </div>
          {!history && live && rows[0] !== live && (
            <small>
              Latest upload · {rows[0].version} · {rows[0].status}
            </small>
          )}
          {history && rows.filter((r) => r !== current).map(details)}
        </>
      )}
    </article>
  );
}
export default function Manager() {
  const [listing, setListing] = useState<Listing>(),
    [stats, setStats] = useState<Stats>(),
    [error, setError] = useState('');
  const seq = useRef(0);
  const pages = useRef(1);
  const refresh = useCallback(async () => {
    const id = ++seq.current;
    try {
      const [list, report] = await Promise.all([api<Listing>('releases'), api<Stats>('analytics')]);
      for (let i = 1; i < pages.current && list.more; i++) {
        const next = await api<Listing>('releases?offset=' + i * 100);
        list.releases.push(...next.releases);
        list.more = next.more;
      }
      list.releases = Array.from(new Map(list.releases.map((r) => [r.id, r])).values());
      if (id === seq.current) {
        setListing(list);
        setStats(report);
        setError('');
      }
    } catch (e) {
      if (id === seq.current) setError(e instanceof Error ? e.message : 'Unable to load');
    }
  }, []);
  const pending = !!listing?.releases.some(
    (r) => r.status === 'processing' || r.status === 'uploading'
  );
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, pending ? 5000 : 60000);
    window.addEventListener('refresh-downloads', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('refresh-downloads', refresh);
    };
  }, [refresh, pending]);
  return (
    <div className={s.root}>
      {error && (
        <div role="alert" className={s.actions}>
          {error}
          <button onClick={refresh}>Retry</button>
        </div>
      )}
      {listing && stats ? (
        <>
          <section className={s.grid}>
            {keys.map((p) => (
              <Card
                total={stats.platforms?.[p] || 0}
                key={p}
                p={p}
                listing={listing}
                refresh={refresh}
              />
            ))}
          </section>
          {listing.more && (
            <div className={s.actions}>
              <button
                onClick={() => {
                  pages.current++;
                  void refresh();
                }}
              >
                Load older releases
              </button>
            </div>
          )}
          <Analytics data={stats} />
          <Playground listing={listing} />
        </>
      ) : (
        !error && (
          <div className={s.grid}>
            {keys.map((p) => (
              <div key={p} className="h-72 animate-pulse rounded-xl bg-slate-200" />
            ))}
          </div>
        )
      )}
    </div>
  );
}
