export function isComplete(reason: string | null, done: boolean) {
  return reason === 'stop' || (!reason && done);
}

export function retrievalDepth(query: string) {
  return /\b(compare|contrast|summari[sz]e|overview|across|entire|chapters|synthesis)\b/i.test(
    query
  )
    ? 10
    : 4;
}

// Short-lived per-worker observations. Keep the configured primary unless it failed recently.
const health = new Map<string, { latency: number; retryAfter: number }>();
export function observeModel(id: string, latency: number, ok: boolean) {
  if (health.size >= 128) health.delete(health.keys().next().value!);
  health.set(id, { latency, retryAfter: ok ? 0 : Date.now() + 60000 });
}
export function rankModels(ids: string[]) {
  const now = Date.now();
  const score = (id: string) => {
    const stat = health.get(id);
    if (stat && stat.retryAfter > now) return Infinity;
    return id === ids[0] ? -1 : (stat?.latency ?? 8000);
  };
  return [...new Set(ids)].sort((a, b) => score(a) - score(b));
}

export function citedPassages<T extends { chunkId?: string | number; sourceFileName: string }>(
  answer: string,
  candidates: T[]
) {
  const ids = new Set(Array.from(answer.matchAll(/\[Passage: ([^\]\n]+)\]/g), (m) => m[1]));
  return candidates.filter((c) => c.chunkId != null && ids.has(String(c.chunkId)));
}
