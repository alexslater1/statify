import { describe, expect, it } from "vitest";
import { findAlbums, findNewAlbums, type Ask } from "./catalogue.ts";

const group = (id: string, title: string, more = {}) => ({
  id,
  title,
  count: 1,
  "primary-type": "Album",
  "first-release-date": "2020-01-01",
  "artist-credit": [{ name: "Jo Example" }],
  ...more,
});

const SONGS = ["Ash", "Birch", "Cedar", "Dogwood", "Elm"];

const withLengths = (titles: string[]) =>
  titles.map((title) => ({ title, length: 180_000 }));

/** MusicBrainz with these albums, and the tracks on each release of them. */
function musicBrainz(
  groups: ReturnType<typeof group>[],
  releases: Record<string, string[][]>,
) {
  const asked: string[] = [];
  const ask = (async (path, search) => {
    asked.push(`${path} ${search.query ?? search["release-group"]}`);
    if (path === "release-group") return { "release-groups": groups };
    if (path === "release") {
      return {
        releases: releases[search["release-group"]].map((tracks) => ({
          date: "2021-02-03",
          media: [{ tracks: withLengths(tracks) }],
        })),
      };
    }
    return {
      recordings: groups.flatMap((g) =>
        releases[g.id][0].map((title) => ({
          title,
          releases: [{ "release-group": g }],
        })),
      ),
    };
  }) as Ask;
  return { ask, asked };
}

describe("findAlbums", () => {
  const played = { artist: "Jo Example", title: "Lanterns", songs: SONGS };

  it("gives an album's details, with its most common edition first", async () => {
    const { ask } = musicBrainz([group("a", "Lanterns")], {
      a: [[...SONGS, "Fir"], SONGS, SONGS],
    });
    expect(await findAlbums([played], ask)).toEqual([
      {
        id: "a",
        title: "Lanterns",
        types: ["Album"],
        released: "2020-01-01",
        editions: [
          { releases: 2, tracks: withLengths(SONGS) },
          { releases: 1, tracks: withLengths([...SONGS, "Fir"]) },
        ],
      },
    ]);
  });

  it("looks for several in one request, and keeps them in order", async () => {
    const { ask, asked } = musicBrainz(
      [group("a", "Lanterns"), group("b", "Sundials")],
      { a: [SONGS], b: [["Gorse"]] },
    );
    const found = await findAlbums(
      [{ ...played, title: "Sundials", songs: ["Gorse"] }, played],
      ask,
    );
    expect(found.map((album) => album?.id)).toEqual(["b", "a"]);
    expect(asked.filter((a) => a.startsWith("release-group"))).toHaveLength(1);
  });

  it("goes by the songs when two have the same title", async () => {
    const { ask } = musicBrainz(
      [
        group("ep", "Lanterns", { count: 9, "primary-type": "EP" }),
        group("album", "Lanterns"),
      ],
      { ep: [["Ash", "Gorse"]], album: [SONGS] },
    );
    expect((await findAlbums([played], ask))[0]?.id).toBe("album");
  });

  it("takes the one with the most songs when none has nearly all", async () => {
    const { ask } = musicBrainz(
      [group("ep", "Lanterns", { count: 9 }), group("album", "Lanterns")],
      { ep: [SONGS.slice(0, 3)], album: [[...SONGS.slice(1), "Gorse"]] },
    );
    const songs = [...SONGS, "Fir"];
    expect((await findAlbums([{ ...played, songs }], ask))[0]?.id).toBe(
      "album",
    );
  });

  it("ignores tags on songs and EP in titles", async () => {
    const { ask } = musicBrainz([group("a", "Lanterns")], {
      a: [["Ash (feat. Al Placeholder)", "Birch"]],
    });
    const [found] = await findAlbums(
      [
        {
          ...played,
          title: "Lanterns - EP",
          songs: ["Ash", "Birch - 2011 Remaster"],
        },
      ],
      ask,
    );
    expect(found?.id).toBe("a");
  });

  it("finds one with a longer title by its songs", async () => {
    const { ask } = musicBrainz([group("a", "Lanterns: A Story")], {
      a: [SONGS],
    });
    expect((await findAlbums([played], ask))[0]?.id).toBe("a");
  });

  it("prefers the closest title to a box set it's in", async () => {
    const { ask } = musicBrainz(
      [group("box", "Lanterns St. / Sundials"), group("a", "Lanterns St.")],
      { box: [[...SONGS, "Fir", "Gorse"]], a: [SONGS] },
    );
    const street = { ...played, title: "Lanterns Street" };
    expect((await findAlbums([street], ask))[0]?.id).toBe("a");
  });

  it("gives null rather than another artist's or a different album", async () => {
    const other = { "artist-credit": [{ name: "Al Placeholder" }] };
    const { ask } = musicBrainz(
      [group("a", "Lanterns", other), group("b", "Greatest Hits")],
      { a: [["Gorse"]], b: [SONGS] },
    );
    expect(await findAlbums([played], ask)).toEqual([null]);
  });
});

describe("findNewAlbums", () => {
  it("finds what an artist's songs are on, but not a compilation", async () => {
    const { ask } = musicBrainz(
      [
        group("hits", "Hits", { "secondary-types": ["Compilation"] }),
        group("single", "Ash", { "primary-type": "Single" }),
        group("new", "Lanterns"),
      ],
      { hits: [SONGS], single: [["Ash"]], new: [SONGS] },
    );
    const found = await findNewAlbums("Jo Example", SONGS, ask);
    expect(found.map(({ title, released }) => [title, released])).toEqual([
      ["Lanterns", "2021-02-03"],
    ]);
  });

  it("needs four of its songs", async () => {
    const { ask } = musicBrainz([group("a", "Lanterns")], {
      a: [["Ash", "Birch", "Cedar", "Gorse"]],
    });
    expect(await findNewAlbums("Jo Example", SONGS, ask)).toEqual([]);
  });
});
