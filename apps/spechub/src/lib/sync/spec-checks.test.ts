import { describe, expect, it } from "vitest";
import type { SheetProduct } from "@/lib/google/sheets";
import { findMissingRequired, findStyleHits, patternError, ruleMatch, ruleMatches, type MatchMode, type StyleRule } from "./spec-checks";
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

const rule = (id: number, pattern: string, replacement: string, match_mode: MatchMode): StyleRule => ({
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

  it("word_case mode: whole word, exact case", () => {
    const ibs = rule(5, "Ibs", "lbs", "word_case");
    expect(ruleMatches(ibs, "2.2 kg / 4.9 Ibs")).toBe(true);
    expect(ruleMatches(ibs, "2.2 kg / 4.9 lbs")).toBe(false);
    expect(ruleMatches(ibs, "4.9 IBS")).toBe(false);
    const ipsec = rule(6, "IPSec", "IPsec", "word_case");
    expect(ruleMatches(ipsec, "IPSec VPN")).toBe(true);
    expect(ruleMatches(ipsec, "IPsec VPN")).toBe(false);
  });

  it("pattern mode: a case-sensitive regex, returning what it matched", () => {
    const mm = rule(7, "(?<![\\w.])\\d+(?:\\.\\d+)?mm\\b", "數字和 mm 之間空一格", "pattern");
    expect(ruleMatch(mm, "Dimensions: 120mm x 30mm")).toBe("120mm");
    expect(ruleMatch(mm, "Dimensions: 120 mm x 30 mm")).toBeNull();
    expect(ruleMatch(rule(8, "\\d+k\\b", "K 大寫", "pattern"), "MAC table 16K")).toBeNull();
    expect(ruleMatch(rule(8, "\\d+k\\b", "K 大寫", "pattern"), "MAC table 16k")).toBe("16k");
  });

  it("a pattern that cannot be used matches nothing instead of throwing", () => {
    expect(ruleMatches(rule(9, "([a-z", "x", "pattern"), "anything")).toBe(false);
    expect(ruleMatches(rule(10, "a*", "x", "pattern"), "anything")).toBe(false);
  });
});

describe("patternError", () => {
  it("accepts a working pattern", () => {
    expect(patternError("\\d+mm\\b")).toBeNull();
  });
  it("refuses one that does not compile, matches empty text, or is too long", () => {
    expect(patternError("([a-z")).toMatch(/格式寫錯/);
    expect(patternError("x?")).toMatch(/空白/);
    expect(patternError("a".repeat(201))).toMatch(/最多/);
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

  it("a format rule quotes what it matched in each place", () => {
    const p = product({
      spec_sections: [
        { category: "Dimensions & Weight", items: [{ label: "Dimensions", value: "120mm x 30mm" }, { label: "Weight", value: "1.2 kg" }] },
      ],
    });
    const hits = findStyleHits(p, [rule(7, "\\d+mm\\b", "數字和 mm 之間空一格", "pattern")]);
    expect(hits.map((h) => h.where)).toEqual([["Dimensions「120mm」"]]);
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

  it("a format rule's warning names the fix, so every model shares one title", () => {
    const fmt = { ...checks, styleRules: [rule(11, "\\d+mm\\b", "數字和 mm 之間空一格", "pattern")] };
    const p = product({ spec_sections: [{ category: "Physical", items: [{ label: "Dimensions", value: "120mm" }] }] });
    const found = findSheetWarnings("Cloud Switch", "ECS1528", p, fmt).filter((f) => f.kind === "style");
    expect(found.map((f) => [f.key, f.message])).toEqual([["rule:11", "格式：數字和 mm 之間空一格（Dimensions「120mm」）"]]);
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
