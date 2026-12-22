import { createHash } from "crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import path from "path";

/**
 * What SpecHub is built from — nothing else decides whether open tabs are
 * told "there is a new version". Every push to main redeploys BOTH apps, docs
 * syncs and EnGenie-only changes included; announcing those would teach
 * people to ignore the notice.
 */
const SOURCES = [
  "src",
  "public",
  "next.config.ts",
  "package.json",
  "../../package-lock.json",
  "../../packages/auth/src",
  "../../packages/db/src",
  "../../packages/google/src",
  "../../packages/llm/src",
];

const IGNORED = /\.test\.tsx?$|\.md$|(^|\/)\.DS_Store$/;

function filesUnder(target: string): string[] {
  if (!existsSync(target)) return [];
  if (!statSync(target).isDirectory()) return [target];
  return readdirSync(target).flatMap((name) => filesUnder(path.join(target, name)));
}

/** Fingerprint of the app's own source: same code in, same id out. */
export function sourceFingerprint(appDir: string, sources: string[] = SOURCES): string {
  const hash = createHash("sha256");
  const files = sources
    .flatMap((s) => filesUnder(path.join(appDir, s)))
    .filter((f) => !IGNORED.test(f))
    .sort();
  for (const file of files) {
    hash.update(path.relative(appDir, file)).update("\0").update(readFileSync(file)).update("\0");
  }
  return hash.digest("hex").slice(0, 12);
}
