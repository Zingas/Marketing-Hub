import type { Asset } from "./types";

/** About what can stream through the hub in one go without timing out. */
export const MAX_ZIP_BYTES = 1024 * 1024 * 1024;

/** Google Docs have no size until they're exported, so they count as a few megabytes. */
export const sizeOf = (files: Pick<Asset, "size">[]) => files.reduce((n, f) => n + (f.size ?? 3_000_000), 0);
