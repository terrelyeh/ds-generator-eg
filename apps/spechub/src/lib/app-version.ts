/**
 * Which build this code came from. Both values are inlined by `env` in
 * next.config.ts, so an open tab keeps the ones it was loaded with while
 * /api/version answers with the ones deployed now.
 */
export const APP_VERSION_ID = process.env.APP_VERSION_ID ?? "";
export const APP_BUILT_AT = process.env.APP_BUILT_AT ?? "";

// Fixed zone: the server renders in UTC, the reader in Taipei (see format-date.ts).
const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Taipei",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The build time doubles as the version number: `2026.12.22`, `2026-12-22 21:45`. */
export function describeBuild(builtAt: string): { version: string; updatedAt: string } | null {
  const d = new Date(builtAt);
  if (!builtAt || Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(parts.formatToParts(d).map((x) => [x.type, x.value]));
  return {
    version: `${p.year}.${p.month}.${p.day}`,
    updatedAt: `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`,
  };
}

/** Is `deployed` (whatever /api/version sent back) a different build from ours? */
export function isNewVersion(current: string, deployed: unknown): deployed is string {
  return current !== "" && typeof deployed === "string" && deployed !== "" && deployed !== current;
}
