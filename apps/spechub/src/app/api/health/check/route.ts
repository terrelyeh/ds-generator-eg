import { NextResponse } from "next/server";
import { createAdminClient } from "@eg/db/admin";
import { gateWithRateLimit } from "@eg/auth/session";
import { loadAllProductsFromSheet } from "@/lib/google/sheets";
import { groupOpenWarnings, type OpenWarning } from "@/lib/health/page-data";
import { findSheetWarnings, isSuggestion, RULE_KINDS, SHEET_KINDS } from "@/lib/sync/sheet-warnings";
import { loadSpecChecks } from "@/lib/sync/spec-checks";
import { reconcileSyncWarnings, type FoundWarning } from "@/lib/sync/warning-store";

/**
 * 立即檢查 on the /health page: read one product line's sheet now and say
 * what is wrong with it.
 *
 *   POST { line: "Cloud L3 Switch" }
 *
 * Reads the sheet and updates sync_warnings — nothing else. Product data,
 * change logs and notifications are sync's job; this lets a PM confirm a
 * fix right after making it, without the editor rights Sync needs.
 *
 * One line per request, and six requests a minute per person: every check
 * spends ~3 calls of the Google Sheets quota that the real sync shares, and
 * a scan of all fifteen lines at once has already starved a sync of it
 * (2026-12-09).
 */
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await gateWithRateLimit("health.view", { key: "health-check", max: 6, windowSeconds: 60 });
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as { line?: unknown } | null;
  const lineName = typeof body?.line === "string" ? body.line.trim() : "";
  if (!lineName) return NextResponse.json({ error: "要指定一條產品線" }, { status: 400 });

  const supabase = createAdminClient();
  const { data: line } = (await supabase
    .from("product_lines")
    .select("name, sheet_id, detail_specs_gid, overview_gid")
    .eq("name", lineName)
    .maybeSingle()) as {
    data: { name: string; sheet_id: string | null; detail_specs_gid: string | null; overview_gid: string | null } | null;
  };
  if (!line) return NextResponse.json({ error: `找不到產品線「${lineName}」` }, { status: 404 });
  if (!line.sheet_id || !line.detail_specs_gid) {
    return NextResponse.json({ error: `「${lineName}」沒有設定規格表` }, { status: 400 });
  }

  let products: Awaited<ReturnType<typeof loadAllProductsFromSheet>>;
  try {
    products = await loadAllProductsFromSheet(line.sheet_id, line.detail_specs_gid, line.overview_gid ?? "0");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const quota = /quota/i.test(message);
    return NextResponse.json(
      { error: quota ? "Google 試算表這一分鐘的讀取次數用完了，等一分鐘再試" : `讀不到規格表：${message}` },
      { status: quota ? 429 : 502 },
    );
  }

  const checks = await loadSpecChecks(supabase);
  const found: FoundWarning[] = [];
  for (const [model, sheet] of products) found.push(...findSheetWarnings(line.name, model, sheet, checks));

  const stored = await reconcileSyncWarnings(supabase, {
    productLine: line.name,
    readModels: products.keys(),
    wholeLine: true,
    checkedKinds: checks ? [...SHEET_KINDS, ...RULE_KINDS] : SHEET_KINDS,
    found,
  });

  const now = new Date().toISOString();
  const asOpen: OpenWarning[] = found.map((w) => ({ ...w, first_seen_at: now }));
  const [group] = groupOpenWarnings(asOpen.filter((w) => !isSuggestion(w.kind)), [line]);
  const [suggestions] = groupOpenWarnings(asOpen.filter((w) => isSuggestion(w.kind)), [line]);

  return NextResponse.json({
    line: line.name,
    models: products.size,
    places: group?.items.length ?? 0,
    items: group?.items ?? [],
    suggestions: suggestions?.items.length ?? 0,
    rulesChecked: checks !== null,
    // The check itself worked even if the list could not be updated; the
    // page says so instead of pretending the list is current.
    stored: stored.ok,
  });
}
