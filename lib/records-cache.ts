import type { Records } from "./tables";

// Kept apart from lib/records.ts so lib/sheet-write.ts can clear it without importing the reader.

export const recordsCache: { copy: { at: number; records: Records } | null; loading: Promise<Records> | null } = { copy: null, loading: null };

/** Drops the cached copy, so the next read sees changes the hub just wrote. */
export function invalidateRecords() {
  recordsCache.copy = null;
  recordsCache.loading = null;
}
