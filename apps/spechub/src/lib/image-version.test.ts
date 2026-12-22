import { describe, expect, it } from "vitest";
import { versionedImageUrl } from "./image-version";

const url = "https://x.supabase.co/storage/v1/object/public/datasheets/images/A/A_product.png";
const bytes = (s: string) => new TextEncoder().encode(s);

describe("versionedImageUrl", () => {
  it("changes when the picture changes", () => {
    expect(versionedImageUrl(url, bytes("old"))).not.toBe(versionedImageUrl(url, bytes("new")));
  });

  it("stays the same when the picture does not", () => {
    expect(versionedImageUrl(url, bytes("same"))).toBe(versionedImageUrl(url, bytes("same")));
  });

  it("replaces an existing version instead of stacking a second one", () => {
    const once = versionedImageUrl(url, bytes("a"));
    expect(versionedImageUrl(once, bytes("a"))).toBe(once);
  });
});
