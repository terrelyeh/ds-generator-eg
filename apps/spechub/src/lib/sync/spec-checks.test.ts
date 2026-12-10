import { describe, expect, it } from "vitest";
import type { SheetProduct } from "@/lib/google/sheets";
import { findMissingRequired, findStyleHits, ruleMatches, type StyleRule } from "./spec-checks";
import { countDropWarning, findSheetWarnings, isSuggestion, layoutWarnings, lineScope } from "./sheet-warnings";

const product = (over: Partial<SheetProduct> = {}): SheetProduct => ({
  model_name: "ECS1528",
  subtitle: "",
  full_name: "Cloud Switch",
  overview: "",
  headline: "",
  features: [],
  status: "active",
  ds_features: null,
  spec_notes: "",
  spec_sections: [],
  unlabeled_rows: [],
  hidden: [],
  ...over,
});

const rule = (id: number, pattern: string, replacement: string, match_mode: "text" | "word"): StyleRule => ({
  id,
  pattern,
  replacement,
  match_mode,
});

describe("ruleMatches", () => {
  it("word mode: any case, whole words only", () => {
    const r = rule(1, "Filitering", "Filtering", "word");
    expect(ruleMatches(r, "Multicast Filitering\nIGMP")).toBe(true);
    expect(ruleMatches(r, "multicast filitering")).toBe(true);
    expect(ruleMatches(r, "PreFilitering")).toBe(false);
    expect(ruleMatches(r, "Filtering")).toBe(false);
  });

  it("word mode keeps hyphens literal", () => {
    expect(ruleMatches(rule(2, "wire-less", "wireless", "word"), "1201 Mbps wire-less data rate")).toBe(true);
  });

  it("text mode is case-sensitive and finds symbols inside words", () => {
    const deg = rule(3, "º", "°", "text");
    expect(ruleMatches(deg, "-20ºC~60ºC")).toBe(true);
    expect(ruleMatches(deg, "-20°C~60°C")).toBe(false);
    expect(ruleMatches(rule(4, "° C", "°C", "text"), "5%~95% @ 40° C")).toBe(true);
  });
});

describe("findStyleHits", () => {
  it("names where each rule hits, once per place", () => {
    const p = product({
      headline: "Rackmout 4-Bay AI Cloud NVS",
      spec_sections: [
        { category: "L2 Software Features", items: [{ label: "Common L2 Features", value: "Multicast Filitering" }] },
      ],
    });
    const hits = findStyleHits(p, [rule(1, "Filitering", "Filtering", "word"), rule(2, "Rackmout", "Rackmount", "word"), rule(3, "º", "°", "text")]);
    expect(hits.map((h) => [h.rule.id, h.where])).toEqual([
      [1, ["Common L2 Features"]],
      [2, ["Headline"]],
    ]);
  });
});

describe("findMissingRequired", () => {
  const compliance = { id: 1, category: "Compliance", label: null };

  it("flags a model with no such category", () => {
    expect(findMissingRequired(product(), [compliance])).toEqual([compliance]);
  });

  it("is met by a category with rows, any case or spacing", () => {
    const p = product({ spec_sections: [{ category: " compliance ", items: [{ label: "Regulatory Compliance", value: "FCC" }] }] });
    expect(findMissingRequired(p, [compliance])).toEqual([]);
  });

  it("a required row needs a real value, not '-'", () => {
    const req = { id: 2, category: "Compliance", label: "Regulatory Compliance" };
    const dash = product({ spec_sections: [{ category: "Compliance", items: [{ label: "Regulatory Compliance", value: "-" }] }] });
    expect(findMissingRequired(dash, [req])).toEqual([req]);
  });
});

describe("findSheetWarnings with rules", () => {
  const checks = {
    styleRules: [rule(7, "Hisotry", "History", "word")],
    requiredByLine: new Map([["Cloud Switch", [{ id: 1, category: "Compliance", label: null }]]]),
  };

  it("adds missing-required and style warnings, keyed for reconcile", () => {
    const p = product({ spec_sections: [{ category: "AI", items: [{ label: "Search", value: "Hisotry search" }] }] });
    const found = findSheetWarnings("Cloud Switch", "ECS1528", p, checks);
    expect(found.map((f) => [f.kind, f.key])).toEqual([
      ["missing_required", "Compliance"],
      ["style", "rule:7"],
    ]);
    expect(found[1].message).toBe("「Hisotry」應寫成「History」（Search）");
  });

  it("does not ask a Pending model for required specs", () => {
    const found = findSheetWarnings("Cloud Switch", "ECS1528", product({ status: "pending" }), checks);
    expect(found.filter((f) => f.kind === "missing_required")).toEqual([]);
  });

  it("skips rule kinds entirely when the rules could not load", () => {
    expect(findSheetWarnings("Cloud Switch", "ECS1528", product(), null)).toEqual([]);
  });

  it("reports hidden cells, keyed by tab so Detail Specs and overview stay apart", () => {
    const p = product({
      hidden: [
        { tab: "detail", tabTitle: "(2)Detail Specs", kind: "column", ref: "AE", label: "" },
        { tab: "overview", tabTitle: "(1)Web -Overview", kind: "row", ref: "5", label: "Headline" },
      ],
    });
    const found = findSheetWarnings("Cloud AP", "ECW200", p, null);
    expect(found.map((f) => [f.kind, f.key])).toEqual([
      ["hidden_column", "detail:AE"],
      ["hidden_row", "overview:5"],
    ]);
  });
});

describe("layout warnings", () => {
  it("a whole-line finding is stored under the line's scope, a model's under the model", () => {
    const found = layoutWarnings("Cloud AP", [
      { model: null, kind: "layout", key: "detail:tab", message: "m1" },
      { model: "ECW502L", kind: "duplicate_model", key: "overview", message: "m2" },
    ]);
    expect(found.map((f) => f.product_name)).toEqual([lineScope("Cloud AP"), "ECW502L"]);
    expect(lineScope("Cloud AP")).toBe("@Cloud AP");
  });

  it("a model missing from the overview is a suggestion; layout is not", () => {
    expect(isSuggestion("not_in_overview")).toBe(true);
    expect(isSuggestion("layout")).toBe(false);
    expect(isSuggestion("duplicate_model")).toBe(false);
  });

  it("count drop: zero read with live models, or half or fewer of four-plus", () => {
    expect(countDropWarning("Cloud AI-NVS", 0, 3)?.key).toBe("count");
    expect(countDropWarning("X", 0, 0)).toBeNull();
    expect(countDropWarning("X", 2, 3)).toBeNull(); // small line, one gone: normal
    expect(countDropWarning("X", 5, 10)?.message).toContain("只從規格表讀到 5 台");
    expect(countDropWarning("X", 6, 10)).toBeNull();
  });
});
