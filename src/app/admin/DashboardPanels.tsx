'use client';

import React from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

export function formatRelTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return `${Math.floor(diff)}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatAbsTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export const STATUS_RING: Record<string, string> = {
  healthy: 'bg-emerald-500/10 text-emerald-700 border border-emerald-500/25',
  warning: 'bg-amber-500/10 text-amber-700 border border-amber-500/25',
  critical: 'bg-red-500/10 text-red-700 border border-red-500/25',
};

export const STATUS_DOT: Record<string, string> = {
  healthy: 'bg-emerald-400',
  warning: 'bg-amber-400',
  critical: 'bg-red-400',
};

// ─── Sub-components ───────────────────────────────────────────────────────────

export function StatCard({
  label,
  value,
  icon: Icon,
  accent = 'default',
  sub,
}: {
  label: string;
  value: number | string;
  icon: React.ElementType;
  accent?: 'default' | 'blue' | 'purple' | 'amber';
  sub?: string;
}) {
  const accentMap: Record<string, string> = {
    default: 'text-emerald-700',
    blue: 'text-blue-700',
    purple: 'text-violet-700',
    amber: 'text-amber-700',
  };
  const bgMap: Record<string, string> = {
    default: 'bg-emerald-500/10',
    blue: 'bg-blue-500/10',
    purple: 'bg-violet-500/10',
    amber: 'bg-amber-500/10',
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg shadow-slate-900/5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-600">{label}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${bgMap[accent]}`}>
          <Icon size={16} className={accentMap[accent]} />
        </span>
      </div>
      <div className="text-3xl font-bold text-slate-900 tabular-nums">{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function DetailStat({
  label,
  value,
  note,
}: {
  label: string;
  value: string | number;
  note: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm shadow-slate-900/[0.02]">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{value}</div>
      <div className="mt-0.5 truncate text-[11px] text-slate-500">{note}</div>
    </div>
  );
}

export function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

export function LiveBadge({ updatedAt }: { updatedAt: string | null }) {
  return (
    <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
      {updatedAt ? `Updated ${formatRelTime(updatedAt)}` : 'Live'}
    </div>
  );
}

export function EmptyRow({ cols, label }: { cols: number; label?: string }) {
  return (
    <tr>
      <td colSpan={cols} className="px-4 py-8 text-center text-sm text-slate-500">
        {label ?? 'No data yet'}
      </td>
    </tr>
  );
}

export async function postAdminAction(payload: Record<string, unknown>) {
  const response = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.ok) {
    throw new Error(data?.error || `Admin action failed (${response.status}).`);
  }
  return data;
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
