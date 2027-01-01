import { describe, expect, it } from "vitest";
import { pack, unpack } from "./pack.ts";

describe("pack", () => {
  it("gets back the same text, whatever letters it has", async () => {
    const text = JSON.stringify(["Sigur Rós", "きゃりー", "🎸", ""]);
    expect(await unpack(await pack(text))).toBe(text);
  });

  it("copes with more than fits in one call, and makes it smaller", async () => {
    const text = Array.from({ length: 200_000 }, (_, i) => `${i * i}`).join();
    const packed = await pack(text);
    expect(packed.length).toBeGreaterThan(0x8000 * 2);
    expect(packed.length).toBeLessThan(text.length);
    expect(await unpack(packed)).toBe(text);
  });
});
