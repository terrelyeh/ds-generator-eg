/**
 * The sheet problems one product's columns show, as warnings.
 *
 * Shared by /api/sync (which stores and notifies) and /api/health/check
 * (the health page's 立即檢查, which only stores), so a problem reads the
 * same whichever of the two found it — and the two can't drift apart.
 */
import type { SheetProduct } from "@/lib/google/sheets";
import { findDuplicateSections } from "@/lib/sync/spec-diff";
import { findMissingRequired, findStyleHits, type SpecChecks } from "@/lib/sync/spec-checks";
import type { FoundWarning, StoredWarningKind } from "@/lib/sync/warning-store";

/** Kinds found from the sheet alone, every time it is read. */
export const SHEET_KINDS: StoredWarningKind[] = ["duplicate_section", "unlabeled_row", "hidden_column", "hidden_row"];
/** Kinds that also need the rules from Settings — only checked when they loaded. */
export const RULE_KINDS: StoredWarningKind[] = ["missing_required", "style"];

/**
 * Suggestions: stored and shown on the health page, but not counted on the
 * badge and not sent to Telegram or the Sync toast. Everything else makes
 * the datasheet print wrong, or breaks a rule the team set, and must be fixed.
 */
export const isSuggestion = (kind: string) => kind === "style";

export function findSheetWarnings(
  productLine: string,
  modelName: string,
  sheet: SheetProduct,
  /** null when the rules could not be loaded: rule kinds are then skipped. */
  checks: SpecChecks | null,
): FoundWarning[] {
  const found: FoundWarning[] = [];
  const add = (kind: StoredWarningKind, key: string, message: string) =>
    found.push({ product_line: productLine, product_name: modelName, kind, key, message });

  // A section printed twice is a sheet mistake sync can't judge — the sheet
  // is the source of truth — so it stores it and says so. One warning per
  // repeated category, so each resolves on its own.
  for (const d of findDuplicateSections(sheet.spec_sections)) {
    add("duplicate_section", d.category, `規格表有重複分類：「${d.category}」出現 ${d.count} 次`);
  }

  // A value in a row with no column-A label has nowhere to go, so the parser
  // drops it — the datasheet just lacks it, with no error.
  for (const u of sheet.unlabeled_rows) {
    add(
      "unlabeled_row",
      String(u.row),
      `第 ${u.row} 列 A 欄沒有標籤（合併儲存格的下面幾列也算），這格沒有同步：「${u.preview}」`,
    );
  }

  // Hidden cells still print. Key carries the tab so the same column letter
  // in Detail Specs and the overview tab are two places.
  for (const h of sheet.hidden) {
    if (h.kind === "column") {
      add("hidden_column", `${h.tab}:${h.ref}`, `「${h.tabTitle}」的 ${h.ref} 欄被隱藏，但這台照樣會同步、印在 datasheet 上`);
    } else {
      add("hidden_row", `${h.tab}:${h.ref}`, `「${h.tabTitle}」第 ${h.ref} 列被隱藏，但內容照樣會印在 datasheet 上：「${h.label.slice(0, 40)}」`);
    }
  }

  if (checks) {
    // A model still being written (Status: Pending) is unfinished by
    // definition; a missing section there is not news.
    if (sheet.status !== "pending") {
      for (const req of findMissingRequired(sheet, checks.requiredByLine.get(productLine) ?? [])) {
        const what = req.label ? `「${req.category}」分類下的「${req.label}」` : `「${req.category}」分類`;
        add("missing_required", req.label ? `${req.category} / ${req.label}` : req.category, `缺少必填規格：${what}`);
      }
    }
    for (const hit of findStyleHits(sheet, checks.styleRules)) {
      add("style", `rule:${hit.rule.id}`, `「${hit.rule.pattern}」應寫成「${hit.rule.replacement}」（${hit.where.join("、")}）`);
    }
  }

  return found;
}
