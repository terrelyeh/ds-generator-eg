import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sourceFingerprint } from "../../build-version";
import { describeBuild, isNewVersion } from "./app-version";

describe("describeBuild", () => {
  it("uses the Taipei calendar day and a 24-hour clock", () => {
    expect(describeBuild("2026-12-22T16:05:00.000Z")).toEqual({
      version: "2026.12.23",
      updatedAt: "2026-12-23 00:05",
    });
  });

  it("says nothing when the build time is missing or broken", () => {
    expect(describeBuild("")).toBeNull();
    expect(describeBuild("nope")).toBeNull();
  });
});

describe("isNewVersion", () => {
  it("is true only for a different, real id", () => {
    expect(isNewVersion("a", "b")).toBe(true);
    expect(isNewVersion("a", "a")).toBe(false);
  });

  it("does not announce a version it could not read", () => {
    for (const bad of [undefined, null, "", 1]) expect(isNewVersion("a", bad)).toBe(false);
    expect(isNewVersion("", "b")).toBe(false);
  });
});

describe("sourceFingerprint", () => {
  let dir: string;
  const write = (name: string, text: string) => writeFileSync(path.join(dir, "src", name), text);
  const print = () => sourceFingerprint(dir, ["src"]);

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "fingerprint-"));
    mkdirSync(path.join(dir, "src"));
    write("a.ts", "one");
  });
  afterEach(() => rmSync(dir, { recursive: true }));

  it("changes when code changes, and not otherwise", () => {
    const before = print();
    expect(print()).toBe(before);
    write("a.ts", "two");
    expect(print()).not.toBe(before);
  });

  it("ignores tests and docs", () => {
    const before = print();
    write("a.test.ts", "x");
    write("README.md", "x");
    expect(print()).toBe(before);
  });
});
