import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveAlbums } from "./albumStorage.ts";
import { loadAlbums } from "./loadAlbums.ts";
import { pack } from "./pack.ts";
import { writeRealAlbums, type RealAlbums } from "./realAlbums.ts";

const albums = (title: string): RealAlbums => ({
  known: new Map([
    ["a/b", { title, types: ["Album"], tracklists: [["A", "B"]] }],
  ]),
  added: [],
});
const packed = async (title: string, updated_at: string) => ({
  content: await pack(writeRealAlbums(albums(title))),
  updated_at,
});

/** What's shown, one after another, when the database has `newer`. */
async function shown(newer: Awaited<ReturnType<typeof packed>> | null) {
  const titles: (string | null)[] = [];
  const findNewer = vi.fn(async (updatedAt: string | null) =>
    newer?.updated_at === updatedAt ? null : newer,
  );
  await loadAlbums(findNewer, (albums) =>
    titles.push(albums && albums.known.get("a/b")!.title),
  );
  return titles;
}

describe("loadAlbums", () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory();
  });

  it("downloads the albums once, then uses the copy it kept", async () => {
    const first = await packed("Lanterns", "1");
    expect(await shown(first)).toEqual([null, "Lanterns"]);
    expect(await shown(first)).toEqual(["Lanterns"]);
  });

  it("swaps in newer ones", async () => {
    await shown(await packed("Lanterns", "1"));
    const newer = await packed("Sundials", "2");
    expect(await shown(newer)).toEqual(["Lanterns", "Sundials"]);
    expect(await shown(newer)).toEqual(["Sundials"]);
  });

  it("works when the database has none", async () => {
    expect(await shown(null)).toEqual([null]);
  });

  it("downloads them again if the copy is broken", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await saveAlbums({ content: "nonsense", updated_at: "1" });
    expect(await shown(await packed("Lanterns", "1"))).toEqual([
      null,
      "Lanterns",
    ]);
  });

  it("still shows the copy when it can't reach the database", async () => {
    await shown(await packed("Lanterns", "1"));
    const show = vi.fn();
    const offline = () => Promise.reject(new Error("offline"));
    await expect(loadAlbums(offline, show)).rejects.toThrow("offline");
    expect(show).toHaveBeenCalledExactlyOnceWith(albums("Lanterns"));
  });
});
