import { describe, expect, it } from "vitest";
import { planWarningReconcile, type FoundWarning, type OpenWarningRow } from "./warning-store";

const NOW = "2026-12-10T01:00:00.000Z";
const EARLIER = "2026-12-01T01:00:00.000Z";

const unlabeled = (product_name: string, row: number): FoundWarning => ({
  product_line: "Cloud L3 Switch",
  product_name,
  kind: "unlabeled_row",
  key: String(row),
  message: `第 ${row} 列 A 欄沒有標籤`,
});
const open = (id: number, product_name: string, row: number): OpenWarningRow => ({
  id,
  product_name,
  kind: "unlabeled_row",
  key: String(row),
  first_seen_at: EARLIER,
});

const ALL_KINDS = ["duplicate_section", "unlabeled_row", "hidden_column", "hidden_row", "missing_required", "style"] as const;
const base = { productLine: "Cloud L3 Switch", wholeLine: true, now: NOW, checkedKinds: ALL_KINDS };

describe("planWarningReconcile", () => {
  it("opens a new warning, starting now", () => {
    const plan = planWarningReconcile({ ...base, readModels: ["ECS8830F"], found: [unlabeled("ECS8830F", 132)], open: [] });
    expect(plan.resolveIds).toEqual([]);
    expect(plan.upserts).toEqual([
      expect.objectContaining({ product_name: "ECS8830F", key: "132", first_seen_at: NOW, last_seen_at: NOW, resolved_at: null }),
    ]);
  });

  it("keeps first_seen_at for a problem that is still there", () => {
    const plan = planWarningReconcile({
      ...base,
      readModels: ["ECS8830F"],
      found: [unlabeled("ECS8830F", 132)],
      open: [open(7, "ECS8830F", 132)],
    });
    expect(plan.upserts[0]).toMatchObject({ first_seen_at: EARLIER, last_seen_at: NOW });
    expect(plan.resolveIds).toEqual([]);
  });

  it("resolves an open warning the sheet no longer has", () => {
    // The PM filled A132: the read found nothing for ECS8830F.
    const plan = planWarningReconcile({ ...base, readModels: ["ECS8830F"], found: [], open: [open(7, "ECS8830F", 132)] });
    expect(plan.upserts).toEqual([]);
    expect(plan.resolveIds).toEqual([7]);
  });

  it("leaves models this run did not read alone on a single-model sync", () => {
    const plan = planWarningReconcile({
      ...base,
      wholeLine: false,
      readModels: ["ECS8830F"],
      found: [],
      open: [open(7, "ECS8830F", 132), open(8, "ECS8854F", 132)],
    });
    expect(plan.resolveIds).toEqual([7]);
  });

  it("resolves warnings of a model the sheet no longer lists, when the whole line was read", () => {
    const plan = planWarningReconcile({
      ...base,
      readModels: ["ECS8830F"],
      found: [unlabeled("ECS8830F", 132)],
      open: [open(7, "ECS8830F", 132), open(9, "ECS-EOL", 40)],
    });
    expect(plan.resolveIds).toEqual([9]);
  });

  it("treats a moved row as a new problem and resolves the old row number", () => {
    // A row inserted above shifts the problem from 132 to 133.
    const plan = planWarningReconcile({
      ...base,
      readModels: ["ECS8830F"],
      found: [unlabeled("ECS8830F", 133)],
      open: [open(7, "ECS8830F", 132)],
    });
    expect(plan.upserts.map((u) => [u.key, u.first_seen_at])).toEqual([["133", NOW]]);
    expect(plan.resolveIds).toEqual([7]);
  });

  it("writes one row when the same problem is reported twice in a run", () => {
    const plan = planWarningReconcile({
      ...base,
      readModels: ["ECS8830F"],
      found: [unlabeled("ECS8830F", 132), unlabeled("ECS8830F", 132)],
      open: [],
    });
    expect(plan.upserts).toHaveLength(1);
  });

  it("leaves kinds it did not check alone — rules that failed to load resolve nothing", () => {
    const styleOpen: OpenWarningRow = { id: 9, product_name: "ECS8830F", kind: "style", key: "rule:4", first_seen_at: EARLIER };
    const plan = planWarningReconcile({
      ...base,
      checkedKinds: ["duplicate_section", "unlabeled_row", "hidden_column", "hidden_row"],
      readModels: ["ECS8830F"],
      found: [],
      open: [styleOpen, open(7, "ECS8830F", 132)],
    });
    expect(plan.resolveIds).toEqual([7]);
  });

  it("does not store a found warning of a kind outside the run's scope", () => {
    const plan = planWarningReconcile({
      ...base,
      checkedKinds: ["unlabeled_row"],
      readModels: ["ECS8830F"],
      found: [{ ...unlabeled("ECS8830F", 132), kind: "style", key: "rule:1" }],
      open: [],
    });
    expect(plan.upserts).toEqual([]);
  });
});
