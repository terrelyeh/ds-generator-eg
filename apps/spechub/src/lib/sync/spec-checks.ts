/**
 * Rules people keep in Settings and the health check applies to each model's
 * sheet columns (migration 00065):
 *
 *   - spec_style_rules: a wrong spelling and its fix. A suggestion.
 *   - required_specs:   a category (or one row in it) a line must have.
 *
 * The matching is pure so it can be tested without a sheet or a database;
 * `loadSpecChecks` is the one read, done once per sync run.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { logIfDbError } from "@eg/db/errors";
import type { SheetProduct } from "@/lib/google/sheets";

export interface StyleRule {
  id: number;
  pattern: string;
  replacement: string;
  match_mode: "text" | "word";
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

/** Exported for tests. */
export function ruleMatches(rule: StyleRule, text: string): boolean {
  if (!text) return false;
  if (rule.match_mode === "text") return text.includes(rule.pattern);
  // Whole word, any case: "Filitering" but not "Prefilitering…", and
  // "complaint" too. Letters/digits on either side make it part of a word.
  const re = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(rule.pattern)}(?![A-Za-z0-9])`, "i");
  return re.test(text);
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
    const where = [...new Set(texts.filter((t) => ruleMatches(rule, t.text)).map((t) => t.where.replace(/\s+/g, " ").trim()))];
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
