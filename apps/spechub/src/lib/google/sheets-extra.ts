import { google } from "googleapis";
import { getGoogleAuth } from "@eg/google/auth";
import type { LayoutFinding } from "./sheets";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function cell(row: unknown[] | undefined, col: number): string {
  if (!row || col >= row.length) return "";
  const val = row[col];
  if (val == null) return "";
  return String(val).trim();
}

/**
 * Resolve a GID to its tab name within a spreadsheet.
 */
async function resolveTabName(
  sheetId: string,
  gid: string
): Promise<string | null> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: "v4", auth });
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: sheetId,
    fields: "sheets.properties",
  });
  const tab = meta.data.sheets?.find(
    (s) => String(s.properties?.sheetId) === gid
  );
  return tab?.properties?.title ?? null;
}

/**
 * Fetch all rows from a tab.
 */
async function fetchTab(
  sheetId: string,
  tabName: string
): Promise<unknown[][]> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: "v4", auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `'${tabName}'`,
    valueRenderOption: "UNFORMATTED_VALUE",
  });
  return (res.data.values ?? []) as unknown[][];
}

/**
 * Get hidden column indices for a specific tab using Sheets metadata API.
 * Returns a Set of 0-based column indices that are hidden.
 */
async function getHiddenColumns(
  sheetId: string,
  gid: string
): Promise<Set<number>> {
  const auth = getGoogleAuth();
  const sheets = google.sheets({ version: "v4", auth });
  const meta = await sheets.spreadsheets.get({
    spreadsheetId: sheetId,
    fields: "sheets(properties,data.columnMetadata)",
  });

  const targetSheet = meta.data.sheets?.find(
    (s) => String(s.properties?.sheetId) === gid
  );
  if (!targetSheet?.data?.[0]?.columnMetadata) return new Set();

  const hidden = new Set<number>();
  for (let i = 0; i < targetSheet.data[0].columnMetadata.length; i++) {
    if (targetSheet.data[0].columnMetadata[i].hiddenByUser) {
      hidden.add(i);
    }
  }
  return hidden;
}

// ---------------------------------------------------------------------------
// Comparison (full spec comparison)
// ---------------------------------------------------------------------------

export interface SheetComparisonItem {
  model_name: string;
  category: string;
  label: string;
  value: string;
}

export async function loadComparison(
  sheetId: string,
  gid: string
): Promise<{ models: string[]; items: SheetComparisonItem[] }> {
  const tabName = await resolveTabName(sheetId, gid);
  if (!tabName) return { models: [], items: [] };

  // Fetch rows + hidden column info in parallel
  const [rows, hiddenCols] = await Promise.all([
    fetchTab(sheetId, tabName),
    getHiddenColumns(sheetId, gid),
  ]);
  if (rows.length < 3) return { models: [], items: [] };

  // Find the "Model #" or "Model Name" row to get model columns
  let modelRow = -1;
  let modelNameRow = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const label = cell(rows[i], 0).toLowerCase();
    const label1 = cell(rows[i], 1).toLowerCase();
    if (label === "model #" || label1 === "model #") {
      modelRow = i;
    }
    if (label === "model name" || label1 === "model name") {
      modelNameRow = i;
    }
  }

  // Determine which row has the model identifiers
  const idRow = modelRow >= 0 ? modelRow : modelNameRow >= 0 ? modelNameRow : 2;
  const startCol = cell(rows[idRow], 0) ? 0 : 1; // some sheets have empty col A

  // Collect model names from the header row, skipping hidden columns
  const models: string[] = [];
  const modelCols: number[] = [];
  for (let c = startCol; c < (rows[idRow]?.length ?? 0); c++) {
    if (hiddenCols.has(c)) continue; // skip hidden columns
    const m = cell(rows[idRow], c);
    if (m && m !== "Model #" && m !== "Model Name" && !m.includes("Model")) {
      models.push(m);
      modelCols.push(c);
    }
  }

  // Parse spec data using DYNAMIC category detection.
  // A category row = has text in col A but ALL model columns are empty.
  // A data row = has text in col A AND at least one model column has a value.
  const items: SheetComparisonItem[] = [];
  let currentCategory = "";

  // Skip known non-category labels in the header area
  const skipLabels = new Set(["model #", "model name", "model", "subtitle"]);

  for (let i = idRow + 1; i < rows.length; i++) {
    const label = cell(rows[i], 0) || cell(rows[i], 1);
    if (!label) continue;
    if (skipLabels.has(label.toLowerCase())) continue;

    // Check if ANY model column has ANY text at all (even "-").
    // A real category header row has completely blank model columns.
    // "-" means "not applicable" and counts as data — it's NOT a blank cell.
    let hasAnyText = false;
    for (const col of modelCols) {
      const val = cell(rows[i], col);
      if (val) {
        hasAnyText = true;
        break;
      }
    }

    if (!hasAnyText) {
      // Category header row — all model columns are completely blank
      currentCategory = label;
      continue;
    }

    // Data row — belongs to current category
    if (!currentCategory) {
      // If no category yet, use a generic fallback
      currentCategory = "General";
    }

    for (let m = 0; m < models.length; m++) {
      const value = cell(rows[i], modelCols[m]);
      if (value && value !== "-") {
        items.push({
          model_name: models[m],
          category: currentCategory,
          label,
          value,
        });
      }
    }
  }

  return { models, items };
}

// ---------------------------------------------------------------------------
// Cloud Comparison (summary table)
// ---------------------------------------------------------------------------

export interface SheetCloudComparison {
  model_name: string;
  label: string;
  specs: Record<string, string>;
}

export async function loadCloudComparison(
  sheetId: string,
  gid: string
): Promise<SheetCloudComparison[]> {
  const tabName = await resolveTabName(sheetId, gid);
  if (!tabName) return [];

  // Fetch rows + hidden column info in parallel
  const [rows, hiddenCols] = await Promise.all([
    fetchTab(sheetId, tabName),
    getHiddenColumns(sheetId, gid),
  ]);
  if (rows.length < 2) return [];

  // Row 0 is headers — build visible header list
  const allHeaders = rows[0].map((h) => String(h ?? "").trim().replace(/\n/g, " "));

  // Find Model and Label columns (even if hidden, we still need them for identification)
  const modelCol = allHeaders.findIndex(
    (h) => h.toLowerCase() === "model" || h.toLowerCase() === "model #" || h.toLowerCase() === "model name"
  );
  const labelCol = allHeaders.findIndex((h) => h.toLowerCase() === "label");

  if (modelCol < 0) return [];

  // Build list of visible spec columns (skip hidden, model, label columns)
  const specCols: number[] = [];
  for (let c = 0; c < allHeaders.length; c++) {
    if (c === modelCol || c === labelCol) continue;
    if (hiddenCols.has(c)) continue; // skip hidden columns
    if (allHeaders[c]) specCols.push(c);
  }

  const results: SheetCloudComparison[] = [];
  for (let i = 1; i < rows.length; i++) {
    const model = cell(rows[i], modelCol);
    if (!model) continue;

    const label = labelCol >= 0 ? cell(rows[i], labelCol) : "";
    const specs: Record<string, string> = {};

    for (const c of specCols) {
      const val = cell(rows[i], c);
      if (val && val !== "-") {
        specs[allHeaders[c]] = val;
      }
    }

    results.push({ model_name: model, label, specs });
  }

  return results;
}

// ---------------------------------------------------------------------------
// Grouped datasheet features ("DS Feature Groups" row — DC navy layout)
// NOTE: identical helper exists on feat/edge-ai-box (series datasheets);
// keep implementations in sync when the branches merge.
// ---------------------------------------------------------------------------

export interface SeriesFeatureGroup {
  /** Group title, e.g. "Performance | Efficient Edge Compute" —
   *  "Chip | Bold Title" split happens at render time. */
  title: string;
  bullets: string[];
}

/**
 * Parse a grouped-features cell. Contract: a line ending with ":" starts a
 * group; lines starting with a bullet marker ("-", "•", "*", "–") are
 * bullets of the current group. A plain line also starts a group when it
 * has the "Chip | Title" shape or follows a blank line — PMs often drop the
 * trailing ":" (SE110/SE210), and without this the title was glued onto the
 * previous bullet. Remaining plain lines continue the previous bullet (soft
 * wrap).
 */
export function parseFeatureGroups(text: string): SeriesFeatureGroup[] {
  const groups: SeriesFeatureGroup[] = [];
  let afterBlank = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      afterBlank = true;
      continue;
    }
    const startsGroup = afterBlank || line.includes("|");
    afterBlank = false;
    const bulletMatch = line.match(/^[-•*–]\s*(.*)$/);
    if (bulletMatch) {
      const bullet = bulletMatch[1].trim();
      if (!bullet) continue;
      if (groups.length === 0) groups.push({ title: "", bullets: [] });
      groups[groups.length - 1].bullets.push(bullet);
    } else if (line.endsWith(":")) {
      groups.push({ title: line.slice(0, -1).trim(), bullets: [] });
    } else if (groups.length === 0 || startsGroup) {
      groups.push({ title: line, bullets: [] });
    } else {
      const g = groups[groups.length - 1];
      if (g.bullets.length > 0) {
        g.bullets[g.bullets.length - 1] += ` ${line}`;
      } else {
        groups.push({ title: line, bullets: [] });
      }
    }
  }
  return groups;
}

// ---------------------------------------------------------------------------
// Line-level shared datasheet content ("[For DS] Overview & Features" tab)
// ---------------------------------------------------------------------------

export interface LineDatasheetContent {
  headline: string;
  series_name: string;
  /** Header-band label, e.g. "EOC Series". Empty → caller derives one. */
  category_label: string;
  /** Optional long-form intro (Orin Box uses it; EOC leaves it blank). */
  overview: string;
  /** Cover marketing blocks — "Title:" + "- body" (see parseFeatureGroups). */
  features: SeriesFeatureGroup[];
  /** Flat "Features & Benefits" bullets, markers stripped. */
  benefits: string[];
  /** Paragraph block, e.g. Orin Box's Software Architecture. */
  software_arch: string;
  /** e.g. "*Note: Partial functions are available only in specific models." */
  footnote: string;
}

/**
 * Read the line's `[For DS] Overview & Features` tab — a single-column
 * key-value sheet (col A = label, col B = value) holding the copy that is
 * shared by EVERY datasheet on the line: the per-model ones AND the series
 * one. Labels are matched case-insensitively; unknown rows are ignored, so
 * PMs can annotate the tab freely.
 *
 * Returns null when the tab is missing/empty — callers then fall back to
 * per-product content.
 */
export async function loadLineDatasheetContent(
  sheetId: string,
  gid: string
): Promise<LineDatasheetContent | null> {
  const tabName = await resolveTabName(sheetId, gid);
  if (!tabName) return null;

  const rows = await fetchTab(sheetId, tabName);
  if (rows.length === 0) return null;

  const byLabel = new Map<string, string>();
  for (const row of rows) {
    const label = cell(row, 0).toLowerCase();
    if (label) byLabel.set(label, cell(row, 1));
  }

  /** Strip "-", "•", "*" markers; drop empties. */
  const bulletList = (text: string): string[] =>
    text
      .split("\n")
      .map((l) => l.trim().replace(/^[-•*–]\s*/, "").trim())
      .filter(Boolean);

  const content: LineDatasheetContent = {
    headline: byLabel.get("headline") ?? "",
    series_name: byLabel.get("product series") ?? "",
    category_label: byLabel.get("category label") ?? "",
    overview: byLabel.get("overview") ?? byLabel.get("single overview") ?? "",
    features: parseFeatureGroups(byLabel.get("ds feature groups") ?? ""),
    benefits: bulletList(byLabel.get("features & benefits") ?? ""),
    software_arch: byLabel.get("software architecture") ?? "",
    footnote: byLabel.get("footnote") ?? "",
  };

  const hasAnything =
    content.headline ||
    content.overview ||
    content.features.length > 0 ||
    content.benefits.length > 0 ||
    content.software_arch;
  return hasAnything ? content : null;
}

// ---------------------------------------------------------------------------
// Curated series comparison table ("[For DS] Technical Specifications")
// ---------------------------------------------------------------------------

export interface SeriesSpecsColumn {
  /** e.g. "Orin BOX 67 / Orin BOX 67W" */
  name: string;
  /** e.g. "E5-NA08 / E5-NA08W" */
  number: string;
}

export interface SeriesSpecsData {
  columns: SeriesSpecsColumn[];
  rows: { label: string; values: string[] }[];
}

/**
 * Load the "[For DS] Technical Specifications" tab — a flat comparison
 * table already CURATED for the datasheet: row 1 = Model Name (columns,
 * possibly paired "A / B"), row 2 = Model Number, then flat spec rows.
 * No category headers; paired values live in the sheet as-is.
 */
export async function loadSeriesSpecs(
  sheetId: string,
  gid: string
): Promise<SeriesSpecsData | null> {
  const tabName = await resolveTabName(sheetId, gid);
  if (!tabName) return null;

  const rows = await fetchTab(sheetId, tabName);
  if (rows.length < 3) return null;

  // Locate the two header rows (tolerate leading junk rows)
  let nameRow = -1;
  let numberRow = -1;
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const label = cell(rows[i], 0).toLowerCase();
    if (label === "model name") nameRow = i;
    if (label === "model number" || label === "model #") numberRow = i;
  }
  if (nameRow < 0 || numberRow < 0) return null;

  // Columns = non-empty cells of the Model Name row
  const columns: SeriesSpecsColumn[] = [];
  const colIdx: number[] = [];
  for (let c = 1; c < (rows[nameRow]?.length ?? 0); c++) {
    const name = cell(rows[nameRow], c);
    if (!name) continue;
    columns.push({ name, number: cell(rows[numberRow], c) });
    colIdx.push(c);
  }
  if (columns.length === 0) return null;

  const specRows: SeriesSpecsData["rows"] = [];
  for (let i = Math.max(nameRow, numberRow) + 1; i < rows.length; i++) {
    const label = cell(rows[i], 0);
    if (!label) continue;
    specRows.push({ label, values: colIdx.map((c) => cell(rows[i], c)) });
  }

  return { columns, rows: specRows };
}

// ---------------------------------------------------------------------------
// Layout of the line's other tabs
// ---------------------------------------------------------------------------
//
// Every loader above returns EMPTY when its tab is gone or its header row
// moved, and sync then skips the tab — so the comparison page and the
// EOC / Orin Box datasheet copy quietly stay as they were at the last good
// sync. These checks say so. They mirror what each loader looks for; change
// both together.

/** The tabs beyond Detail Specs / Overview a line reads, by gid. */
export interface ExtraTabs {
  comparison_gid?: string | null;
  cloud_comparison_gid?: string | null;
  ds_overview_gid?: string | null;
  /** Only read for series datasheets (ds_scope series / both), like sync. */
  ds_specs_gid?: string | null;
}

/** A line's extra tabs, the way sync reads them: the series specs tab only for series datasheets. */
export function extraTabsOf(line: ExtraTabs & { ds_scope?: string | null }): ExtraTabs {
  const series = line.ds_scope === "series" || line.ds_scope === "both";
  return {
    comparison_gid: line.comparison_gid,
    cloud_comparison_gid: line.cloud_comparison_gid,
    ds_overview_gid: line.ds_overview_gid,
    ds_specs_gid: series && line.ds_overview_gid ? line.ds_specs_gid : null,
  };
}

type ExtraTab = "comparison" | "cloud-comparison" | "ds-overview" | "ds-specs";

const TAB_INFO: Record<ExtraTab, { name: string; feeds: string; range: string }> = {
  comparison: { name: "Comparison", feeds: "SpecHub 比較頁", range: "A1:ZZ12" },
  "cloud-comparison": { name: "Cloud Comparison", feeds: "SpecHub 比較頁的雲端功能比較", range: "A1:ZZ2" },
  "ds-overview": { name: "[For DS] Overview & Features", feeds: "這條線 datasheet 的封面文案", range: "A1:C80" },
  "ds-specs": { name: "[For DS] Technical Specifications", feeds: "系列 datasheet 的規格表", range: "A1:ZZ6" },
};

const lower = (v: unknown) => String(v ?? "").trim().toLowerCase();
const colLetter = (idx: number) => {
  let s = "";
  for (let n = idx + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
/** First cell in the top rows equal to one of `labels`, searching from column `fromCol`. */
function findCell(rows: unknown[][], labels: string[], maxRows: number, fromCol = 0): { row: number; col: number } | null {
  for (let r = 0; r < Math.min(rows.length, maxRows); r++) {
    for (let c = fromCol; c < (rows[r]?.length ?? 0); c++) {
      if (labels.includes(lower(rows[r][c]))) return { row: r, col: c };
    }
  }
  return null;
}

function finding(tab: ExtraTab, what: string, title: string, problem: string, fix: string): LayoutFinding {
  return {
    model: null,
    kind: "layout",
    key: `${tab}:${what}`,
    message: `「${title}」${problem}，${TAB_INFO[tab].feeds}會停在上次同步的內容。${fix}`,
  };
}

/** Comparison: the "Model #" / "Model Name" row in column A or B, with models after it (see loadComparison). */
export function inspectComparison(title: string, rows: unknown[][]): LayoutFinding[] {
  const header = findCell(rows, ["model #", "model name"], 10);
  if (!header || header.col > 1) {
    return [
      finding(
        "comparison",
        "model-row",
        title,
        header
          ? `的「Model #」在 ${colLetter(header.col)} 欄，應該在 A 或 B 欄：前面多了欄`
          : "前 10 列的 A、B 欄找不到「Model #」或「Model Name」",
        header ? "把多的欄移到最後面或刪掉。" : "請把型號那一列的 A 欄改回「Model #」。",
      ),
    ];
  }
  const hasModel = (rows[header.row] ?? []).some((v, c) => c > header.col && String(v ?? "").trim() && !/model/i.test(String(v)));
  if (!hasModel) {
    return [finding("comparison", "no-models", title, `第 ${header.row + 1} 列「Model #」右邊沒有任何型號`, "請把型號填回這一列。")];
  }
  return [];
}

/** Cloud Comparison: row 1 is the header and must name the model column (see loadCloudComparison). */
export function inspectCloudComparison(title: string, rows: unknown[][]): LayoutFinding[] {
  const header = rows[0] ?? [];
  if (header.some((h) => ["model", "model #", "model name"].includes(lower(String(h ?? "").replace(/\n/g, " "))))) return [];
  const below = findCell(rows, ["model", "model #", "model name"], rows.length);
  return [
    finding(
      "cloud-comparison",
      "model-col",
      title,
      below ? `的表頭在第 ${below.row + 1} 列，應該在第 1 列：上面多了列` : "第 1 列找不到「Model」欄",
      below ? "把多的列刪掉，讓表頭回到第 1 列。" : "第 1 列要有一欄叫「Model」。",
    ),
  ];
}

const DS_OVERVIEW_LABELS = ["headline", "overview", "single overview", "ds feature groups", "features & benefits", "software architecture"];

/** [For DS] Overview & Features: a label / value list, labels in column A (see loadLineDatasheetContent). */
export function inspectDsOverview(title: string, rows: unknown[][]): LayoutFinding[] {
  if (rows.some((r) => DS_OVERVIEW_LABELS.includes(lower(r?.[0])))) return [];
  const shifted = findCell(rows, DS_OVERVIEW_LABELS, rows.length, 1);
  return [
    finding(
      "ds-overview",
      "labels",
      title,
      shifted
        ? `的標籤在 ${colLetter(shifted.col)} 欄，應該在 A 欄：前面多了欄`
        : "的 A 欄找不到「Headline」「Overview」「DS Feature Groups」這些標籤",
      shifted ? "把多的欄移到最後面或刪掉。" : "A 欄放標籤、B 欄放內容。",
    ),
  ];
}

/** [For DS] Technical Specifications: "Model Name" and "Model Number" rows in column A, top 6 rows (see loadSeriesSpecs). */
export function inspectSeriesSpecs(title: string, rows: unknown[][]): LayoutFinding[] {
  const top = rows.slice(0, 6).map((r) => lower(r?.[0]));
  const hasName = top.includes("model name");
  const hasNumber = top.includes("model number") || top.includes("model #");
  if (hasName && hasNumber) return [];
  const missing = [!hasName && "「Model Name」", !hasNumber && "「Model Number」"].filter(Boolean).join("和");
  return [finding("ds-specs", "header", title, `的前 6 列 A 欄找不到${missing}`, "請把那一列的 A 欄改回原本的名稱。")];
}

const INSPECT: Record<ExtraTab, (title: string, rows: unknown[][]) => LayoutFinding[]> = {
  comparison: inspectComparison,
  "cloud-comparison": inspectCloudComparison,
  "ds-overview": inspectDsOverview,
  "ds-specs": inspectSeriesSpecs,
};

/**
 * Check the line's other tabs. Two API calls whatever the number of tabs —
 * the tab list, then the top of every tab in one batchGet — so it costs
 * what the Revision Log sync it replaced did.
 */
export async function checkExtraTabs(sheetId: string, tabs: ExtraTabs): Promise<LayoutFinding[]> {
  const wanted = (
    [
      ["comparison", tabs.comparison_gid],
      ["cloud-comparison", tabs.cloud_comparison_gid],
      ["ds-overview", tabs.ds_overview_gid],
      ["ds-specs", tabs.ds_specs_gid],
    ] as [ExtraTab, string | null | undefined][]
  ).filter((t): t is [ExtraTab, string] => !!t[1]);
  if (wanted.length === 0) return [];

  const sheets = google.sheets({ version: "v4", auth: getGoogleAuth() });
  const meta = await sheets.spreadsheets.get({ spreadsheetId: sheetId, fields: "sheets.properties" });
  const titleByGid = new Map((meta.data.sheets ?? []).map((s) => [String(s.properties?.sheetId), s.properties?.title ?? ""]));

  const found: LayoutFinding[] = [];
  const present: [ExtraTab, string][] = [];
  for (const [tab, gid] of wanted) {
    const title = titleByGid.get(gid);
    if (title) {
      present.push([tab, title]);
      continue;
    }
    found.push({
      model: null,
      kind: "layout",
      key: `${tab}:tab`,
      message: `產品線設定的 ${TAB_INFO[tab].name} 分頁（gid ${gid}）在規格表裡找不到，可能被刪掉或重建了，${TAB_INFO[tab].feeds}會停在上次同步的內容。請 editor 到產品線設定更新分頁`,
    });
  }
  if (present.length === 0) return found;

  const res = await sheets.spreadsheets.values.batchGet({
    spreadsheetId: sheetId,
    ranges: present.map(([tab, title]) => `'${title.replace(/'/g, "''")}'!${TAB_INFO[tab].range}`),
    valueRenderOption: "FORMATTED_VALUE",
  });
  present.forEach(([tab, title], i) => {
    found.push(...INSPECT[tab](title, (res.data.valueRanges?.[i]?.values ?? []) as unknown[][]));
  });
  return found;
}
