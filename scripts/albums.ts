// Finds the real album behind each one in the exports in data/, with its full
// track list, and saves them in data/albums.json. Stop it at any time: it
// carries on from there when it's next run.
import {
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { isPlay, type History } from "../src/lib/history.ts";
import { buildLibrary } from "../src/lib/library.ts";
import { matchKey, stemKey } from "../src/lib/names.ts";
import { loadExports } from "../src/lib/spotify/exports.ts";
import {
  BATCH,
  findAlbums,
  findNewAlbums,
  NEW_ALBUM_SONGS,
  type PlayedAlbum,
  type RealAlbum,
} from "./catalogue.ts";
import { askMusicBrainz } from "./musicbrainz.ts";

const DATA = new URL("../data/", import.meta.url);
const SAVED = new URL("albums.json", DATA);

interface Saved {
  /** By artist and title, as matchKeys. Null if MusicBrainz doesn't have it. */
  albums: Record<string, RealAlbum | null>;
  /** Albums the exports don't name, by artist, as a matchKey. */
  newAlbums: Record<string, RealAlbum[]>;
}

const saved: Saved = existsSync(SAVED)
  ? (JSON.parse(readFileSync(SAVED, "utf8")) as Saved)
  : { albums: {}, newAlbums: {} };

const { history } = buildLibrary(loadExports(readExports()));
await addNewAlbums(history);
await addAlbums(history);

async function addNewAlbums(history: History) {
  const unnamed = songsWithoutAlbums(history);
  console.log(`${unnamed.length} artists with songs that have no album`);
  for (const { artist, songs } of unnamed) {
    const key = matchKey(artist);
    const known = (saved.newAlbums[key] ?? []).flatMap(({ editions }) =>
      editions.flatMap(({ tracks }) => tracks.map(stemKey)),
    );
    const left = songs.filter((song) => !known.includes(stemKey(song)));
    if (left.length < NEW_ALBUM_SONGS) continue;
    const found = await findNewAlbums(artist, left, askMusicBrainz);
    console.log(
      `  ${artist}: ${found.map(({ title }) => title).join(", ") || "none found"}`,
    );
    if (found.length === 0) continue;
    saved.newAlbums[key] = [...(saved.newAlbums[key] ?? []), ...found];
    save();
  }
}

async function addAlbums(history: History) {
  const played = playedAlbums(history);
  const left = played.filter((album) => !(keyOf(album) in saved.albums));
  console.log(`${left.length} of ${played.length} albums to look up`);
  const start = Date.now();
  for (let i = 0; i < left.length; i += BATCH) {
    const batch = left.slice(i, i + BATCH);
    const found = await findAlbums(batch, askMusicBrainz);
    batch.forEach((album, n) => (saved.albums[keyOf(album)] = found[n]));
    save();
    const done = i + batch.length;
    const minutes = Math.round((Date.now() - start) / 60_000);
    console.log(
      `  ${done} of ${left.length} after ${minutes} min, now at albums with ${batch.at(-1)!.songs.length} tracks played. Not found: ${
        batch
          .filter((_, n) => !found[n])
          .map(({ artist, title }) => `${title} by ${artist}`)
          .join(", ") || "none"
      }`,
    );
  }
}

function readExports() {
  return readdirSync(DATA, { recursive: true, encoding: "utf8" })
    .filter((path) => /(?:^|\/)Streaming_?History[^/]*\.json$/.test(path))
    .map((path) => ({ path, text: readFileSync(new URL(path, DATA), "utf8") }));
}

/** Those with the most tracks played first, as they're the most use. */
function playedAlbums({
  streams,
  albums,
  artists,
  songs,
}: History): PlayedAlbum[] {
  const on = albums.map(() => new Set<number>());
  for (const s of streams)
    if (s.album !== null && isPlay(s)) on[s.album].add(s.song);
  return albums
    .map(({ id, title, artist }) => ({
      artist: artists[artist].name,
      title,
      songs: [...on[id]].map((song) => songs[song].title),
    }))
    .filter((album) => album.songs.length > 0)
    .toSorted((a, b) => b.songs.length - a.songs.length);
}

/** Songs only in account data, for artists with enough of them for an album. */
function songsWithoutAlbums({ streams, artists, songs }: History) {
  const unnamed = artists.map(() => new Set<number>());
  for (const s of streams) {
    if (s.guessed && s.album === null && isPlay(s))
      unnamed[s.artist].add(s.song);
  }
  return artists
    .map(({ id, name }) => ({
      artist: name,
      songs: [...unnamed[id]].map((song) => songs[song].title),
    }))
    .filter((artist) => artist.songs.length >= NEW_ALBUM_SONGS)
    .toSorted((a, b) => b.songs.length - a.songs.length);
}

function keyOf({ artist, title }: PlayedAlbum): string {
  return `${matchKey(artist)}/${matchKey(title)}`;
}

/** Written beside the old file first, so stopping halfway can't spoil it. */
function save() {
  const partial = new URL("albums.json.partial", DATA);
  writeFileSync(partial, JSON.stringify(saved));
  renameSync(partial, SAVED);
}
