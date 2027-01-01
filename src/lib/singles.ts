import type { Album, Song, Stream } from "./history.ts";
import { stemKey } from "./names.ts";
import { count, topKey } from "./stats/top.ts";

/** Spotify calls a release with more tracks than this an EP or album. */
const SINGLE_TRACKS = 3;

/**
 * Takes singles out of the albums. Spotify gives every single as an album of
 * its own, so a song released before its album is split between the two. Here
 * its streams all count towards the album or EP it's on, or towards no album
 * if it isn't on one that's been played. Changes `streams`, and returns the
 * albums that are left, with new IDs.
 *
 * Spotify doesn't say what's a single, so it's worked out from the songs that
 * have been played from it. `notSingles` are albums known not to be.
 */
export function foldSingles(
  streams: Stream[],
  songs: Song[],
  albums: Album[],
  notSingles: Set<number>,
): Album[] {
  const singles = findSingles(streams, songs, albums, notSingles);

  // How much each song is played from each edition of the albums it's on
  const played = new Map<number, Map<number, number>>();
  const albumOfEdition = new Map<number, number>();
  for (const { song, album, edition } of streams) {
    if (album === null || edition === null || singles.has(album)) continue;
    let editions = played.get(song);
    if (!editions) played.set(song, (editions = new Map()));
    count(editions, edition);
    albumOfEdition.set(edition, album);
  }
  const homes = new Map(
    [...played].map(([song, editions]) => [song, topKey(editions)!]),
  );

  const kept = albums.filter((a) => !singles.has(a.id));
  const ids = new Map(kept.map((a, id) => [a.id, id]));
  for (const s of streams) {
    if (s.album === null) continue;
    if (singles.has(s.album)) {
      s.edition = homes.get(s.song) ?? null;
      s.album = s.edition === null ? null : albumOfEdition.get(s.edition)!;
    }
    if (s.album !== null) s.album = ids.get(s.album)!;
  }
  return kept.map((a, id) => ({ ...a, id }));
}

/**
 * A single is named after one of its songs, and either has nothing else but
 * versions of it, or is short and has its title song on a bigger release too.
 */
function findSingles(
  streams: Stream[],
  songs: Song[],
  albums: Album[],
  notSingles: Set<number>,
): Set<number> {
  const tracks = albums.map(() => new Set<number>());
  for (const { album, song } of streams) {
    if (album !== null) tracks[album].add(song);
  }
  const stems = songs.map((s) => stemKey(s.title));
  const singles = new Set<number>();
  // The most tracks on any album or EP each song is on. Biggest first, so that
  // one single isn't taken as the album of another
  const biggest = new Map<number, number>();
  const bySize = [...albums].sort(
    (a, b) => tracks[b.id].size - tracks[a.id].size,
  );
  for (const { id, title } of bySize) {
    const own = [...tracks[id]];
    const stem = stemKey(title);
    const titleSongs = own.filter((song) => stems[song] === stem);
    const single =
      !notSingles.has(id) &&
      titleSongs.length > 0 &&
      (titleSongs.length === own.length ||
        (own.length <= SINGLE_TRACKS &&
          titleSongs.some((song) => (biggest.get(song) ?? 0) > own.length)));
    if (single) {
      singles.add(id);
      continue;
    }
    for (const song of own) {
      if (!biggest.has(song)) biggest.set(song, own.length);
    }
  }
  return singles;
}
