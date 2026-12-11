/**
 * How a spec_style_rules row matches (00065, 00068). No imports, so the
 * Settings editor (a client component) can use it as well as the sync.
 */
export const MATCH_MODES = ["text", "word", "word_case", "pattern"] as const;
export type MatchMode = (typeof MATCH_MODES)[number];
export const isMatchMode = (v: unknown): v is MatchMode => MATCH_MODES.includes(v as MatchMode);

/** Longest pattern a rule may have: enough for any format rule, short enough to read. */
export const MAX_PATTERN = 200;

/**
 * Why a 'pattern' rule cannot be saved, or null if it can. Checked by the
 * Settings API; a bad pattern that reaches the table anyway (SQL by hand)
 * matches nothing rather than breaking the sync.
 */
export function patternError(pattern: string): string | null {
  if (pattern.length > MAX_PATTERN) return `格式最多 ${MAX_PATTERN} 個字元`;
  let re: RegExp;
  try {
    re = new RegExp(pattern, "u");
  } catch {
    return "格式寫錯了，無法解讀（請檢查括號和反斜線）";
  }
  // One that can match empty text ("a*", "x?") matches every cell.
  if (re.test("")) return "這個格式連空白都會符合，會把每一格都標出來";
  return null;
}
