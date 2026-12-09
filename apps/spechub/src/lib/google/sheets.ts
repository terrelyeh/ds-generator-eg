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

function cellToCleanValue(cell: SheetCell | undefined | null): string | number | "" {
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

  // Walk runs and keep only non-strikethrough segments
  let result = "";
  for (let i = 0; i < runs.length; i++) {
    const start = runs[i].startIndex ?? 0;
    const end = i + 1 < runs.length ? (runs[i + 1].startIndex ?? text.length) : text.length;
    const isStrike = runs[i].format?.strikethrough === true;
    if (!isStrike) result += text.slice(start, end);
  }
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
      return cells.map((c) => cellToCleanValue(c as SheetCell));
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

  // 2 API calls: fetch both tabs in parallel. Strikethrough-filtering
  // helper ensures PM-deprecated text never reaches the PDF.
  const [detail, overview] = await Promise.all([
    fetchTabRowsFiltered(sheets, sheetId, detailName),
    fetchTabRowsFiltered(sheets, sheetId, overviewName),
  ]);
  const detailRows = detail.rows;
  const overviewRows = overview.rows;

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
    if (overviewModels.size > 0 && !overviewModels.has(modelNum)) {
      console.warn(`[sheets] "${modelNum}" not in Web Overview — skipping (not a catalog product).`);
      continue;
    }

    if (seenModels.has(modelNum)) {
      console.warn(
        `[sheets] Model "${modelNum}" appears in multiple columns; skipping ` +
          `column ${col} (already imported from an earlier column). ` +
          `Fix the Sheet by removing the duplicate column.`
      );
      continue;
    }
    seenModels.add(modelNum);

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

  return results;
}
