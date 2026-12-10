/**
 * Reads for the /health page and the navbar badge. Service role: the tables
 * involved (sync_warnings, job_heartbeats) have no RLS policies, and the
 * callers sit behind the app's login gate.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { logIfDbError } from "@eg/db/errors";
import {
  categoryOf,
  countPlaces,
  groupOpenWarnings,
  type WarningCategory,
  type WarningGroup,
  type HeartbeatRow,
  type LineSheet,
  type OpenWarning,
} from "./page-data";
import { isSuggestion } from "@/lib/sync/sheet-warnings";

export interface LineRow extends LineSheet {
  last_synced_at: string | null;
}

export interface ResolvedWarning {
  product_line: string;
  product_name: string;
  kind: string;
  key: string;
  message: string;
  resolved_at: string;
}

const RESOLVED_WINDOW_DAYS = 7;

export const CATEGORIES: WarningCategory[] = ["layout", "content", "required", "style"];
export interface CategoryGroups {
  mustFix: WarningGroup[];
  suggestions: WarningGroup[];
}

export async function loadHealthPage(supabase: SupabaseClient) {
  const since = new Date(Date.now() - RESOLVED_WINDOW_DAYS * 86_400_000).toISOString();
  const [open, resolved, lines, heartbeats] = await Promise.all([
    supabase
      .from("sync_warnings")
      .select("product_line, product_name, kind, key, message, first_seen_at")
      .is("resolved_at", null),
    supabase
      .from("sync_warnings")
      .select("product_line, product_name, kind, key, message, resolved_at")
      .gte("resolved_at", since)
      .order("resolved_at", { ascending: false })
      .limit(50),
    supabase
      .from("product_lines")
      .select(
        "name, sheet_id, detail_specs_gid, overview_gid, comparison_gid, cloud_comparison_gid, ds_overview_gid, ds_specs_gid, last_synced_at",
      )
      .order("name"),
    supabase.from("job_heartbeats").select("job, last_run_at, ok, detail"),
  ]);
  // A failed read shows as an empty section, so say so in the logs.
  logIfDbError("health open warnings", open);
  logIfDbError("health resolved warnings", resolved);
  logIfDbError("health product lines", lines);
  logIfDbError("health heartbeats", heartbeats);

  const lineRows = (lines.data ?? []) as LineRow[];
  const openRows = (open.data ?? []) as OpenWarning[];
  const pick = (category: WarningCategory, suggestion: boolean) =>
    groupOpenWarnings(
      openRows.filter((r) => categoryOf(r.kind) === category && isSuggestion(r.kind) === suggestion),
      lineRows,
    );
  const categories = Object.fromEntries(
    CATEGORIES.map((c) => [c, { mustFix: pick(c, false), suggestions: pick(c, true) }]),
  ) as Record<WarningCategory, CategoryGroups>;
  return {
    /** Must fix, every category — these are the badge's places. */
    groups: groupOpenWarnings(openRows.filter((r) => !isSuggestion(r.kind)), lineRows),
    /** The page's tabs: per category, must-fix and suggestions apart. */
    categories,
    resolved: (resolved.data ?? []) as ResolvedWarning[],
    lines: lineRows,
    heartbeats: (heartbeats.data ?? []) as HeartbeatRow[],
    /** False when the warnings could not be read — the page must not claim "no problems". */
    warningsReadOk: !open.error,
  };
}

/**
 * The navbar badge. Never throws and returns 0 on failure: a badge must not
 * be the reason a page fails to render.
 */
export async function loadOpenPlaceCount(supabase: SupabaseClient): Promise<number> {
  try {
    const [open, lines] = await Promise.all([
      supabase.from("sync_warnings").select("product_line, product_name, kind, key, message, first_seen_at").is("resolved_at", null),
      supabase.from("product_lines").select("name, sheet_id, detail_specs_gid, overview_gid"),
    ]);
    if (!logIfDbError("health badge", open)) return 0;
    const mustFix = ((open.data ?? []) as OpenWarning[]).filter((r) => !isSuggestion(r.kind));
    return countPlaces(groupOpenWarnings(mustFix, (lines.data ?? []) as LineSheet[]));
  } catch (err) {
    console.error("[health badge] threw:", err instanceof Error ? err.message : String(err));
    return 0;
  }
}
