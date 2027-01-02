import { trackKey, type RealAlbum } from "./catalogue.ts";

/** A song played from an album. */
export interface PlayedSong {
  title: string;
  /**
   * How long it lasts in milliseconds, or null if it hasn't been played for
   * the same time twice, so it may never have been played to the end.
   */
  length: number | null;
}

export interface Check {
  /** How many of the songs played are on the real album. */
  on: number;
  songs: number;
  /** How many of their lengths are the same on it, of those that are known. */
  same: number;
  lengths: number;
  /** Whether that's enough to trust it. */
  ok: boolean;
}

/** How many of the songs have to be on it. */
const ON_ALBUM = 0.8;
// In a sample of 80 albums, 95% of lengths were this close on the right album
// and 7% on a wrong one
const SAME_LENGTH = 5000;
/** How many lengths have to be the same. */
const LENGTHS = 0.5;
/** This many is enough, as a few songs can be split in other places. */
const ENOUGH_LENGTHS = 5;

/**
 * Whether an album matched by its title is really the one that was played. Song
 * lengths are the best test, as they weren't used to find it. They tell apart
 * live versions and other albums with the same songs on.
 */
export function checkAlbum(played: PlayedSong[], real: RealAlbum): Check {
  const tracks = new Map<string, number[]>();
  for (const { title, length } of real.editions.flatMap((e) => e.tracks)) {
    const key = trackKey(title);
    const lengths = tracks.get(key) ?? [];
    tracks.set(key, length === null ? lengths : [...lengths, length]);
  }

  const on = played.filter(({ title }) => tracks.has(trackKey(title)));
  const gaps = on.flatMap(({ title, length }) => {
    const real = tracks.get(trackKey(title))!;
    if (length === null || real.length === 0) return [];
    return Math.min(...real.map((other) => Math.abs(other - length)));
  });
  const same = gaps.filter((gap) => gap <= SAME_LENGTH).length;
  return {
    on: on.length,
    songs: played.length,
    same,
    lengths: gaps.length,
    ok:
      on.length >= ON_ALBUM * played.length &&
      (same >= LENGTHS * gaps.length || same >= ENOUGH_LENGTHS),
  };
}
