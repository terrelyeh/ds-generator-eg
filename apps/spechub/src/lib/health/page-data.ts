/**
 * Shapes the /health page's data. Pure functions — the page and the navbar
 * badge load rows, these decide what a person sees.
 *
 * The one judgement here is how sync_warnings rows become "處" (places to
 * fix). A PM fixes a sheet one cell range at a time, not one model at a
 * time: row 132 missing its label on four L3 switches is one fix, and a
 * merged label spanning rows 23–25 is one fix too. So unlabeled rows are
 * grouped by line and by the set of models they affect, and consecutive
 * row numbers merge into a range. The navbar badge counts these.
 *
 * Style findings are suggestions (see isSuggestion): callers group them
 * separately and leave them off the badge.
 */
import { EXPECTED_JOBS } from "@/lib/monitoring/health";

export interface OpenWarning {
  product_line: string;
  product_name: string;
  kind: string;
  key: string;
  message: string;
  first_seen_at: string;
}

export interface LineSheet {
  name: string;
  sheet_id: string | null;
  detail_specs_gid: string | null;
  overview_gid?: string | null;
  comparison_gid?: string | null;
  cloud_comparison_gid?: string | null;
  ds_overview_gid?: string | null;
  ds_specs_gid?: string | null;
}

export type SheetTab = "detail" | "overview";

export type WarningItem =
  | {
      kind: "unlabeled_row";
      firstRow: number;
      lastRow: number;
      /** One value per row, as it appears for the first affected model. */
      values: string[];
      models: string[];
      since: string;
      href: string | null;
    }
  | {
      kind: "duplicate_section";
      category: string;
      models: string[];
      since: string;
      href: string | null;
    }
  | {
      kind: "hidden_column";
      tab: SheetTab;
      tabTitle: string;
      column: string;
      models: string[];
      since: string;
      href: string | null;
    }
  | {
      kind: "hidden_row";
      tab: SheetTab;
      tabTitle: string;
      firstRow: number;
      lastRow: number;
      labels: string[];
      models: string[];
      since: string;
      href: string | null;
    }
  | {
      kind: "missing_required";
      /** "Compliance", or "Compliance / Regulatory Compliance". */
      requirement: string;
      models: string[];
      since: string;
      href: string | null;
    }
  | {
      /** The sheet's layout: a tab, a header row, or the line read too few models. Whole-line: no models. */
      kind: "layout";
      key: string;
      message: string;
      models: string[];
      since: string;
      href: string | null;
    }
  | {
      kind: "duplicate_model";
      tab: SheetTab;
      message: string;
      models: string[];
      since: string;
      href: string | null;
    }
  | {
      /** One item per line: every Detail Specs model the overview tab doesn't list. */
      kind: "not_in_overview";
      models: string[];
      since: string;
      href: string | null;
    }
  | {
      kind: "style";
      /** 「Filitering」應寫成「Filtering」 */
      title: string;
      /** Where it appears, across the affected models. */
      where: string[];
      models: string[];
      since: string;
      href: string | null;
    };

export interface WarningGroup {
  line: string;
  items: WarningItem[];
  modelCount: number;
}

/** The cell text sync quoted at the end of an unlabeled-row message: …「FCC / IC」 */
export function quotedValue(message: string): string {
  const open = message.lastIndexOf("「");
  const close = message.lastIndexOf("」");
  return open >= 0 && close > open ? message.slice(open + 1, close) : "";
}

/** The first 「…」 of a message — the tab name in a hidden-cell message. */
function firstQuoted(message: string): string {
  const m = message.match(/「([^」]*)」/);
  return m ? m[1] : "";
}

/** Which tab a layout key points at: its prefix ("comparison:tab" → the Comparison tab). */
const GID_OF: Record<string, (s: LineSheet) => string | null | undefined> = {
  detail: (s) => s.detail_specs_gid,
  overview: (s) => s.overview_gid,
  comparison: (s) => s.comparison_gid,
  "cloud-comparison": (s) => s.cloud_comparison_gid,
  "ds-overview": (s) => s.ds_overview_gid,
  "ds-specs": (s) => s.ds_specs_gid,
};

function sheetHref(sheet: LineSheet | undefined, range?: string, tab: string = "detail"): string | null {
  if (!sheet?.sheet_id) return null;
  const tabGid = tab === "none" ? null : (GID_OF[tab] ?? GID_OF.detail)(sheet);
  const gid = tabGid ? `gid=${tabGid}` : "";
  const r = range ? `${gid ? "&" : ""}range=${range}` : "";
  return `https://docs.google.com/spreadsheets/d/${sheet.sheet_id}/edit${gid || r ? `#${gid}${r}` : ""}`;
}

const earliest = (a: string, b: string) => (a < b ? a : b);
const sameModels = (a: string[], b: string[]) => a.join("\u0000") === b.join("\u0000");

/** Rows (tab:row keys) → per-row model lists, then runs of consecutive rows hitting the same models. */
function rowRuns(
  rows: OpenWarning[],
  rowOf: (r: OpenWarning) => number,
  valueOf: (r: OpenWarning) => string,
): { firstRow: number; lastRow: number; values: string[]; models: string[]; since: string }[] {
  const perRow = new Map<number, { models: string[]; value: string; since: string }>();
  for (const r of rows) {
    const row = rowOf(r);
    if (!Number.isFinite(row)) continue;
    const entry = perRow.get(row) ?? { models: [], value: valueOf(r), since: r.first_seen_at };
    entry.models.push(r.product_name);
    entry.since = earliest(entry.since, r.first_seen_at);
    perRow.set(row, entry);
  }
  const runs: { firstRow: number; lastRow: number; values: string[]; models: string[]; since: string }[] = [];
  for (const row of [...perRow.keys()].sort((a, b) => a - b)) {
    const entry = perRow.get(row)!;
    const models = [...entry.models].sort();
    const last = runs[runs.length - 1];
    if (last && last.lastRow === row - 1 && sameModels(last.models, models)) {
      last.lastRow = row;
      last.values.push(entry.value);
      last.since = earliest(last.since, entry.since);
      continue;
    }
    runs.push({ firstRow: row, lastRow: row, values: [entry.value], models, since: entry.since });
  }
  return runs;
}

/** Rows grouped by key → models, earliest first-seen, first message. */
function byKey(rows: OpenWarning[]): Map<string, { models: string[]; since: string; message: string; messages: string[] }> {
  const out = new Map<string, { models: string[]; since: string; message: string; messages: string[] }>();
  for (const r of rows) {
    const entry = out.get(r.key) ?? { models: [], since: r.first_seen_at, message: r.message, messages: [] };
    entry.models.push(r.product_name);
    entry.messages.push(r.message);
    entry.since = earliest(entry.since, r.first_seen_at);
    out.set(r.key, entry);
  }
  for (const e of out.values()) e.models.sort();
  return out;
}

const tabOf = (key: string): SheetTab => (key.startsWith("overview") ? "overview" : "detail");
/** Whole-line warnings are stored under "@<line>" (see lineScope in sheet-warnings). */
const isLineScope = (productName: string) => productName.startsWith("@");

/**
 * Which tab of the health page a kind belongs to. Each tab lists must-fix
 * items and, after them, suggestions (isSuggestion) of the same category.
 */
export type WarningCategory = "layout" | "content" | "required" | "style";
export function categoryOf(kind: string): WarningCategory {
  switch (kind) {
    case "layout":
    case "duplicate_model":
    case "not_in_overview":
      return "layout";
    case "missing_required":
      return "required";
    case "style":
      return "style";
    default:
      return "content";
  }
}
const refOf = (key: string) => key.slice(key.indexOf(":") + 1);

export function groupOpenWarnings(rows: OpenWarning[], sheets: LineSheet[]): WarningGroup[] {
  const sheetByLine = new Map(sheets.map((s) => [s.name, s]));
  const byLine = new Map<string, OpenWarning[]>();
  for (const r of rows) {
    const list = byLine.get(r.product_line) ?? [];
    list.push(r);
    byLine.set(r.product_line, list);
  }

  const groups: WarningGroup[] = [];
  for (const [line, lineRows] of byLine) {
    const sheet = sheetByLine.get(line);
    const items: WarningItem[] = [];
    const ofKind = (kind: string) => lineRows.filter((r) => r.kind === kind);

    // ── layout first: until it is fixed, everything below may be wrong too.
    for (const [key, e] of byKey(ofKind("layout"))) {
      items.push({
        kind: "layout",
        key,
        message: e.message,
        models: e.models.filter((m) => !isLineScope(m)),
        since: e.since,
        // A missing tab has no gid worth opening: open the sheet itself.
        href: sheetHref(sheet, undefined, key.endsWith(":tab") ? "none" : key.split(":")[0]),
      });
    }
    for (const r of ofKind("duplicate_model")) {
      items.push({
        kind: "duplicate_model",
        tab: tabOf(r.key),
        message: r.message,
        models: [r.product_name],
        since: r.first_seen_at,
        href: sheetHref(sheet, undefined, tabOf(r.key)),
      });
    }
    const unlisted = ofKind("not_in_overview");
    if (unlisted.length > 0) {
      items.push({
        kind: "not_in_overview",
        models: unlisted.map((r) => r.product_name).sort(),
        since: unlisted.map((r) => r.first_seen_at).reduce(earliest),
        href: sheetHref(sheet, undefined, "overview"),
      });
    }

    // ── unlabeled rows: runs of consecutive rows that affect the same models.
    for (const run of rowRuns(ofKind("unlabeled_row"), (r) => Number(r.key), (r) => quotedValue(r.message))) {
      // Start one row up for a run: that row usually holds the label the
      // run belongs to (the merged cell, or the "Compliance" header).
      const from = Math.max(1, run.firstRow - 1);
      items.push({ kind: "unlabeled_row", ...run, href: sheetHref(sheet, `A${from}:A${run.lastRow}`) });
    }

    // ── duplicated sections: one item per category.
    for (const [category, e] of byKey(ofKind("duplicate_section"))) {
      items.push({ kind: "duplicate_section", category, models: e.models, since: e.since, href: sheetHref(sheet) });
    }

    // ── hidden columns: one per tab + column (one model each, normally).
    for (const [key, e] of byKey(ofKind("hidden_column"))) {
      const tab = tabOf(key);
      const column = refOf(key);
      items.push({
        kind: "hidden_column",
        tab,
        tabTitle: firstQuoted(e.message),
        column,
        models: e.models,
        since: e.since,
        href: sheetHref(sheet, `${column}:${column}`, tab),
      });
    }

    // ── hidden rows: per tab, runs of consecutive rows hitting the same models.
    for (const tab of ["detail", "overview"] as const) {
      const tabRows = ofKind("hidden_row").filter((r) => tabOf(r.key) === tab);
      if (tabRows.length === 0) continue;
      for (const run of rowRuns(tabRows, (r) => Number(refOf(r.key)), (r) => quotedValue(r.message))) {
        items.push({
          kind: "hidden_row",
          tab,
          tabTitle: firstQuoted(tabRows[0].message),
          firstRow: run.firstRow,
          lastRow: run.lastRow,
          labels: run.values,
          models: run.models,
          since: run.since,
          href: sheetHref(sheet, `${run.firstRow}:${run.lastRow}`, tab),
        });
      }
    }

    // ── missing required specs: one per requirement.
    for (const [requirement, e] of byKey(ofKind("missing_required"))) {
      items.push({ kind: "missing_required", requirement, models: e.models, since: e.since, href: sheetHref(sheet) });
    }

    // ── style: one per rule, with every place it appears.
    for (const [, e] of byKey(ofKind("style"))) {
      const cut = e.message.lastIndexOf("（");
      const where = new Set<string>();
      for (const m of e.messages) {
        const c = m.lastIndexOf("（");
        if (c >= 0) m.slice(c + 1, m.endsWith("）") ? -1 : undefined).split("、").forEach((w) => w && where.add(w));
      }
      items.push({
        kind: "style",
        title: cut >= 0 ? e.message.slice(0, cut) : e.message,
        where: [...where],
        models: e.models,
        since: e.since,
        href: sheetHref(sheet),
      });
    }

    if (items.length === 0) continue;
    groups.push({
      line,
      items,
      modelCount: new Set(lineRows.map((r) => r.product_name).filter((m) => !isLineScope(m))).size,
    });
  }

  return groups.sort((a, b) => a.line.localeCompare(b.line));
}

/** The number on the navbar badge: places to fix, not models. Pass must-fix groups only. */
export function countPlaces(groups: WarningGroup[]): number {
  return groups.reduce((n, g) => n + g.items.length, 0);
}

// ---------------------------------------------------------------------------
// Scheduled jobs
// ---------------------------------------------------------------------------

export interface HeartbeatRow {
  job: string;
  last_run_at: string;
  ok: boolean;
  detail: string | null;
}

export interface JobStatus {
  job: string;
  label: string;
  schedule: string;
  lastRunAt: string | null;
  /** "ok", "failed" (ran, reported failure), "stale" (too long since), "missing" (never reported). */
  state: "ok" | "failed" | "stale" | "missing";
  detail: string | null;
}

const SCHEDULES: Record<string, string> = {
  sync: "每天 09:00",
  "reindex-products": "每天 09:30，同步後也會觸發",
  "reindex-web": "每週日",
  "website-check": "平日 09:30",
  health: "每天 10:00",
};

/** The health check itself, which the daily health check can't watch. */
const HEALTH_JOB = { job: "health", label: "健康檢查本身", maxAgeHours: 26 };

export function jobStatuses(heartbeats: HeartbeatRow[], now: Date): JobStatus[] {
  const byJob = new Map(heartbeats.map((h) => [h.job, h]));
  return [...EXPECTED_JOBS, HEALTH_JOB].map(({ job, label, maxAgeHours }) => {
    const hb = byJob.get(job);
    let state: JobStatus["state"] = "ok";
    if (!hb) state = "missing";
    else if (!hb.ok) state = "failed";
    else if (now.getTime() - new Date(hb.last_run_at).getTime() > maxAgeHours * 3_600_000) state = "stale";
    return { job, label, schedule: SCHEDULES[job] ?? "", lastRunAt: hb?.last_run_at ?? null, state, detail: hb?.detail ?? null };
  });
}

// ---------------------------------------------------------------------------
// Time, in Taiwan
// ---------------------------------------------------------------------------

const TW = "Asia/Taipei";

function twParts(d: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TW,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, md: `${get("month")}/${get("day")}`, hm: `${get("hour")}:${get("minute")}` };
}

/**
 * "今天 23:04", "昨天 09:00", or "12/07 02:02" — plus "N 天前" from two days
 * on, so a line nobody has synced since July stands out.
 */
export function formatTwTime(iso: string | null, now: Date): { main: string; ago: string | null } {
  if (!iso) return { main: "—", ago: null };
  const d = new Date(iso);
  const a = twParts(d);
  const n = twParts(now);
  const days = Math.round((Date.parse(n.date) - Date.parse(a.date)) / 86_400_000);
  const main = days === 0 ? `今天 ${a.hm}` : days === 1 ? `昨天 ${a.hm}` : `${a.md} ${a.hm}`;
  return { main, ago: days >= 2 ? `${days} 天前` : null };
}

export function formatTwDate(iso: string): string {
  return twParts(new Date(iso)).md;
}
