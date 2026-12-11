/**
 * The sheet problems one product's columns show, as warnings.
 *
 * Shared by /api/sync (which stores and notifies) and /api/health/check
 * (the health page's 立即檢查, which only stores), so a problem reads the
 * same whichever of the two found it — and the two can't drift apart.
 */
import type { LayoutFinding, SheetProduct } from "@/lib/google/sheets";
import { findDuplicateSections } from "@/lib/sync/spec-diff";
import { findMissingRequired, findStyleHits, type SpecChecks } from "@/lib/sync/spec-checks";
import type { FoundWarning, StoredWarningKind } from "@/lib/sync/warning-store";

/** Kinds found from the sheet alone, every time it is read. */
export const SHEET_KINDS: StoredWarningKind[] = ["duplicate_section", "unlabeled_row", "hidden_column", "hidden_row"];
/** Kinds that also need the rules from Settings — only checked when they loaded. */
export const RULE_KINDS: StoredWarningKind[] = ["missing_required", "style"];
/**
 * Kinds about the sheet's layout — only a whole-line read sees them. When a
 * layout problem blocks the read, only "layout" is checked: nothing else
 * was looked at, so nothing else may be resolved.
 */
export const LAYOUT_KINDS: StoredWarningKind[] = ["layout", "duplicate_model", "not_in_overview"];

/**
 * Suggestions: stored and shown on the health page, but not counted on the
 * badge and not sent to Telegram or the Sync toast. Everything else makes
 * the datasheet print wrong, or breaks a rule the team set, and must be fixed.
 * A model missing from the overview tab is often deliberate (not launched
 * yet), so it is a suggestion too.
 */
export const isSuggestion = (kind: string) => kind === "style" || kind === "not_in_overview";

/**
 * A warning about the whole line (a tab, a header row) is stored under this
 * product_name. sync_warnings is unique on (product_name, kind, key), so it
 * carries the line's name; "@" keeps it from ever matching a model number.
 */
export const lineScope = (productLine: string) => `@${productLine}`;
export const isLineScope = (productName: string) => productName.startsWith("@");

/** The layout findings of one whole-line read, as warnings. */
export function layoutWarnings(productLine: string, layout: LayoutFinding[]): FoundWarning[] {
  return layout.map((f) => ({
    product_line: productLine,
    product_name: f.model ?? lineScope(productLine),
    kind: f.kind,
    key: f.key,
    message: f.message,
  }));
}

/**
 * The line came back much smaller than SpecHub knows it: a layout change
 * the checks above did not recognise (a renamed row, models moved to a new
 * tab) usually shows up here first. Compared with the line's ACTIVE products,
 * so a retired model does not count.
 */
export function countDropWarning(productLine: string, readCount: number, activeCount: number): FoundWarning | null {
  const dropped = readCount === 0 ? activeCount > 0 : activeCount >= 4 && readCount * 2 <= activeCount;
  if (!dropped) return null;
  return {
    product_line: productLine,
    product_name: lineScope(productLine),
    kind: "layout",
    key: "count",
    message: `這次只從規格表讀到 ${readCount} 台，SpecHub 上這條線有 ${activeCount} 台上架中。規格表的版型可能被改過（分頁、型號列、欄位位置），請對照原本的格式檢查`,
  };
}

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
      // A format rule's pattern is a regex: name the fix instead, and the
      // places quote what was matched. The title stays the same for every
      // model, so the health page still groups one item per rule.
      const title =
        hit.rule.match_mode === "pattern" ? `格式：${hit.rule.replacement}` : `「${hit.rule.pattern}」應寫成「${hit.rule.replacement}」`;
      add("style", `rule:${hit.rule.id}`, `${title}（${hit.where.join("、")}）`);
    }
  }

  return found;
}
