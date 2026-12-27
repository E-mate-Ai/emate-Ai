import { useState } from 'react';
import { copy } from './client';
import {
  keys,
  platforms,
  metadata,
  type Platform,
  type Release,
  type Stats,
} from '@/lib/downloads/model';
import s from './manager.module.css';
export function Analytics({ data: d }: { data: Stats }) {
  const days = Array.from({ length: 30 }, (_, i) =>
    new Date(Date.now() - (29 - i) * 86400000).toISOString().slice(0, 10)
  );
  const max = Math.max(1, ...Object.values(d.daily || {}));
  return (
    <section className={s.panel}>
      <h2>Download requests</h2>
      <small>
        UTC · Excludes known bots and resumed ranges. Redirects do not confirm completed downloads.
      </small>
      <div className={s.grid}>
        {Object.entries({
          'All time': d.total,
          Today: d.today,
          'This week': d.week,
          'This month': d.month,
        }).map(([name, n]) => (
          <div key={name}>
            <small>{name}</small>
            <div className={s.metric}>{n.toLocaleString()}</div>
          </div>
        ))}
      </div>
      <h3>Daily requests · 30 days</h3>
      <div className={s.chart}>
        {days.map((day) => (
          <div
            key={day}
            title={day + ' · ' + (d.daily?.[day] || 0)}
            style={{ height: Math.max(1, (100 * (d.daily?.[day] || 0)) / max) + '%' }}
          />
        ))}
      </div>
      <div className={s.row}>
        <small>{days[0]}</small>
        <small>Today</small>
      </div>
      <div className={s.grid}>
        {Object.entries({
          'By platform': Object.fromEntries(
            keys.map((k) => [platforms[k].name, d.platforms?.[k] || 0])
          ),
          'By version': d.versions,
          'Top referrers': d.referrers,
        }).map(([name, map]) => (
          <div className="max-h-48 overflow-y-auto" key={name}>
            <h3>{name}</h3>
            {map ? (
              Object.entries(map).map(([label, n]) => (
                <div className={s.row} key={label}>
                  <span>{label}</span>
                  <b>{n}</b>
                </div>
              ))
            ) : (
              <small>No requests yet</small>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
export function Playground({ listing }: { listing: { origin: string; releases: Release[] } }) {
  const [p, setP] = useState<Platform>('windows'),
    [out, setOut] = useState(''),
    [testing, setTesting] = useState(false);
  const root = listing.origin + '/api/v1/downloads',
    url = root + '/' + p,
    link = listing.origin + '/download/' + p;
  const active = listing.releases.find((r) => r.platform === p && r.status === 'published');
  const html = '<a href="' + link + '">Download for ' + platforms[p].name + '</a>';
  const snippets = {
    'Permanent link': link,
    'All platforms': root,
    'Platform metadata': url,
    'Installer redirect': url + '/file',
    HTML: html,
    JavaScript:
      "async function downloadEmate() {\n  const response = await fetch('" +
      url +
      "');\n  if (!response.ok) throw new Error('Download unavailable');\n  const { data } = await response.json();\n  if (data.available) window.location.assign(data.downloadUrl);\n}",
    React: 'export function Download() {\n  return ' + html + ';\n}',
    cURL: 'curl -fsS ' + url + '\ncurl -fL ' + link + ' -o emate.' + platforms[p].ext,
    'Current response preview': JSON.stringify(
      active
        ? { success: true, data: metadata(active, listing.origin) }
        : { success: false, error: 'Installer unavailable' },
      null,
      2
    ),
  };
  async function test() {
    setTesting(true);
    const start = performance.now();
    try {
      const res = await fetch('/api/v1/downloads/' + p, { cache: 'no-store' });
      const json = await res.json();
      setOut(
        'HTTP ' +
          res.status +
          ' · ' +
          Math.round(performance.now() - start) +
          ' ms\n' +
          JSON.stringify(json, null, 2)
      );
    } catch {
      setOut('Request failed');
    } finally {
      setTesting(false);
    }
  }
  return (
    <section className={s.panel}>
      <h2>API Integration</h2>
      <div className={s.actions}>
        {keys.map((k) => (
          <button
            key={k}
            disabled={testing}
            className={p === k ? s.primary : ''}
            onClick={() => {
              setP(k);
              setOut('');
            }}
          >
            {platforms[k].name}
          </button>
        ))}
        <button disabled={testing} onClick={test}>
          {testing ? 'Testing…' : 'Test metadata API'}
        </button>
      </div>
      {out && <pre aria-live="polite">{out}</pre>}
      {Object.entries(snippets).map(([label, code]) => (
        <details key={label} open={label === 'Permanent link'}>
          <summary>{label}</summary>
          <pre>{code}</pre>
          <div className={s.actions}>
            <button onClick={() => copy(code)}>Copy {label}</button>
          </div>
        </details>
      ))}
    </section>
  );
}
