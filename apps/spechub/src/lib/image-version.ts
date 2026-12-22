import { createHash } from "crypto";

/**
 * Public image URL with a content fingerprint (`?v=…`).
 *
 * Product images live at a fixed Storage path and are overwritten in place,
 * so the URL used to stay the same when the picture changed — and Storage
 * serves it with `max-age=3600`. A PM could resync successfully and keep
 * looking at the old picture for an hour with nothing saying so.
 *
 * Hashing the bytes (rather than stamping the time) means an unchanged image
 * keeps its URL, so "did this resync change anything?" is a string compare.
 */
export function versionedImageUrl(publicUrl: string, bytes: Uint8Array): string {
  const v = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  return `${publicUrl.split("?")[0]}?v=${v}`;
}
