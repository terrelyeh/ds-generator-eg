import { describe, expect, it } from "vitest";
import { cellToCleanValue } from "./sheets";

type Run = { startIndex?: number; format?: { strikethrough?: boolean } };

/** Mark [start, end) as struck through, the way the Sheets API reports runs. */
function runsWithStrike(length: number, ranges: Array<[number, number]>): Run[] {
  const points = new Map<number, boolean>();
  points.set(0, false);
  for (const [s, e] of ranges) {
    points.set(s, true);
    if (e < length) points.set(e, false);
  }
  return [...points.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([startIndex, strike]) => ({ startIndex, format: strike ? { strikethrough: true } : {} }));
}

const cell = (text: string, runs?: Run[], cellStrike = false) => ({
  formattedValue: text,
  textFormatRuns: runs,
  effectiveFormat: { textFormat: { strikethrough: cellStrike } },
});

// Real cells from Cloud Switch "Detail Specs", read 2026-12-22.
const ECS1008P_L2 =
  "802.1D Spanning Tree\n802.1w Rapid Spanning Tree\n802.1S Rapid Spanning Tree\nLoopback Detection\nMulticast Filtering\nIGMP Snooping\n802.1Q VLANtagging\n802.3x flow control\n802.3ad Link Aggregation\nIPv4 DHCP Relay\nIPv4 DHCP Snooping\nIPv4 DHCP Snooping Source MAC Address Check-up\nARP Packet Validation (additional validation checks)\nVoice VLAN\nPort-based VLAN\nCoS Mapping\n802. 1X Radius Authentication Protocol\nIPv4 Settings/ IPv6 Settings\nIEEE 802. 3az Energy Efficeient Ethernet (EEE)\nCommand Line Interface (CLI)\nSSH Server\nTelnet Server\nTFTP Client\nConfiguration Upgrade/ Backup\nSimple Network Time Protocol (SNTP)\nSYSLOG\nBroadcast/Unknown Multicast/Unknown Unicast Storm Control ";
const ECS1008P_L2_RUNS: Run[] = [
  { format: {} },
  { startIndex: 127, format: { strikethrough: true } },
  { startIndex: 128, format: {} },
  { startIndex: 353, format: { strikethrough: true } },
  { startIndex: 354, format: {} },
];
const ECS1112FP_L2 = ECS1008P_L2.replace("802.1Q VLANtagging", "802.1Q VLAN tagging");
const ECS1112FP_L2_RUNS: Run[] = [
  { format: {} },
  { startIndex: 94, format: {} },
  { startIndex: 113, format: { strikethrough: true } },
  { startIndex: 114, format: {} },
  { startIndex: 127, format: { strikethrough: true } },
  { startIndex: 128, format: {} },
  { startIndex: 354, format: { strikethrough: true } },
  { startIndex: 355, format: {} },
  { startIndex: 621, format: {} },
];
const ECS1008P_PKG =
  "1x Cloud Managed Gigabit Switch\n1x Product Card\n1x Power Adapter\n1x Power Cord\n1x Wall Mount Kit\n1x Rubber Feet Cushion";
const ECS1008P_PKG_RUNS: Run[] = [
  { format: {} },
  { startIndex: 96, format: { strikethrough: true } },
  { startIndex: 97, format: {} },
];

describe("cellToCleanValue — strikethrough", () => {
  it("ECS1008P row 43: a strikethrough on the line break alone keeps the lines apart", () => {
    expect(ECS1008P_L2[127]).toBe("\n");
    expect(ECS1008P_L2[353]).toBe("\n");
    expect(cellToCleanValue(cell(ECS1008P_L2, ECS1008P_L2_RUNS))).toBe(ECS1008P_L2);
  });

  it("ECS1112FP row 43: three struck line breaks keep all three boundaries", () => {
    for (const i of [113, 127, 354]) expect(ECS1112FP_L2[i]).toBe("\n");
    const out = cellToCleanValue(cell(ECS1112FP_L2, ECS1112FP_L2_RUNS)) as string;
    expect(out).toBe(ECS1112FP_L2);
    expect(out).not.toContain("FilteringIGMP");
    expect(out).not.toContain("VLANCoS");
  });

  it("ECS1008P B49 Package Contents: struck line break keeps Wall Mount Kit and Rubber Feet apart", () => {
    expect(ECS1008P_PKG[96]).toBe("\n");
    expect(cellToCleanValue(cell(ECS1008P_PKG, ECS1008P_PKG_RUNS))).toBe(ECS1008P_PKG);
  });

  it("removes a fully struck line together with its line break", () => {
    const text = "A\nB\nC";
    // "B\n" struck
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[2, 4]])))).toBe("A\nC");
    // only "B" struck, its line break not
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[2, 3]])))).toBe("A\nC");
  });

  it("removes a fully struck first or last line without leaving a blank line", () => {
    const text = "A\nB\nC";
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[0, 2]])))).toBe("B\nC");
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[4, 5]])))).toBe("A\nB");
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[3, 5]])))).toBe("A\nB");
  });

  it("removes struck text inside a line and keeps the rest (foo ~~bar~~ baz)", () => {
    const text = "foo bar baz";
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[4, 7]])))).toBe("foo  baz");
    const multi = "keep\nfoo bar baz\nkeep";
    expect(cellToCleanValue(cell(multi, runsWithStrike(multi.length, [[9, 12]])))).toBe("keep\nfoo  baz\nkeep");
  });

  it("still removes deprecated Package Contents items, as before", () => {
    const text = "1x Switch\n1x Ground Screw Set\n1x Power Cord";
    const s = text.indexOf("1x Ground");
    // Previously left a blank line here; the struck line is now removed with its break.
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[s, s + "1x Ground Screw Set".length]])))).toBe(
      "1x Switch\n1x Power Cord",
    );
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[s, s + "1x Ground Screw Set\n".length]])))).toBe(
      "1x Switch\n1x Power Cord",
    );
  });

  it("returns empty when the whole cell is struck, via runs or via the cell format", () => {
    const text = "A\nB";
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[0, 3]])))).toBe("");
    expect(cellToCleanValue(cell(text, undefined, true))).toBe("");
    expect(cellToCleanValue(cell(text, [], true))).toBe("");
  });

  it("treats a first run without startIndex as starting at 0", () => {
    const text = "old\nnew";
    expect(cellToCleanValue(cell(text, [{ format: { strikethrough: true } }, { startIndex: 4, format: {} }]))).toBe("new");
  });

  it("keeps intentional blank lines that carry no strikethrough", () => {
    expect(cellToCleanValue(cell("A\n\nB"))).toBe("A\n\nB");
    const text = "A\n\n~~B~~\nC".replace(/~~/g, "");
    const s = text.indexOf("B");
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[s, s + 1]])))).toBe("A\n\nC");
  });

  it("leaves a normal multi-line cell untouched, with or without unstruck runs", () => {
    const text = "802.3by  25Gbase Ethernet\r\n802.3cc  25Gbase Ethernet\n 802.3x Full-Duplex Flow Control ";
    expect(cellToCleanValue(cell(text))).toBe(text);
    expect(cellToCleanValue(cell(text, [{ format: {} }, { startIndex: 5, format: {} }]))).toBe(text);
  });

  it("keeps \\r\\n line breaks when cleaning other lines", () => {
    const text = "A\r\nB\r\nC";
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[3, 4]])))).toBe("A\r\nC");
    expect(cellToCleanValue(cell(text, runsWithStrike(text.length, [[4, 5]])))).toBe("A\r\nB\r\nC");
  });

  it("keeps numeric cells numeric and empty cells empty", () => {
    expect(cellToCleanValue({ formattedValue: "42", userEnteredValue: { numberValue: 42 } })).toBe(42);
    expect(cellToCleanValue(null)).toBe("");
    expect(cellToCleanValue({ formattedValue: "" })).toBe("");
  });
});
