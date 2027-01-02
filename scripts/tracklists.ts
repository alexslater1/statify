import { PLAY_MS } from "../src/lib/history.ts";
import { trackKey, type RealAlbum } from "../src/lib/realAlbums.ts";
import type { FoundAlbum } from "./catalogue.ts";

/**
 * How long an edition has to be next to the most common one. Shorter ones
 * count, as the most common can have bonus tracks, but not half the album.
 */
const USUAL_LENGTH = 0.5;
/**
 * The same for one with hardly any releases next to the most common one, as it
 * could be an odd one with only some of the album on it.
 */
const RARE_LENGTH = 0.75;
const RARE_RELEASES = 0.1;

/**
 * What the app needs to know about an album: the titles on each edition that's
 * the whole album. Tracks too short to count as a play are left out, as then it
 * could never look finished.
 */
export function toRealAlbum({ title, types, editions }: FoundAlbum): RealAlbum {
  const short = new Set(
    editions
      .flatMap(({ tracks }) => tracks)
      .filter(({ length }) => length !== null && length < PLAY_MS)
      .map((track) => trackKey(track.title)),
  );
  const [usual] = editions;
  return {
    title,
    types,
    tracklists: editions
      .filter(
        ({ releases, tracks }) =>
          tracks.length >=
          usual.tracks.length *
            (releases < RARE_RELEASES * usual.releases
              ? RARE_LENGTH
              : USUAL_LENGTH),
      )
      .map(({ tracks }) =>
        tracks
          .filter(({ title, length }) =>
            // Some releases don't give lengths
            length === null ? !short.has(trackKey(title)) : length >= PLAY_MS,
          )
          .map((track) => track.title),
      )
      .filter((titles) => titles.length > 0),
  };
}
