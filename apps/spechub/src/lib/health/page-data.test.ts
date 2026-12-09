import { describe, expect, it } from "vitest";
import {
  countPlaces,
  formatTwTime,
  groupOpenWarnings,
  jobStatuses,
  quotedValue,
  type OpenWarning,
} from "./page-data";

const SEEN = "2026-12-09T15:00:00.000Z";
const w = (line: string, model: string, row: number, value: string, seen = SEEN): OpenWarning => ({
  product_line: line,
  product_name: model,
  kind: "unlabeled_row",
  key: String(row),
  message: `第 ${row} 列 A 欄沒有標籤（合併儲存格的下面幾列也算），這格沒有同步：「${value}」`,
  first_seen_at: seen,
});
const sheets = [
  { name: "Cloud L3 Switch", sheet_id: "L3SHEET", detail_specs_gid: "695727441" },
  { name: "Cloud PDU", sheet_id: "PDUSHEET", detail_specs_gid: "180970413" },
];

describe("quotedValue", () => {
  it("takes the last 「…」 of a sync message", () => {
    expect(quotedValue("第 50 列 A 欄沒有標籤（合併儲存格的下面幾列也算），這格沒有同步：「FCC / IC」")).toBe("FCC / IC");
    expect(quotedValue("no quotes")).toBe("");
  });
});

describe("groupOpenWarnings", () => {
  it("counts one row shared by four models as one place", () => {
    const rows = ["ECS8830F", "ECS8854F", "ECS6824F", "ECS8528F"].map((m) => w("Cloud L3 Switch", m, 132, "FCC / IC"));
    const groups = groupOpenWarnings(rows, sheets);
    expect(countPlaces(groups)).toBe(1);
    expect(groups[0]).toMatchObject({ line: "Cloud L3 Switch", modelCount: 4 });
    expect(groups[0].items[0]).toMatchObject({
      kind: "unlabeled_row",
      firstRow: 132,
      lastRow: 132,
      values: ["FCC / IC"],
      models: ["ECS6824F", "ECS8528F", "ECS8830F", "ECS8854F"],
      href: "https://docs.google.com/spreadsheets/d/L3SHEET/edit#gid=695727441&range=A131:A132",
    });
  });

  it("merges a merged-cell run (consecutive rows, same models) into one place", () => {
    const models = ["ECP106", "ECP214"];
    const rows = models.flatMap((m) => [
      w("Cloud PDU", m, 23, "IEC-C13 Inlet"),
      w("Cloud PDU", m, 24, "Rest Button"),
      w("Cloud PDU", m, 25, "15A Circuit Breaker"),
    ]);
    const [group] = groupOpenWarnings(rows, sheets);
    expect(group.items).toHaveLength(1);
    expect(group.items[0]).toMatchObject({
      firstRow: 23,
      lastRow: 25,
      values: ["IEC-C13 Inlet", "Rest Button", "15A Circuit Breaker"],
      href: "https://docs.google.com/spreadsheets/d/PDUSHEET/edit#gid=180970413&range=A22:A25",
    });
  });

  it("keeps rows apart when they are not consecutive or hit different models", () => {
    const rows = [
      w("Cloud PDU", "ECP106", 23, "a"),
      w("Cloud PDU", "ECP106", 25, "c"), // gap at 24
      w("Cloud PDU", "ECP214", 26, "d"), // different model set
    ];
    const [group] = groupOpenWarnings(rows, sheets);
    expect(group.items.map((i) => (i.kind === "unlabeled_row" ? [i.firstRow, i.lastRow] : null))).toEqual([
      [23, 23],
      [25, 25],
      [26, 26],
    ]);
  });

  it("lists a duplicated section once per category, and the earliest first-seen date", () => {
    const dup = (model: string, seen: string): OpenWarning => ({
      product_line: "Cloud L3 Switch",
      product_name: model,
      kind: "duplicate_section",
      key: "Compliance",
      message: "規格表有重複分類：「Compliance」出現 2 次",
      first_seen_at: seen,
    });
    const [group] = groupOpenWarnings([dup("ECS8830F", "2026-12-09T00:00:00Z"), dup("ECS8854F", "2026-12-01T00:00:00Z")], sheets);
    expect(group.items).toEqual([
      expect.objectContaining({ kind: "duplicate_section", category: "Compliance", models: ["ECS8830F", "ECS8854F"], since: "2026-12-01T00:00:00Z" }),
    ]);
  });

  it("has no link when the line has no sheet configured", () => {
    const [group] = groupOpenWarnings([w("Unknown Line", "X1", 5, "v")], sheets);
    expect(group.items[0].href).toBeNull();
  });

  it("is empty when nothing is open", () => {
    expect(groupOpenWarnings([], sheets)).toEqual([]);
    expect(countPlaces([])).toBe(0);
  });
});

describe("jobStatuses", () => {
  const now = new Date("2026-12-10T02:00:00Z");
  it("tells ok, failed, stale and missing apart", () => {
    const statuses = jobStatuses(
      [
        { job: "sync", last_run_at: "2026-12-10T01:00:00Z", ok: true, detail: "1/1 lines synced" },
        { job: "reindex-products", last_run_at: "2026-12-10T01:30:00Z", ok: false, detail: "boom" },
        { job: "website-check", last_run_at: "2026-12-01T01:30:00Z", ok: true, detail: null },
      ],
      now,
    );
    const byJob = Object.fromEntries(statuses.map((s) => [s.job, s.state]));
    expect(byJob).toMatchObject({ sync: "ok", "reindex-products": "failed", "website-check": "stale", "reindex-web": "missing", health: "missing" });
  });
});

describe("formatTwTime", () => {
  const now = new Date("2026-12-09T15:30:00Z"); // 23:30 in Taipei
  it("speaks Taiwan time", () => {
    expect(formatTwTime("2026-12-09T15:04:00Z", now)).toEqual({ main: "今天 23:04", ago: null });
    // 15:30 UTC on the 8th is 23:30 on the 8th in Taipei: yesterday.
    expect(formatTwTime("2026-12-08T15:30:00Z", now)).toEqual({ main: "昨天 23:30", ago: null });
    // 16:30 UTC on the 8th is already the 9th in Taipei: today.
    expect(formatTwTime("2026-12-08T16:30:00Z", now).main).toBe("今天 00:30");
  });

  it("adds how long ago from two days on", () => {
    expect(formatTwTime("2026-07-30T13:00:00Z", now)).toEqual({ main: "07/30 21:00", ago: "132 天前" });
    expect(formatTwTime(null, now)).toEqual({ main: "—", ago: null });
  });
});
