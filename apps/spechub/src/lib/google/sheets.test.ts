import { describe, expect, it } from "vitest";
import { columnLetter, findHiddenCells, findUnlabeledValueRows, isSpecFootnoteLabel, type TabGrid } from "./sheets";

describe("isSpecFootnoteLabel", () => {
  it("matches the bilingual two-line label the sheets actually use", () => {
    // This is the real label, English and Chinese on two lines of one cell.
    // An exact-string match found it in none of the fifteen sheets.
    expect(isSpecFootnoteLabel("Spec Footnote\n規格備註")).toBe(true);
  });

  it("tolerates the spellings and the stray spacing of hand-edited sheets", () => {
    for (const label of [
      "Spec Footnote",
      "  spec  footnote  ",
      "Spec Footnotes",
      "Spec Note",
      "Spec Notes (一行一條)",
      "規格備註",
      "規格備註 Spec Footnote",
      "規格註記",
    ]) {
      expect(isSpecFootnoteLabel(label), label).toBe(true);
    }
  });

  it("leaves the other rows of the tab alone", () => {
    for (const label of [
      "Model Name",
      "Model #",
      "Status",
      "Headline",
      "Single Overview",
      "Key Feature Lists \n (條列式功能，最多12項)",
      "DS Feature Groups",
      "Product List Tag (勾選 for products list page)",
      "Product Highlights\n(Product card item)",
      "",
    ]) {
      expect(isSpecFootnoteLabel(label), label).toBe(false);
    }
  });
});

describe("findUnlabeledValueRows", () => {
  // Shape of the Cloud Switch sheet on 2026-12-09: the certifications sat
  // one row below the "Compliance" header, with column A empty.
  const rows: unknown[][] = [
    ["Model Name", "Switch A", "Switch B"],
    ["Model #", "ECS1008P", "ECS5828P"],
    ["Technical Specifications"],
    ["Package Contents", "1x Switch", "1x Switch"],
    ["Compliance"],
    ["", "", "FCC\nIC\nCE EMC\nUL\nVCCI"],
  ];

  it("reports the row, 1-based, for the model that has a value there", () => {
    expect(findUnlabeledValueRows(rows, 2)).toEqual([{ row: 6, preview: "FCC / IC / CE EMC / UL / VCCI" }]);
  });

  it("says nothing for a model whose cell is empty or '-'", () => {
    expect(findUnlabeledValueRows(rows, 1)).toEqual([]);
    const dash = rows.map((r, i) => (i === 5 ? ["", "-", "-"] : r));
    expect(findUnlabeledValueRows(dash, 2)).toEqual([]);
  });

  it("ignores the header band above Technical Specifications", () => {
    const header: unknown[][] = [["", "Cloud Switch", "Cloud Switch"], ...rows];
    expect(findUnlabeledValueRows(header, 2).map((u) => u.row)).toEqual([7]);
  });

  it("skips the family row above Model # when there is no Technical Specifications row", () => {
    // Broadband EOC: row 1 is ("", "Outdoor", "Outdoor"), the spec header is
    // spelled "Technical/Hardware Specifications".
    const eoc: unknown[][] = [
      ["", "Outdoor", "Outdoor"],
      ["Model #", "EOC655", "EOC600"],
      ["Technical/Hardware Specifications"],
      ["Physical Interfaces", "1 x RJ45", "1 x RJ45"],
      ["", "Reset Button", ""],
    ];
    expect(findUnlabeledValueRows(eoc, 1)).toEqual([{ row: 5, preview: "Reset Button" }]);
    expect(findUnlabeledValueRows(eoc, 2)).toEqual([]);
  });

  it("shortens long values for the notification", () => {
    const long = [["Technical Specifications"], ["", "x".repeat(60)]];
    expect(findUnlabeledValueRows(long, 1)[0].preview).toBe(`${"x".repeat(40)}…`);
  });
});

describe("columnLetter", () => {
  it("counts like the sheet does", () => {
    expect([0, 25, 26, 30, 51, 52].map(columnLetter)).toEqual(["A", "Z", "AA", "AE", "AZ", "BA"]);
  });
});

describe("findHiddenCells", () => {
  const grid = (rows: unknown[][], hiddenCols: number[] = [], hiddenRows: number[] = [], title = "Detail Specs"): TabGrid => ({
    title,
    rows,
    hiddenCols: new Set(hiddenCols),
    hiddenRows: new Set(hiddenRows),
  });
  // row 0 name, row 1 Model #, row 2 header, rows 3.. specs; col 1 ECW200, col 2 ENS202 (EOL)
  const detailRows = [
    ["Model Name", "Cloud6 2x2 Lite", "ENS202 (EOL)"],
    ["Model #", "ECW200", "ENS202"],
    ["Technical Specifications", "", ""],
    ["General", "", ""],
    ["Antenna", "4 dBi", "5 dBi"],
    ["ULPP", "-", "-"],
    ["Static ARP", "", "Yes"],
  ];

  it("reports the model's hidden column, but not one marked EOL", () => {
    const detail = grid(detailRows, [1, 2]);
    expect(findHiddenCells(detail, 1, null, null)).toEqual([
      { tab: "detail", tabTitle: "Detail Specs", kind: "column", ref: "B", label: "" },
    ]);
    expect(findHiddenCells(detail, 2, null, null)).toEqual([]);
  });

  it("reports a hidden row only where this model has a value that prints", () => {
    const detail = grid(detailRows, [], [4, 5, 6]);
    expect(findHiddenCells(detail, 1, null, null).map((h) => h.ref)).toEqual(["5"]);
    expect(findHiddenCells(detail, 2, null, null).map((h) => h.ref)).toEqual(["5", "7"]);
  });

  it("ignores hidden rows above the specs (the header band)", () => {
    expect(findHiddenCells(grid(detailRows, [], [0]), 1, null, null)).toEqual([]);
  });

  it("in the overview tab, only the rows sync reads", () => {
    const overview = grid(
      [["Model #", "ECW200"], ["Description", "internal note"], ["Headline", "Wi-Fi 6 AP"]],
      [],
      [1, 2],
      "(1)Web -Overview",
    );
    expect(findHiddenCells(grid(detailRows), 1, overview, 1)).toEqual([
      { tab: "overview", tabTitle: "(1)Web -Overview", kind: "row", ref: "3", label: "Headline" },
    ]);
  });
});
