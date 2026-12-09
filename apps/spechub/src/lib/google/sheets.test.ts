import { describe, expect, it } from "vitest";
import { findUnlabeledValueRows, isSpecFootnoteLabel } from "./sheets";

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
