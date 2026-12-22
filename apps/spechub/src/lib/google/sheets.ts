import { google } from "googleapis";
import { getGoogleAuth } from "@eg/google/auth";
import { parseFeatureGroups, type SeriesFeatureGroup } from "./sheets-extra";

/**
 * Category detection rule (pattern-based, no hardcoded list):
 *
 *   A row is a CATEGORY HEADER if column A has text AND every cell from
 *   column B onwards is empty or just "-". Otherwise it's a SPEC ITEM
 *   row (label + at least one model has a value).
 *
 * Replaces the old hardcoded SPEC_CATEGORIES whitelist, which silently
 * lost categories the PM hadn't named exactly like the Python port
 * (e.g. "Environmental & Physical", "Device Dimensions & Weight", and
 * almost every AP sheet's categories).
 *
 * PM rule: to introduce a new category, put its name in column A and
 * leave ALL model columns empty on that row. Don't put spaces or dashes
 * in the model cells.
 */

export interface SheetSpecItem {
  label: string;
  value: string;
}

export interface SheetSpecSection {
  category: string;
  items: SheetSpecItem[];
}

export interface SheetProduct {
  model_name: string;
  subtitle: string;
  full_name: string;
  overview: string;
  headline: string;
  features: string[];
  status: string;
  /** From the optional "DS Feature Groups" row — grouped marketing features
   *  for chip-style datasheet covers (DC navy layout). null when the sheet
   *  has no such row; the layout then falls back to flat `features`. */
  ds_features: SeriesFeatureGroup[] | null;
  /** From the optional "Spec Footnote" row — the "*Note: …" lines printed
   *  under the spec table, one per line, marker included. "" when the sheet
   *  has no such row or the model's cell is empty; the datasheet then falls
   *  back to the product line's own footnote. */
  spec_notes: string;
  spec_sections: SheetSpecSection[];
  /** Detail Specs rows where column A is empty but this model has a value.
   *  The parser can't place a value without a label, so it skips the row —
   *  sync reports these as warnings. See findUnlabeledValueRows. */
  unlabeled_rows: UnlabeledValueRow[];
  /** Hidden columns/rows whose content still reaches this model's datasheet.
   *  Sync reads hidden cells like any other, so a hidden half-written model
   *  publishes while the person checking the sheet can't see it. See
   *  findHiddenCells. */
  hidden: HiddenCell[];
}

export interface HiddenCell {
  /** Which tab: Detail Specs, or the overview tab (headline, features…). */
  tab: "detail" | "overview";
  /** The tab's name as the PM sees it. */
  tabTitle: string;
  kind: "column" | "row";
  /** Column letter ("AE") or 1-based row number ("113"). */
  ref: string;
  /** The row's column-A label, or "" for a column. */
  label: string;
}

/** A tab's cells plus which columns/rows are hidden (0-based). */
export interface TabGrid {
  title: string;
  rows: unknown[][];
  hiddenCols: Set<number>;
  hiddenRows: Set<number>;
}

export interface UnlabeledValueRow {
  /** 1-based sheet row number, as the PM sees it. */
  row: number;
  /** The model's cell, shortened for a notification. */
  preview: string;
}

export interface SheetMetadata {
  last_modified: string | null;
  last_editor: string | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getCell(row: unknown[] | undefined, colIdx: number): string {
  if (!row || colIdx >= row.length) return "";
  const val = row[colIdx];
  if (val == null) return "";
  return String(val).trim();
}

/**
 * Extract a cell's displayed text with strikethrough runs STRIPPED.
 *
 * PMs sometimes strike through parts of a spec value or feature bullet
 * to mark content that's been deprecated but not yet deleted (e.g.
 * "1x Ground Screw Set" with strikethrough in Package Contents). That
 * text should NOT appear in the generated PDF. Google Sheets API returns
 * per-cell `textFormatRuns` — an array of {startIndex, format} entries
 * defining formatting runs across the cell text. We walk the runs and
 * drop any segment whose format.strikethrough === true.
 *
 * Line breaks are the exception. A strikethrough that covers only the
 * "\n" between two lines (left behind when a PM struck a line out and
 * later retyped or un-struck the text) is invisible in the sheet, but
 * dropping it glued the two neighbouring lines together: Cloud Switch
 * "Common L2 Features" printed "Multicast FilteringIGMP Snooping". So the
 * cell is cleaned line by line: struck characters are removed, a line whose
 * text was entirely struck is removed together with its line break, and a
 * struck line break between two surviving lines is kept.
 *
 * If no runs are present, the whole cell shares one format (from
 * `effectiveFormat.textFormat`). Runs always cover the full cell text
 * starting at index 0 per the Sheets API contract.
 */
interface SheetCell {
  formattedValue?: string | null;
  effectiveFormat?: {
    textFormat?: { strikethrough?: boolean | null } | null;
  } | null;
  textFormatRuns?: Array<{
    startIndex?: number | null;
    format?: { strikethrough?: boolean | null } | null;
  }> | null;
  userEnteredValue?: { numberValue?: number | null; stringValue?: string | null } | null;
}

/**
 * Invisible characters a paste can carry into a cell: zero-width space,
 * non-joiner, joiner, word joiner, and the byte-order mark.
 *
 * Only column A is cleaned, because column A is a KEY: spec labels and
 * categories are matched exactly against label translations, required
 * specs and the layout checks. Cloud AP's "LED Indicators" carried a
 * U+200B on all 29 models, so its translations had to be stored under the
 * invisible character too, and a PM could not fix the sheet without
 * silently breaking them (migration 00067 moved those keys). Values are
 * left alone: they are only printed, never matched.
 */
const ZERO_WIDTH = /[\u200B\u200C\u200D\u2060\uFEFF]/g;
export function stripZeroWidth(text: string): string {
  return text.replace(ZERO_WIDTH, "");
}

export function cellToCleanValue(cell: SheetCell | undefined | null): string | number | "" {
  if (!cell) return "";

  // Prefer raw numeric when present (matches UNFORMATTED_VALUE semantics
  // callers used to rely on — revision log dates, numeric spec values, etc).
  const numVal = cell.userEnteredValue?.numberValue;
  if (typeof numVal === "number" && (!cell.formattedValue || cell.formattedValue === String(numVal))) {
    return numVal;
  }

  const text = cell.formattedValue ?? "";
  if (!text) return "";

  const runs = cell.textFormatRuns;
  const defaultStrike = cell.effectiveFormat?.textFormat?.strikethrough === true;

  if (!runs || runs.length === 0) {
    return defaultStrike ? "" : text;
  }
  if (!runs.some((r) => r.format?.strikethrough === true)) return text;

  // Per UTF-16 code unit (the unit of startIndex): is it struck through?
  const struck = new Array<boolean>(text.length).fill(false);
  for (let i = 0; i < runs.length; i++) {
    if (runs[i].format?.strikethrough !== true) continue;
    const start = runs[i].startIndex ?? 0;
    const end = i + 1 < runs.length ? (runs[i + 1].startIndex ?? text.length) : text.length;
    for (let k = start; k < end && k < text.length; k++) struck[k] = true;
  }

  // Split into logical lines. A break is "\n", "\r\n" or a lone "\r";
  // each line remembers the break that followed it so \r\n survives as is.
  interface Line {
    kept: string;
    dropped: string;
    brk: string;
  }
  const lines: Line[] = [];
  let cur: Line = { kept: "", dropped: "", brk: "" };
  for (let k = 0; k < text.length; k++) {
    const ch = text[k];
    if (ch === "\n" || ch === "\r") {
      let brk = ch;
      if (ch === "\r" && text[k + 1] === "\n") {
        brk = "\r\n";
        k++;
      }
      cur.brk = brk;
      lines.push(cur);
      cur = { kept: "", dropped: "", brk: "" };
      continue;
    }
    if (struck[k]) cur.dropped += ch;
    else cur.kept += ch;
  }
  lines.push(cur);

  // A line whose visible text was entirely struck out goes away with its
  // break, so it leaves no blank line. Any other line keeps what was not
  // struck — including an intentional blank line, which has nothing struck.
  let result = "";
  let pendingBreak: string | null = null;
  for (const line of lines) {
    const fullyStruck = line.kept.trim() === "" && line.dropped.trim() !== "";
    if (fullyStruck) continue;
    if (pendingBreak !== null) result += pendingBreak;
    result += line.kept;
    pendingBreak = line.brk;
  }
  // Keep a trailing break only when the last line itself survived.
  const last = lines[lines.length - 1];
  if (pendingBreak && !(last.kept.trim() === "" && last.dropped.trim() !== "")) result += pendingBreak;
  return result;
}

/**
 * Fetch a tab's rows with strikethrough text filtered out. Replaces
 * the simpler `spreadsheets.values.get` call when we need the PDF to
 * reflect what the PM visually sees minus strikethrough content.
 * Returns rows in the same `unknown[][]` shape so existing parsers
 * don't need to change.
 */
async function fetchTabRowsFiltered(
  sheets: ReturnType<typeof google.sheets>,
  spreadsheetId: string,
  tabName: string,
): Promise<TabGrid> {
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    ranges: [`'${tabName}'`],
    includeGridData: true,
    // Keep response size small: only formatting fields we actually use.
    // The hidden flags ride on the same request — no extra read quota.
    fields:
      "sheets(data(rowData(values(formattedValue,userEnteredValue,effectiveFormat.textFormat.strikethrough,textFormatRuns)),columnMetadata(hiddenByUser),rowMetadata(hiddenByUser,hiddenByFilter)))",
  });

  const data = res.data.sheets?.[0]?.data?.[0];
  const rowData = data?.rowData ?? [];
  const hiddenCols = new Set<number>();
  (data?.columnMetadata ?? []).forEach((c, i) => {
    if (c.hiddenByUser) hiddenCols.add(i);
  });
  // A filter hides rows just as well as the menu does.
  const hiddenRows = new Set<number>();
  (data?.rowMetadata ?? []).forEach((r, i) => {
    if (r.hiddenByUser || r.hiddenByFilter) hiddenRows.add(i);
  });
  return {
    title: tabName,
    rows: rowData.map((row) => {
      const cells = row.values ?? [];
      return cells.map((c, i) => {
        const v = cellToCleanValue(c as SheetCell);
        // Column A is the key: labels, categories, "Model #". See stripZeroWidth.
        return i === 0 && typeof v === "string" ? stripZeroWidth(v) : v;
      });
    }),
    hiddenCols,
    hiddenRows,
  };
}

/**
 * Return ALL columns where `modelNumber` appears in the first 5 rows
 * (the model-number / model-name header band). Empty array if none.
 *
 * Sheets sometimes have the same model in two columns by accident
 * (PM dragged-out a duplicate). Returning all occurrences lets callers
 * decide whether to error, warn, or pick one deterministically.
 */
function findAllModelColumns(rows: unknown[][], modelNumber: string): number[] {
  const cols = new Set<number>();
  for (let r = 0; r < Math.min(rows.length, 5); r++) {
    for (let c = 0; c < rows[r].length; c++) {
      if (String(rows[r][c] ?? "").trim() === modelNumber) {
        cols.add(c);
      }
    }
  }
  return Array.from(cols).sort((a, b) => a - b);
}

function findModelColumn(rows: unknown[][], modelNumber: string): number | null {
  const cols = findAllModelColumns(rows, modelNumber);
  if (cols.length === 0) return null;
  if (cols.length > 1) {
    console.warn(
      `[sheets] Model "${modelNumber}" appears in ${cols.length} columns ` +
        `(positions: ${cols.join(", ")}). Using first occurrence (col ${cols[0]}). ` +
        `This causes inconsistent sync results — single-product sync uses the first column ` +
        `but full-line sync's last-wins loop may write a different one. ` +
        `Fix: remove the duplicate column from the Sheet's Detail Specs / Web Overview tab.`
    );
  }
  return cols[0];
}

function findRowByLabel(rows: unknown[][], label: string): number | null {
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i]?.[0] ?? "").trim() === label) return i;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Parse spec sections from Detail Specs tab
// ---------------------------------------------------------------------------

/**
 * True if column A is the ONLY cell with content in this row. Used to
 * detect category header rows — "Environmental & Physical" with every
 * model column completely empty.
 *
 * STRICT: "-" counts as a value (per the project convention it means
 * "not applicable" — still a meaningful marker). Only a totally empty
 * string makes a cell count as empty. This matters because some PMs
 * leave PoE rows blank for L3 switches; those rows would otherwise be
 * mistakenly treated as category headers. The PM fix is to put "-" in
 * not-applicable cells, or delete the row entirely.
 */
/**
 * Find the rightmost column index that has a model number in the "Model #"
 * row. Used to bound category detection — any column beyond this is a
 * non-spec column (Cloud Camera sheet has a Chinese translation column at
 * index 14 that was breaking isRowOnlyLabel detection).
 * Returns null if no Model # row found or all model cells empty.
 */
function findMaxModelColumn(rows: unknown[][]): number | null {
  for (const row of rows) {
    if (String(row?.[0] ?? "").trim() === "Model #") {
      let maxIdx = 0;
      for (let c = 1; c < row.length; c++) {
        const v = String(row[c] ?? "").trim();
        if (v) maxIdx = c;
      }
      return maxIdx > 0 ? maxIdx : null;
    }
  }
  return null;
}

function isRowOnlyLabel(row: unknown[] | undefined, maxCol = Infinity): boolean {
  if (!row || row.length <= 1) return true;
  const limit = Math.min(row.length, maxCol + 1);
  for (let c = 1; c < limit; c++) {
    const v = String(row[c] ?? "").trim();
    if (v) return false; // any content (including "-") → row has values
  }
  return true;
}

/** Index of the first row after "Technical Specifications" (0 if absent). */
function specStartRow(rows: unknown[][]): number {
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i]?.[0] ?? "").trim() === "Technical Specifications") return i + 1;
  }
  return 0;
}

/**
 * Spec rows where column A is empty but this model's cell has a value.
 *
 * parseSpecSections needs a label for every value, so it skips these rows
 * without a trace. On 2026-12-09 ECS5828P's certifications sat in such a row
 * under the "Compliance" header: sync succeeded, the datasheet had no
 * Compliance, and nobody could tell why. "-" is not a value (it means "not
 * applicable"), matching parseSpecSections.
 *
 * A merged label cell counts as empty below its first row — the API returns
 * the text only in the top cell. Cloud PDU and Station AP list several
 * Physical Interfaces that way, and those values are dropped too.
 */
export function findUnlabeledValueRows(rows: unknown[][], colIdx: number): UnlabeledValueRow[] {
  const found: UnlabeledValueRow[] = [];
  // Start below the header band. Not every sheet has a "Technical
  // Specifications" row (Broadband EOC says "Technical/Hardware
  // Specifications"), and above "Model #" sits an unlabeled family row
  // ("", "Outdoor", …) that is not a spec.
  const modelRow = findRowByLabel(rows, "Model #");
  const start = Math.max(specStartRow(rows), modelRow === null ? 0 : modelRow + 1);
  for (let i = start; i < rows.length; i++) {
    if (String(rows[i]?.[0] ?? "").trim()) continue;
    const value = getCell(rows[i], colIdx);
    if (!value || value === "-") continue;
    const flat = value.replace(/\s*\n\s*/g, " / ").trim();
    found.push({ row: i + 1, preview: flat.length > 40 ? `${flat.slice(0, 40)}…` : flat });
  }
  return found;
}

/** "A", "Z", "AA", "AE" for 0-based column indexes. */
export function columnLetter(idx: number): string {
  let s = "";
  for (let n = idx + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** The overview-tab rows parseOverviewData actually reads. */
function isOverviewReadLabel(label: string): boolean {
  const l = label.trim();
  if (!l) return false;
  return (
    l === "Model Name" ||
    l === "Model Description" ||
    l.includes("Headline") ||
    l.toLowerCase() === "status" ||
    l.includes("Overview") ||
    l.includes("Key Feature") ||
    l === "DS Feature Groups" ||
    l === "Spec Footnote"
  );
}

/** True when a column's header band (rows above and including `toRow`) says EOL. */
function isEolColumn(rows: unknown[][], col: number, toRow: number): boolean {
  for (let r = 0; r <= toRow && r < rows.length; r++) {
    if (/\bEOL\b/i.test(getCell(rows[r], col))) return true;
  }
  return false;
}

/**
 * Hidden columns/rows that still reach this model's datasheet.
 *
 * Only what prints counts: the model's own column (unless its header says
 * EOL), and a hidden row with a label and a real value for this model ("-"
 * prints nothing). In the overview tab only the rows parseOverviewData reads.
 * A hidden category header alone is not reported — its rows are, and a
 * section with every row hidden reports every row.
 *
 * Comparison tabs are deliberately not here: loadComparison and
 * loadCloudComparison SKIP hidden columns — hiding is how a PM keeps a model
 * out of the comparison table — so a hidden column there is not a problem.
 */
export function findHiddenCells(
  detail: TabGrid,
  detailCol: number,
  overview: TabGrid | null,
  overviewCol: number | null,
): HiddenCell[] {
  const found: HiddenCell[] = [];

  const modelRow = findRowByLabel(detail.rows, "Model #");
  if (detail.hiddenCols.has(detailCol) && !isEolColumn(detail.rows, detailCol, modelRow ?? 5)) {
    found.push({ tab: "detail", tabTitle: detail.title, kind: "column", ref: columnLetter(detailCol), label: "" });
  }
  const start = Math.max(specStartRow(detail.rows), modelRow === null ? 0 : modelRow + 1);
  for (const i of [...detail.hiddenRows].sort((a, b) => a - b)) {
    if (i < start) continue;
    const label = String(detail.rows[i]?.[0] ?? "").trim();
    const value = getCell(detail.rows[i], detailCol);
    if (!label || !value || value === "-") continue;
    found.push({ tab: "detail", tabTitle: detail.title, kind: "row", ref: String(i + 1), label });
  }

  if (overview && overviewCol !== null) {
    const ovModelRow = findRowByLabel(overview.rows, "Model #") ?? findRowByLabel(overview.rows, "Model Number");
    if (overview.hiddenCols.has(overviewCol) && !isEolColumn(overview.rows, overviewCol, ovModelRow ?? 5)) {
      found.push({ tab: "overview", tabTitle: overview.title, kind: "column", ref: columnLetter(overviewCol), label: "" });
    }
    for (const i of [...overview.hiddenRows].sort((a, b) => a - b)) {
      const label = String(overview.rows[i]?.[0] ?? "").trim();
      if (!isOverviewReadLabel(label) || !getCell(overview.rows[i], overviewCol)) continue;
      found.push({ tab: "overview", tabTitle: overview.title, kind: "row", ref: String(i + 1), label });
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Layout: is the sheet still in the shape sync reads?
// ---------------------------------------------------------------------------

/**
 * A layout problem. `model` null = the whole line (the tab, a header row).
 * `blocking` = sync cannot tell which column is which model, so it must not
 * read the line at all — reading it would import nonsense (on 2026-11-10 a
 * column inserted before A made Cloud AI-NVS read "X" and "V" as models).
 */
export interface LayoutFinding {
  model: string | null;
  kind: "layout" | "duplicate_model" | "not_in_overview";
  key: string;
  message: string;
  blocking?: boolean;
}

/** Where a label sits when it is not in column A: the first cell in the header band that equals it. */
function findLabelElsewhere(rows: unknown[][], label: string): { row: number; col: number } | null {
  for (let r = 0; r < Math.min(rows.length, 12); r++) {
    for (let c = 1; c < (rows[r]?.length ?? 0); c++) {
      if (String(rows[r][c] ?? "").trim() === label) return { row: r, col: c };
    }
  }
  return null;
}

/** First non-empty column-A values, to show a PM what is there instead. */
function columnASample(rows: unknown[][]): string {
  const seen: string[] = [];
  for (const row of rows.slice(0, 8)) {
    const v = String(row?.[0] ?? "").trim();
    if (v && !seen.includes(v)) seen.push(v);
    if (seen.length === 3) break;
  }
  return seen.map((v) => `「${v.slice(0, 20)}」`).join("");
}

/** The header rows of the Detail Specs tab sync relies on. */
export function findDetailLayoutIssues(detail: TabGrid): LayoutFinding[] {
  const out: LayoutFinding[] = [];
  const rows = detail.rows;
  if (findRowByLabel(rows, "Model #") === null) {
    // A near miss in column A ("Model #(Number)", Station AP): sync can't
    // find it by name and reads row 3 instead (loadLineFromSheet's
    // fallback). Right only while that row IS the model row.
    const near = rows.findIndex((r) => /^model\s*#/i.test(String(r?.[0] ?? "").trim()));
    if (near >= 0) {
      out.push({
        model: null,
        kind: "layout",
        key: "detail:model-row",
        blocking: near !== 2,
        message:
          near === 2
            ? `「${detail.title}」A 欄寫的是「${String(rows[near][0]).trim()}」，應該是「Model #」。現在剛好同步得到（找不到「Model #」時同步會讀第 3 列），但第 3 列一移動整條線就會讀錯，隱藏欄、A 欄空白這些檢查也會失準。請改成「Model #」`
            : `「${detail.title}」A 欄寫的是「${String(rows[near][0]).trim()}」，應該是「Model #」。同步找不到型號列，整條線都沒有同步。請改成「Model #」`,
      });
      if (near !== 2) return out;
    }
  }
  if (findRowByLabel(rows, "Model #") === null && !out.length) {
    const elsewhere = findLabelElsewhere(rows, "Model #");
    out.push({
      model: null,
      kind: "layout",
      key: "detail:model-row",
      blocking: true,
      message: elsewhere
        ? `「${detail.title}」的「Model #」在 ${columnLetter(elsewhere.col)} 欄，應該在 A 欄：A 欄前面多了一欄（A 欄現在是${columnASample(rows)}）。請把多的那一欄移到最後面或刪掉，這條線才同步得到型號`
        : `「${detail.title}」的 A 欄找不到「Model #」這一列，同步不知道每一欄是哪一台，整條線都沒有同步。請把型號那一列的 A 欄改回「Model #」`,
    });
    return out; // the other rows are moot until this is fixed
  }
  // No "Model Name" check: AI Server, Cloud AP and Transceiver put the
  // name in row 1 with column A empty, and sync reads row 1 by default.
  if (!rows.some((r) => String(r?.[0] ?? "").trim() === "Technical Specifications")) {
    out.push({
      model: null,
      kind: "layout",
      key: "detail:spec-start-row",
      message: `「${detail.title}」的 A 欄找不到「Technical Specifications」這一列，同步分不出規格從哪一列開始，表頭的列（Model Name、Model # 這些）會被當成規格印在 datasheet 上。請把規格開始前的那一列，A 欄改成「Technical Specifications」`,
    });
  }
  return out;
}

/** The overview tab's Model # row — without it every Detail Specs column counts as a catalog product. */
export function findOverviewLayoutIssues(overview: TabGrid): LayoutFinding[] {
  const rows = overview.rows;
  if (findRowByLabel(rows, "Model #") !== null || findRowByLabel(rows, "Model Number") !== null) return [];
  const elsewhere = findLabelElsewhere(rows, "Model #");
  return [
    {
      model: null,
      kind: "layout",
      key: "overview:model-row",
      message: elsewhere
        ? `「${overview.title}」的「Model #」在 ${columnLetter(elsewhere.col)} 欄，應該在 A 欄：A 欄前面多了一欄。請把多的那一欄移到最後面或刪掉`
        : `「${overview.title}」的 A 欄找不到「Model #」這一列，同步分不出哪些型號要上架，Detail Specs 的每一欄都會被同步。請把型號那一列的 A 欄改回「Model #」`,
    },
  ];
}

function parseSpecSections(rows: unknown[][], colIdx: number): SheetSpecSection[] {
  const sections: SheetSpecSection[] = [];
  let currentCategory: string | null = null;
  let currentItems: SheetSpecItem[] = [];

  const startRow = specStartRow(rows);

  // Cloud Camera sheet has extra columns past the last model (e.g. Chinese
  // translation column at index 14). Bound category detection to columns
  // that are actually model spec columns so those extras don't mask
  // category rows from isRowOnlyLabel.
  const maxModelCol = findMaxModelColumn(rows) ?? Infinity;

  for (let i = startRow; i < rows.length; i++) {
    const label = String(rows[i]?.[0] ?? "").trim();
    const value = getCell(rows[i], colIdx);

    if (!label) continue;

    // Pattern-based category detection: column A has text, all model
    // cells empty → category header. Works across all product lines
    // without maintaining a hardcoded whitelist.
    if (isRowOnlyLabel(rows[i], maxModelCol)) {
      if (currentCategory && currentItems.length > 0) {
        sections.push({ category: currentCategory, items: currentItems });
      }
      currentCategory = label;
      currentItems = [];
      continue;
    }

    // Spec item rows: skip if this particular model has no value for it
    if (!value || value === "-") continue;

    // Fallback: if no category has been set yet, create a "General" category.
    // This handles sheets where spec items start immediately after
    // "Technical Specifications" without a category header first.
    if (!currentCategory) {
      currentCategory = "General";
    }

    currentItems.push({ label, value });
  }

  if (currentCategory && currentItems.length > 0) {
    sections.push({ category: currentCategory, items: currentItems });
  }

  return sections;
}

// ---------------------------------------------------------------------------
// Parse overview data from Web Overview tab
// ---------------------------------------------------------------------------

/**
 * Phrases that mark the spec footnote row.
 *
 * Matched as a SUBSTRING of the normalised label, because these sheets label
 * rows bilingually on two lines inside one cell — the real label is
 * "Spec Footnote\n規格備註", and an exact match found nothing in all fifteen
 * sheets. Other labels in the tab are annotated the same way
 * ("Key Feature Lists\n(條列式功能，最多12項)").
 *
 * ⚠️ None of these may contain "Overview", "Key Feature" or "DS Feature": the
 * matchers for those rows are substring matches too, and whichever runs first
 * would claim the row.
 */
const SPEC_NOTE_LABELS = ["spec footnote", "spec note", "規格備註", "規格註記"];

/** True when this column-A label is the spec footnote row. */
export function isSpecFootnoteLabel(label: string): boolean {
  const normalised = label.trim().toLowerCase().replace(/\s+/g, " ");
  return SPEC_NOTE_LABELS.some((phrase) => normalised.includes(phrase));
}

function parseOverviewData(
  rows: unknown[][],
  colIdx: number
): { full_name: string; headline: string; overview: string; features: string[]; status: string; ds_features: SeriesFeatureGroup[] | null; spec_notes: string } {
  let full_name = "";
  let headline = "";
  let overview = "";
  let status = "active";
  let ds_features: SeriesFeatureGroup[] | null = null;
  let spec_notes = "";
  const features: string[] = [];

  // Build label → row index map
  const rowMap = new Map<string, number>();
  for (let i = 0; i < rows.length; i++) {
    const label = String(rows[i]?.[0] ?? "").trim();
    if (label) rowMap.set(label, i);
  }

  // Model Name (previously "Model Description" in some sheets)
  const descIdx = rowMap.get("Model Name") ?? rowMap.get("Model Description");
  if (descIdx !== undefined) {
    full_name = getCell(rows[descIdx], colIdx);
  }

  // Headline — exact match first, then tolerate decorated labels like
  // "(Headline)" (some sheets annotate the row name).
  let headlineIdx = rowMap.get("Headline");
  if (headlineIdx === undefined) {
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i]?.[0] ?? "").trim().includes("Headline")) {
        headlineIdx = i;
        break;
      }
    }
  }
  if (headlineIdx !== undefined) {
    headline = getCell(rows[headlineIdx], colIdx);
  }

  // Status (Active / Upcoming / Pending)
  for (const row of rows) {
    const label = String(row?.[0] ?? "").trim().toLowerCase();
    if (label === "status") {
      const val = getCell(row, colIdx).toLowerCase().trim();
      // "PVT" (production validation testing, 測試中) = not yet released → upcoming
      if (val === "upcoming" || val === "pvt") {
        status = "upcoming";
      } else if (val === "pending") {
        status = "pending";
      }
      break;
    }
  }

  // Overview — prefer "Single Overview" (MKT rewrite)
  for (const row of rows) {
    const label = String(row?.[0] ?? "").trim();
    if (label.includes("Single Overview")) {
      const val = getCell(row, colIdx);
      if (val) { overview = val; break; }
    }
  }
  if (!overview) {
    for (const row of rows) {
      const label = String(row?.[0] ?? "").trim();
      if (label.includes("Overview") && !label.includes("Single")) {
        const val = getCell(row, colIdx);
        if (val) { overview = val; break; }
      }
    }
  }

  // Features — single cell with newline-separated entries
  // Supports both "* Feature text" (bullet prefix) and plain lines.
  // NOTE: the exact label is "Key Feature Lists"; the guard below skips the
  // OPTIONAL "DS Feature Groups" row, which is parsed separately.
  for (const row of rows) {
    const label = String(row?.[0] ?? "").trim();
    if (label.includes("DS Feature")) continue;
    if (label.includes("Key Feature Lists") || label.includes("Key Feature")) {
      const cellValue = getCell(row, colIdx);
      if (cellValue) {
        for (const line of cellValue.split("\n")) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          // Strip leading bullet markers: *, •, -, etc.
          const text = trimmed.replace(/^[*•\-–]\s*/, "").trim();
          if (text) features.push(text);
        }
      }
      if (features.length > 0) break;
    }
  }

  // DS Feature Groups — optional grouped marketing features for chip-style
  // datasheet covers ("Chip | Bold Title:" + "- description" lines). The
  // website-facing "Key Feature Lists" row above stays untouched.
  for (const row of rows) {
    const label = String(row?.[0] ?? "").trim();
    if (label === "DS Feature Groups") {
      const cellValue = getCell(row, colIdx);
      if (cellValue) {
        const groups = parseFeatureGroups(cellValue);
        if (groups.length > 0) ds_features = groups;
      }
      break;
    }
  }

  // Spec Footnote — optional. One note per line, each carrying its own marker
  // (`*`, `**`) to match the marker the PM typed into the spec value itself.
  // Newlines are kept: the renderer prints one line per note.
  for (const row of rows) {
    if (isSpecFootnoteLabel(String(row?.[0] ?? ""))) {
      spec_notes = getCell(row, colIdx);
      break;
    }
  }

  return { full_name, headline, overview, features, status, ds_features, spec_notes };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Get sheet metadata (last modified time, last editor) using Drive API.
 */
export async function getSheetMetadata(sheetId: string): Promise<SheetMetadata> {
  const auth = getGoogleAuth();
  const drive = google.drive({ version: "v3", auth });

  const res = await drive.files.get({
    fileId: sheetId,
    fields: "modifiedTime,lastModifyingUser",
    supportsAllDrives: true,
  });

  return {
    last_modified: res.data.modifiedTime ?? null,
    last_editor: res.data.lastModifyingUser?.emailAddress ?? res.data.lastModifyingUser?.displayName ?? null,
  };
}

/**
 * List all model numbers from a sheet's Detail Specs tab.
 */
export async function listModelsFromSheet(
  sheetId: string,
  detailSpecsGid: string
): Promise<{ model_name: string; subtitle: string }[]> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: "v4", auth });

  // Get all sheet names to find the one matching the GID
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: sheetId,
    fields: "sheets.properties",
  });

  const targetSheet = meta.data.sheets?.find(
    (s) => String(s.properties?.sheetId) === detailSpecsGid
  );
  const sheetName = targetSheet?.properties?.title ?? "Detail Specs";

  const { rows } = await fetchTabRowsFiltered(sheets, sheetId, sheetName);
  if (rows.length < 2) return [];

  // Find "Model #" row and "Model Name" row
  const numRowIdx = findRowByLabel(rows, "Model #") ?? 2;
  const nameRowIdx = findRowByLabel(rows, "Model Name") ?? 0;
  const modelNumRow = rows[numRowIdx] ?? [];

  const models: { model_name: string; subtitle: string }[] = [];

  for (let col = 1; col < modelNumRow.length; col++) {
    const modelNum = String(modelNumRow[col] ?? "").trim();
    const modelName = getCell(rows[nameRowIdx], col);

    if (!modelNum || modelName.includes("Vivotek")) continue;

    models.push({ model_name: modelNum, subtitle: modelName });
  }

  return models;
}

/**
 * Load full product data for a specific model from Google Sheets.
 */
export async function loadProductFromSheets(
  sheetId: string,
  detailSpecsGid: string,
  overviewGid: string,
  modelNumber: string
): Promise<SheetProduct | null> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: "v4", auth });

  // Get sheet names
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: sheetId,
    fields: "sheets.properties",
  });

  const sheetsList = meta.data.sheets ?? [];
  const detailSheet = sheetsList.find(
    (s) => String(s.properties?.sheetId) === detailSpecsGid
  );
  const overviewSheet = sheetsList.find(
    (s) => String(s.properties?.sheetId) === overviewGid
  );

  const detailName = detailSheet?.properties?.title ?? "Detail Specs";
  const overviewName = overviewSheet?.properties?.title ?? "Web Overview";

  // Fetch both tabs in parallel. Using the strikethrough-filtering helper
  // so deprecated text ruled out by the PM doesn't leak into the PDF.
  const [detail, overview] = await Promise.all([
    fetchTabRowsFiltered(sheets, sheetId, detailName),
    fetchTabRowsFiltered(sheets, sheetId, overviewName),
  ]);
  const detailRows = detail.rows;
  const overviewRows = overview.rows;

  // Find model column in detail tab
  const detailCol = findModelColumn(detailRows, modelNumber);
  if (detailCol === null) return null;

  // Find model column in overview tab
  const overviewCol = findModelColumn(overviewRows, modelNumber);

  // Parse subtitle from "Model Name" row
  const nameRowIdx = findRowByLabel(detailRows, "Model Name") ?? 0;
  const subtitle = getCell(detailRows[nameRowIdx], detailCol);

  // Parse specs
  const spec_sections = parseSpecSections(detailRows, detailCol);
  const unlabeled_rows = findUnlabeledValueRows(detailRows, detailCol);

  // Parse overview
  let overviewData = { full_name: "", headline: "", overview: "", features: [] as string[], status: "active", ds_features: null as import("./sheets-extra").SeriesFeatureGroup[] | null, spec_notes: "" };
  if (overviewCol !== null) {
    overviewData = parseOverviewData(overviewRows, overviewCol);
  }

  return {
    model_name: modelNumber,
    subtitle,
    full_name: overviewData.full_name || subtitle,
    headline: overviewData.headline,
    overview: overviewData.overview,
    features: overviewData.features,
    status: overviewData.status,
    ds_features: overviewData.ds_features,
    spec_notes: overviewData.spec_notes,
    spec_sections,
    unlabeled_rows,
    hidden: findHiddenCells(detail, detailCol, overview, overviewCol),
  };
}

/**
 * Load ALL products from a sheet in batch — only 3 API calls total per product line.
 * Returns a map of model_name → SheetProduct.
 */
export async function loadAllProductsFromSheet(
  sheetId: string,
  detailSpecsGid: string,
  overviewGid: string
): Promise<Map<string, SheetProduct>> {
  return (await loadLineFromSheet(sheetId, detailSpecsGid, overviewGid)).products;
}

/**
 * The whole line, plus what is wrong with the sheet's layout. Same three
 * API calls as before — the layout checks read what was fetched anyway.
 *
 * A `blocking` finding comes back with NO products: when sync can't tell
 * which column is which model, importing anything would be importing
 * nonsense, and the caller must not treat the line as read.
 */
export async function loadLineFromSheet(
  sheetId: string,
  detailSpecsGid: string,
  overviewGid: string
): Promise<{ products: Map<string, SheetProduct>; layout: LayoutFinding[] }> {
  const layout: LayoutFinding[] = [];
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: "v4", auth });

  // 1 API call: get sheet tab names
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: sheetId,
    fields: "sheets.properties",
  });

  const sheetsList = meta.data.sheets ?? [];
  const detailSheet = sheetsList.find(
    (s) => String(s.properties?.sheetId) === detailSpecsGid
  );
  const overviewSheet = sheetsList.find(
    (s) => String(s.properties?.sheetId) === overviewGid
  );

  const detailName = detailSheet?.properties?.title ?? "Detail Specs";
  const overviewName = overviewSheet?.properties?.title ?? "Web Overview";
  // The tab the line is set up with is gone (deleted, or recreated with a
  // new gid). Sync falls back to the default tab name, which may or may not
  // be the right tab — say so either way.
  if (!detailSheet) {
    layout.push({
      model: null,
      kind: "layout",
      key: "detail:tab",
      message: `產品線設定的 Detail Specs 分頁（gid ${detailSpecsGid}）在規格表裡找不到，可能被刪掉或重建了。這次改讀名叫「${detailName}」的分頁；請 editor 到產品線設定更新分頁`,
    });
  }
  if (!overviewSheet) {
    layout.push({
      model: null,
      kind: "layout",
      key: "overview:tab",
      message: `產品線設定的 Overview 分頁（gid ${overviewGid}）在規格表裡找不到，可能被刪掉或重建了。這次改讀名叫「${overviewName}」的分頁；請 editor 到產品線設定更新分頁`,
    });
  }

  // 2 API calls: fetch both tabs in parallel. Strikethrough-filtering
  // helper ensures PM-deprecated text never reaches the PDF.
  let detail: TabGrid;
  let overview: TabGrid;
  try {
    [detail, overview] = await Promise.all([
      fetchTabRowsFiltered(sheets, sheetId, detailName),
      fetchTabRowsFiltered(sheets, sheetId, overviewName),
    ]);
  } catch (err) {
    // A missing tab is the sheet's layout; anything else (quota, network)
    // is the caller's error to report as before.
    if (!detailSheet || !overviewSheet) {
      for (const f of layout) {
        f.blocking = true;
        f.message = f.message.replace(/這次改讀名叫「[^」]*」的分頁；/, "也沒有預設名稱的分頁，整條線都沒有同步；");
      }
      return { products: new Map(), layout };
    }
    throw err;
  }
  const detailRows = detail.rows;
  const overviewRows = overview.rows;

  layout.push(...findDetailLayoutIssues(detail), ...findOverviewLayoutIssues(overview));
  if (layout.some((f) => f.blocking)) return { products: new Map(), layout };

  // Find "Model #" row to enumerate all model columns
  const numRowIdx = findRowByLabel(detailRows, "Model #") ?? 2;
  const nameRowIdx = findRowByLabel(detailRows, "Model Name") ?? 0;
  const modelNumRow = detailRows[numRowIdx] ?? [];

  // Only import models listed in the Web Overview tab — that's the curated
  // catalog. The Detail Specs tab can carry extra/example columns (e.g. an EOL
  // placeholder) that aren't real products. Guarded: if the overview has no
  // Model # row, fall back to importing every detail-specs column (legacy).
  const overviewModels = new Set<string>();
  for (const row of overviewRows) {
    // "Model Number" is a tolerated alias — the Orin Box sheet labels the
    // row that way instead of the standard "Model #".
    const gateLabel = String(row?.[0] ?? "").trim();
    if (gateLabel === "Model #" || gateLabel === "Model Number") {
      for (let c = 1; c < row.length; c++) {
        const m = String(row[c] ?? "").trim();
        if (m) overviewModels.add(m);
      }
      break;
    }
  }

  const results = new Map<string, SheetProduct>();
  // Track duplicates so we behave consistently with loadProductFromSheets
  // (which uses the first occurrence). Without this, the Map.set() loop
  // below silently let the LAST occurrence win — meaning full-line sync
  // and single-product sync could disagree on which column to read,
  // producing the "every other sync flips the value" ping-pong bug.
  const seenModels = new Set<string>();

  for (let col = 1; col < modelNumRow.length; col++) {
    const modelNum = String(modelNumRow[col] ?? "").trim();
    if (!modelNum) continue;

    // Skip detail-specs columns that aren't in the curated Web Overview list.
    // Often on purpose (a model not launched yet), so a suggestion — but a
    // PM who forgot the overview column would otherwise never find out.
    if (overviewModels.size > 0 && !overviewModels.has(modelNum)) {
      if (!isEolColumn(detailRows, col, numRowIdx) && !/\bEOL\b/i.test(modelNum)) {
        layout.push({
          model: modelNum,
          kind: "not_in_overview",
          key: "overview",
          message: `${modelNum} 在「${detail.title}」有（${columnLetter(col)} 欄），但「${overview.title}」沒有這台，所以沒有同步。要上架的話，在「${overview.title}」加上這台`,
        });
      }
      continue;
    }

    if (seenModels.has(modelNum)) {
      // Reported once below, with every column it sits in.
      continue;
    }
    seenModels.add(modelNum);

    // The same model in two columns: sync reads the first, so an edit made
    // in the other never shows up — the "every other sync flips" bug.
    const detailCols = modelNumRow
      .map((v, c) => (c > 0 && String(v ?? "").trim() === modelNum ? c : -1))
      .filter((c) => c > 0);
    const overviewCols = findAllModelColumns(overviewRows, modelNum);
    for (const [tab, title, cols] of [
      ["detail", detail.title, detailCols],
      ["overview", overview.title, overviewCols],
    ] as const) {
      if (cols.length < 2) continue;
      layout.push({
        model: modelNum,
        kind: "duplicate_model",
        key: tab,
        message: `「${title}」裡 ${modelNum} 出現在 ${cols.map(columnLetter).join("、")} 欄，同步只讀 ${columnLetter(cols[0])} 欄，改在其他欄的內容不會出現。刪掉多出來的那一欄`,
      });
    }

    const subtitle = getCell(detailRows[nameRowIdx], col);
    if (subtitle.includes("Vivotek")) continue;

    // Parse specs from cached detail data
    const spec_sections = parseSpecSections(detailRows, col);
    const unlabeled_rows = findUnlabeledValueRows(detailRows, col);

    // Parse overview from cached overview data
    const overviewCol = findModelColumn(overviewRows, modelNum);
    let overviewData = { full_name: "", headline: "", overview: "", features: [] as string[], status: "active", ds_features: null as import("./sheets-extra").SeriesFeatureGroup[] | null, spec_notes: "" };
    if (overviewCol !== null) {
      overviewData = parseOverviewData(overviewRows, overviewCol);
    }

    results.set(modelNum, {
      model_name: modelNum,
      subtitle,
      full_name: overviewData.full_name || subtitle,
      headline: overviewData.headline,
      overview: overviewData.overview,
      features: overviewData.features,
      status: overviewData.status,
      ds_features: overviewData.ds_features,
      spec_notes: overviewData.spec_notes,
      spec_sections,
      unlabeled_rows,
      hidden: findHiddenCells(detail, col, overview, overviewCol),
    });
  }

  return { products: results, layout };
}
