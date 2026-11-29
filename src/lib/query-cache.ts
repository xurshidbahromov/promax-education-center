// Lightweight, quota-safe localStorage cache for instant 0ms stale-while-revalidate UI

interface CacheEnvelope<T> {
  data: T;
  ts: number;
}

const MAX_ENTRY_CHARS = 350_000; // ~350KB safety cap per key to keep localStorage snappy

export function readLocalCache<T>(key: string, maxAgeMs = 15 * 60 * 1000): CacheEnvelope<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.ts !== "number" || parsed.data === undefined) return null;
    if (Date.now() - parsed.ts > maxAgeMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLocalCache<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  try {
    const payload = JSON.stringify({ data, ts: Date.now() } satisfies CacheEnvelope<T>);
    if (payload.length > MAX_ENTRY_CHARS) {
      // Skip storing oversized payloads (e.g., raw base64 blobs) to protect localStorage performance
      return;
    }
    window.localStorage.setItem(key, payload);
  } catch {
    // Ignore QuotaExceededError or private browsing restrictions
  }
}
