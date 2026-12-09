/**
 * The sheet problems one product's columns show, as warnings.
 *
 * Shared by /api/sync (which stores and notifies) and /api/health/check
 * (the health page's 立即檢查, which only stores), so a problem reads the
 * same whichever of the two found it — and the two can't drift apart.
 */
import type { SheetProduct } from "@/lib/google/sheets";
import { findDuplicateSections } from "@/lib/sync/spec-diff";
import type { FoundWarning } from "@/lib/sync/warning-store";

export function findSheetWarnings(productLine: string, modelName: string, sheet: SheetProduct): FoundWarning[] {
  const found: FoundWarning[] = [];

  // A section printed twice is a sheet mistake sync can't judge — the sheet
  // is the source of truth — so it stores it and says so. One warning per
  // repeated category, so each resolves on its own.
  for (const d of findDuplicateSections(sheet.spec_sections)) {
    found.push({
      product_line: productLine,
      product_name: modelName,
      kind: "duplicate_section",
      key: d.category,
      message: `規格表有重複分類：「${d.category}」出現 ${d.count} 次`,
    });
  }

  // A value in a row with no column-A label has nowhere to go, so the parser
  // drops it — the datasheet just lacks it, with no error.
  for (const u of sheet.unlabeled_rows) {
    found.push({
      product_line: productLine,
      product_name: modelName,
      kind: "unlabeled_row",
      key: String(u.row),
      message: `第 ${u.row} 列 A 欄沒有標籤（合併儲存格的下面幾列也算），這格沒有同步：「${u.preview}」`,
    });
  }

  return found;
}
