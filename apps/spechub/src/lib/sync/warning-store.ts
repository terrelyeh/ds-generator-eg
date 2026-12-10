/**
 * Keep `sync_warnings` (migration 00064) in step with what sync just read.
 *
 * The decision is a pure function, `planWarningReconcile`, so it can be
 * tested without a database; `reconcileSyncWarnings` only runs its plan.
 *
 * The rule: for every model this run READ, the open warnings become exactly
 * the ones found now — new ones open, repeated ones refresh, missing ones
 * resolve. Models the run did not read are left alone, because an unread
 * sheet says nothing about whether a problem was fixed. When the whole line
 * was read, open warnings for models the sheet no longer lists resolve too:
 * the column is gone, and so is the problem.
 *
 * And only the KINDS the run checked: when the Settings rules failed to load,
 * sync still checks the sheet itself but must not resolve style or
 * missing-required warnings it never looked for.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { logIfDbError } from "@eg/db/errors";
import type { SyncWarning } from "@/lib/notifications";

export type StoredWarningKind =
  | "duplicate_section"
  | "unlabeled_row"
  | "hidden_column"
  | "hidden_row"
  | "missing_required"
  | "style"
  | "layout"
  | "duplicate_model"
  | "not_in_overview";

/** A warning sync found, with what makes it the same problem next time. */
export interface FoundWarning extends SyncWarning {
  kind: StoredWarningKind;
  key: string;
}

/** An open row as it sits in the table. */
export interface OpenWarningRow {
  id: number;
  product_name: string;
  kind: string;
  key: string;
  first_seen_at: string;
}

export interface WarningUpsert {
  product_line: string;
  product_name: string;
  kind: StoredWarningKind;
  key: string;
  message: string;
  first_seen_at: string;
  last_seen_at: string;
  resolved_at: null;
}

export interface ReconcilePlan {
  upserts: WarningUpsert[];
  resolveIds: number[];
}

const identity = (w: { product_name: string; kind: string; key: string }) =>
  `${w.product_name}\u0000${w.kind}\u0000${w.key}`;

export function planWarningReconcile(input: {
  productLine: string;
  /** Models whose sheet columns this run actually parsed. */
  readModels: Iterable<string>;
  /** True when the whole line was read, not just one `?model=`. */
  wholeLine: boolean;
  /** The kinds this run looked for. Open rows of other kinds are left alone. */
  checkedKinds: Iterable<StoredWarningKind>;
  found: FoundWarning[];
  /** Open rows for this line, as loaded before the run's writes. */
  open: OpenWarningRow[];
  now: string;
}): ReconcilePlan {
  const read = new Set(input.readModels);
  const checked = new Set<string>(input.checkedKinds);
  const openByIdentity = new Map(input.open.map((r) => [identity(r), r]));

  const upserts: WarningUpsert[] = [];
  const seen = new Set<string>();
  for (const w of input.found) {
    if (!checked.has(w.kind)) continue; // found but not part of this run's scope
    const id = identity(w);
    if (seen.has(id)) continue; // the same problem reported twice in one run
    seen.add(id);
    upserts.push({
      product_line: input.productLine,
      product_name: w.product_name,
      kind: w.kind,
      key: w.key,
      message: w.message,
      // A problem that is still open keeps the day it was first seen; a new
      // one — or one that had been fixed and came back — starts now.
      first_seen_at: openByIdentity.get(id)?.first_seen_at ?? input.now,
      last_seen_at: input.now,
      resolved_at: null,
    });
  }

  const resolveIds = input.open
    .filter((r) => checked.has(r.kind))
    .filter((r) => !seen.has(identity(r)))
    .filter((r) => read.has(r.product_name) || input.wholeLine)
    .map((r) => r.id);

  return { upserts, resolveIds };
}

/**
 * How many of a line's products are live (status active, or never set), for
 * the count-drop check. null when it can't be read — the caller then skips
 * that check rather than guess.
 */
export async function countActiveProducts(supabase: SupabaseClient, productLineId: string): Promise<number | null> {
  const res = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("product_line_id", productLineId)
    .or("status.is.null,status.eq.active");
  if (!logIfDbError(`active product count ${productLineId}`, res)) return null;
  return res.count ?? 0;
}

/**
 * Load, plan and write. Never throws: the warnings table is a record of
 * what sync noticed, and failing to keep it must not fail the sync itself —
 * but a failure is logged, and returned so the caller can report it.
 */
export async function reconcileSyncWarnings(
  supabase: SupabaseClient,
  args: {
    productLine: string;
    readModels: Iterable<string>;
    wholeLine: boolean;
    checkedKinds: Iterable<StoredWarningKind>;
    found: FoundWarning[];
  },
): Promise<{ ok: boolean; opened: number; resolved: number }> {
  try {
    const openRes = await supabase
      .from("sync_warnings")
      .select("id, product_name, kind, key, first_seen_at")
      .eq("product_line", args.productLine)
      .is("resolved_at", null);
    // logIfDbError returns true when there was NO error.
    if (!logIfDbError(`sync_warnings load ${args.productLine}`, openRes)) {
      return { ok: false, opened: 0, resolved: 0 };
    }
    const now = new Date().toISOString();
    const plan = planWarningReconcile({
      ...args,
      open: (openRes.data ?? []) as OpenWarningRow[],
      now,
    });

    let ok = true;
    if (plan.upserts.length > 0) {
      ok &&= logIfDbError(
        `sync_warnings upsert ${args.productLine}`,
        await supabase.from("sync_warnings").upsert(plan.upserts, { onConflict: "product_name,kind,key" }),
      );
    }
    if (plan.resolveIds.length > 0) {
      ok &&= logIfDbError(
        `sync_warnings resolve ${args.productLine}`,
        await supabase.from("sync_warnings").update({ resolved_at: now }).in("id", plan.resolveIds),
      );
    }
    const openIds = new Set(((openRes.data ?? []) as OpenWarningRow[]).map(identity));
    return {
      ok,
      opened: plan.upserts.filter((u) => !openIds.has(identity(u))).length,
      resolved: plan.resolveIds.length,
    };
  } catch (err) {
    console.error(`[sync_warnings] ${args.productLine} threw:`, err instanceof Error ? err.message : String(err));
    return { ok: false, opened: 0, resolved: 0 };
  }
}
