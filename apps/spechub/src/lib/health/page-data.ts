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
}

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

function sheetHref(sheet: LineSheet | undefined, range?: string): string | null {
  if (!sheet?.sheet_id) return null;
  const gid = sheet.detail_specs_gid ? `gid=${sheet.detail_specs_gid}` : "";
  const r = range ? `${gid ? "&" : ""}range=${range}` : "";
  return `https://docs.google.com/spreadsheets/d/${sheet.sheet_id}/edit${gid || r ? `#${gid}${r}` : ""}`;
}

const earliest = (a: string, b: string) => (a < b ? a : b);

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

    // ── unlabeled rows: row → models, then runs of consecutive rows that
    // affect the same models.
    const perRow = new Map<number, { models: string[]; value: string; since: string }>();
    for (const r of lineRows.filter((r) => r.kind === "unlabeled_row")) {
      const row = Number(r.key);
      if (!Number.isFinite(row)) continue;
      const entry = perRow.get(row) ?? { models: [], value: quotedValue(r.message), since: r.first_seen_at };
      entry.models.push(r.product_name);
      entry.since = earliest(entry.since, r.first_seen_at);
      perRow.set(row, entry);
    }
    const sortedRows = [...perRow.keys()].sort((a, b) => a - b);
    for (const row of sortedRows) {
      const entry = perRow.get(row)!;
      const models = [...entry.models].sort();
      const last = items[items.length - 1];
      if (
        last?.kind === "unlabeled_row" &&
        last.lastRow === row - 1 &&
        last.models.join("\u0000") === models.join("\u0000")
      ) {
        last.lastRow = row;
        last.values.push(entry.value);
        last.since = earliest(last.since, entry.since);
        continue;
      }
      items.push({ kind: "unlabeled_row", firstRow: row, lastRow: row, values: [entry.value], models, since: entry.since, href: null });
    }
    for (const item of items) {
      if (item.kind !== "unlabeled_row") continue;
      // Start one row up for a run: that row usually holds the label the
      // run belongs to (the merged cell, or the "Compliance" header).
      const from = Math.max(1, item.firstRow - 1);
      item.href = sheetHref(sheet, `A${from}:A${item.lastRow}`);
    }

    // ── duplicated sections: one item per category.
    const perCategory = new Map<string, { models: string[]; since: string }>();
    for (const r of lineRows.filter((r) => r.kind === "duplicate_section")) {
      const entry = perCategory.get(r.key) ?? { models: [], since: r.first_seen_at };
      entry.models.push(r.product_name);
      entry.since = earliest(entry.since, r.first_seen_at);
      perCategory.set(r.key, entry);
    }
    for (const [category, entry] of perCategory) {
      items.push({ kind: "duplicate_section", category, models: [...entry.models].sort(), since: entry.since, href: sheetHref(sheet) });
    }

    if (items.length === 0) continue;
    groups.push({ line, items, modelCount: new Set(lineRows.map((r) => r.product_name)).size });
  }

  return groups.sort((a, b) => a.line.localeCompare(b.line));
}

/** The number on the navbar badge: places to fix, not models. */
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
