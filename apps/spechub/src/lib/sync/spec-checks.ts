/**
 * Rules people keep in Settings and the health check applies to each model's
 * sheet columns (migration 00065):
 *
 *   - spec_style_rules: a wrong spelling and its fix. A suggestion.
 *     Four ways to match (00065 + 00068):
 *       text       the exact characters, case-sensitive, anywhere (º, "° C")
 *       word       a whole word, any case (Filitering)
 *       word_case  a whole word, exact case (Ibs — but not lbs; IPSec — not IPsec)
 *       pattern    a regular expression, case-sensitive ("120mm": \d+mm\b).
 *                  `replacement` then says what to do, and the finding
 *                  quotes the text it matched, since the pattern itself
 *                  means nothing to a PM.
 *   - required_specs:   a category (or one row in it) a line must have.
 *
 * The matching is pure so it can be tested without a sheet or a database;
 * `loadSpecChecks` is the one read, done once per sync run.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { logIfDbError } from "@eg/db/errors";
import type { SheetProduct } from "@/lib/google/sheets";
import { patternError, type MatchMode } from "@/lib/sync/style-modes";

export { MATCH_MODES, MAX_PATTERN, isMatchMode, patternError, type MatchMode } from "@/lib/sync/style-modes";

export interface StyleRule {
  id: number;
  pattern: string;
  replacement: string;
  match_mode: MatchMode;
}

export interface RequiredSpec {
  id: number;
  category: string;
  /** null: the category must exist, with any rows. */
  label: string | null;
}

export interface SpecChecks {
  styleRules: StyleRule[];
  /** Enabled requirements by product line name. */
  requiredByLine: Map<string, RequiredSpec[]>;
}

/** What one rule matched in one model: the rule and where it appears. */
export interface StyleHit {
  rule: StyleRule;
  /** Where the text sits, as a PM finds it: a spec label, or "Headline". */
  where: string[];
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const compiled = new Map<string, RegExp | null>();

function regexOf(rule: StyleRule): RegExp | null {
  const key = `${rule.match_mode}\u0000${rule.pattern}`;
  if (compiled.has(key)) return compiled.get(key)!;
  let re: RegExp | null = null;
  // Whole word: "Filitering" but not "Prefilitering…". Letters/digits on
  // either side make it part of a word.
  const word = `(?<![A-Za-z0-9])${escapeRegExp(rule.pattern)}(?![A-Za-z0-9])`;
  if (rule.match_mode === "word") re = new RegExp(word, "i");
  else if (rule.match_mode === "word_case") re = new RegExp(word);
  else if (rule.match_mode === "pattern") re = patternError(rule.pattern) ? null : new RegExp(rule.pattern, "u");
  compiled.set(key, re);
  return re;
}

/** The text a rule matched in `text`, or null. Exported for tests. */
export function ruleMatch(rule: StyleRule, text: string): string | null {
  if (!text) return null;
  if (rule.match_mode === "text") return text.includes(rule.pattern) ? rule.pattern : null;
  const m = regexOf(rule)?.exec(text);
  return m ? m[0] : null;
}

/** Exported for tests. */
export function ruleMatches(rule: StyleRule, text: string): boolean {
  return ruleMatch(rule, text) !== null;
}

/** Every printed text of a model, with where it sits. */
function printedTexts(p: SheetProduct): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [
    { where: "Model Name", text: p.full_name },
    { where: "Headline", text: p.headline },
    { where: "Overview", text: p.overview },
    { where: "Key Features", text: p.features.join("\n") },
    { where: "Spec Footnote", text: p.spec_notes },
  ];
  for (const g of p.ds_features ?? []) {
    out.push({ where: "DS Feature Groups", text: JSON.stringify(g) });
  }
  for (const s of p.spec_sections) {
    out.push({ where: s.category, text: s.category });
    for (const it of s.items) out.push({ where: it.label, text: `${it.label}\n${it.value}` });
  }
  return out;
}

export function findStyleHits(p: SheetProduct, rules: StyleRule[]): StyleHit[] {
  const texts = printedTexts(p);
  const hits: StyleHit[] = [];
  for (const rule of rules) {
    const found: string[] = [];
    for (const t of texts) {
      const m = ruleMatch(rule, t.text);
      if (m === null) continue;
      const place = t.where.replace(/\s+/g, " ").trim();
      // A format rule shows what it matched: the regex says nothing to a PM.
      found.push(rule.match_mode === "pattern" ? `${place}「${m.replace(/\s+/g, " ").slice(0, 40)}」` : place);
    }
    const where = [...new Set(found)];
    if (where.length > 0) hits.push({ rule, where });
  }
  return hits;
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** Requirements this model does not meet. */
export function findMissingRequired(p: SheetProduct, required: RequiredSpec[]): RequiredSpec[] {
  return required.filter((req) => {
    const sections = p.spec_sections.filter((s) => norm(s.category) === norm(req.category));
    if (sections.length === 0) return true;
    if (req.label === null) return !sections.some((s) => s.items.length > 0);
    return !sections.some((s) => s.items.some((it) => norm(it.label) === norm(req.label!) && it.value.trim() && it.value.trim() !== "-"));
  });
}

/**
 * Read the enabled rules. Returns null on failure: the caller must then not
 * reconcile style / missing_required warnings — no rules read is not the
 * same as no problems, and resolving on it would clear every open one.
 */
export async function loadSpecChecks(supabase: SupabaseClient): Promise<SpecChecks | null> {
  try {
    const [rules, required] = await Promise.all([
      supabase.from("spec_style_rules").select("id, pattern, replacement, match_mode").eq("enabled", true).order("id"),
      supabase
        .from("required_specs")
        .select("id, category, label, product_lines(name)")
        .eq("enabled", true)
        .order("id"),
    ]);
    if (!logIfDbError("spec_style_rules load", rules) || !logIfDbError("required_specs load", required)) return null;

    const requiredByLine = new Map<string, RequiredSpec[]>();
    for (const r of (required.data ?? []) as unknown as {
      id: number;
      category: string;
      label: string | null;
      product_lines: { name: string } | null;
    }[]) {
      const line = r.product_lines?.name;
      if (!line) continue;
      requiredByLine.set(line, [...(requiredByLine.get(line) ?? []), { id: r.id, category: r.category, label: r.label }]);
    }
    return { styleRules: (rules.data ?? []) as StyleRule[], requiredByLine };
  } catch (err) {
    console.error("[spec checks] load threw:", err instanceof Error ? err.message : String(err));
    return null;
  }
}
