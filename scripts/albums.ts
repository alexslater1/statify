// Finds the real album behind each one in the exports in data/, with its full
// track list, and saves them in data/albums.json. Stop it at any time: it
// carries on from there when it's next run. Each is checked against the songs
// played, and the ones that fit go in data/albums.sql, to put in the database.
// `npm run albums -- --check` only does that part.
import {
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import {
  isPlay,
  type History,
  type Song,
  type Stream,
} from "../src/lib/history.ts";
import { buildLibrary } from "../src/lib/library.ts";
import { matchKey } from "../src/lib/names.ts";
import { pack } from "../src/lib/pack.ts";
import { loadExports } from "../src/lib/spotify/exports.ts";
import {
  realAlbumKey,
  trackKey,
  writeRealAlbums,
} from "../src/lib/realAlbums.ts";
import { songLength } from "../src/lib/stats/eps.ts";
import { count } from "../src/lib/stats/top.ts";
import {
  BATCH,
  findAlbums,
  findNewAlbums,
  NEW_ALBUM_SONGS,
  type FoundAlbum,
} from "./catalogue.ts";
import { checkAlbum, type PlayedSong } from "./check.ts";
import { askMusicBrainz } from "./musicbrainz.ts";
import { toRealAlbum } from "./tracklists.ts";

const DATA = new URL("../data/", import.meta.url);
const SAVED = new URL("albums.json", DATA);
const SQL = new URL("albums.sql", DATA);

interface Saved {
  /** By artist and title, as matchKeys. Null if MusicBrainz doesn't have it. */
  albums: Record<string, FoundAlbum | null>;
  /** Albums the exports don't name, by artist, as a matchKey. */
  newAlbums: Record<string, FoundAlbum[]>;
  /** The keys of `albums` that don't fit what's been played well enough. */
  doubtful: string[];
  /** The IDs of those in `newAlbums` that don't. */
  doubtfulNew: string[];
}

const saved: Saved = existsSync(SAVED)
  ? (JSON.parse(readFileSync(SAVED, "utf8")) as Saved)
  : { albums: {}, newAlbums: {}, doubtful: [], doubtfulNew: [] };

const { history } = buildLibrary(loadExports(readExports()));
const played = playedAlbums(history);
const unnamed = songsWithoutAlbums(history);
if (!process.argv.includes("--check")) {
  await addNewAlbums();
  await addAlbums();
}
checkAll();
await writeSql();

async function addNewAlbums() {
  console.log(`${unnamed.length} artists with songs that have no album`);
  for (const { artist, songs } of unnamed) {
    const key = matchKey(artist);
    const known = (saved.newAlbums[key] ?? []).flatMap(({ editions }) =>
      editions.flatMap(({ tracks }) => tracks.map((t) => trackKey(t.title))),
    );
    const left = songs
      .map(({ title }) => title)
      .filter((title) => !known.includes(trackKey(title)));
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

async function addAlbums() {
  const left = played.filter((album) => !(keyOf(album) in saved.albums));
  console.log(`${left.length} of ${played.length} albums to look up`);
  const start = Date.now();
  for (let i = 0; i < left.length; i += BATCH) {
    const batch = left.slice(i, i + BATCH);
    const found = await findAlbums(
      batch.map((album) => ({
        ...album,
        songs: album.songs.map(({ title }) => title),
      })),
      askMusicBrainz,
    );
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

/** Notes which albums don't fit what's been played, and says why. */
function checkAll() {
  const counts = { fits: 0, songsOnly: 0, doubtful: 0, missing: 0 };
  const isDoubtful = (
    title: string,
    artist: string,
    songs: PlayedSong[],
    real: FoundAlbum,
  ) => {
    const { on, same, lengths, ok } = checkAlbum(title, songs, real);
    counts[!ok ? "doubtful" : lengths > 0 ? "fits" : "songsOnly"]++;
    if (!ok) {
      console.log(
        `  ${title} by ${artist}: ${on} of ${songs.length} songs are on ${real.title} (${real.types.join(", ")}), and ${same} of ${lengths} lengths match`,
      );
    }
    return !ok;
  };

  console.log("Doubtful:");
  saved.doubtful = played
    .filter((album) => {
      const real = saved.albums[keyOf(album)];
      if (real === null) counts.missing++;
      return real && isDoubtful(album.title, album.artist, album.songs, real);
    })
    .map(keyOf);
  saved.doubtfulNew = unnamed.flatMap(({ artist, songs }) =>
    (saved.newAlbums[matchKey(artist)] ?? [])
      .filter((real) => {
        const on = songs.filter(({ title }) => hasTrack(real, title));
        return isDoubtful(real.title, artist, on, real);
      })
      .map(({ id }) => id),
  );
  save();
  console.log(
    `${counts.fits} match by songs and lengths, ${counts.songsOnly} by songs alone, ${counts.doubtful} are doubtful and ${counts.missing} weren't found`,
  );
}

/** Writes the SQL that puts every album that isn't doubtful in the database. */
async function writeSql() {
  const doubtful = new Set([...saved.doubtful, ...saved.doubtfulNew]);
  const known = Object.entries(saved.albums).flatMap(([key, found]) =>
    found && !doubtful.has(key) ? [[key, toRealAlbum(found)] as const] : [],
  );
  const added = Object.entries(saved.newAlbums).flatMap(([artist, albums]) =>
    albums
      .filter(({ id }) => !doubtful.has(id))
      .map((found) => ({ artist, album: toRealAlbum(found) })),
  );
  const content = await pack(writeRealAlbums({ known: new Map(known), added }));
  writeFileSync(
    SQL,
    `insert into statify.real_albums (content) values ('${content}')
on conflict (id) do update set content = excluded.content, updated_at = now();
`,
  );
  console.log(`Wrote ${known.length + added.length} albums to data/albums.sql`);
}

function hasTrack({ editions }: FoundAlbum, title: string): boolean {
  const key = trackKey(title);
  return editions.some(({ tracks }) =>
    tracks.some((track) => trackKey(track.title) === key),
  );
}

function readExports() {
  return readdirSync(DATA, { recursive: true, encoding: "utf8" })
    .filter((path) => /(?:^|\/)Streaming_?History[^/]*\.json$/.test(path))
    .map((path) => ({ path, text: readFileSync(new URL(path, DATA), "utf8") }));
}

interface Played {
  artist: string;
  title: string;
  songs: PlayedSong[];
}

/** Those with the most tracks played first, as they're the most use. */
function playedAlbums({ streams, albums, artists, songs }: History): Played[] {
  const on = albums.map((): Stream[] => []);
  for (const s of streams) if (s.album !== null) on[s.album].push(s);
  return albums
    .map(({ id, title, artist }) => ({
      artist: artists[artist].name,
      title,
      songs: playedSongs(on[id], songs),
    }))
    .filter((album) => album.songs.length > 0)
    .toSorted((a, b) => b.songs.length - a.songs.length);
}

/** Songs only in account data, for artists with enough of them for an album. */
function songsWithoutAlbums({ streams, artists, songs }: History) {
  const by = artists.map((): Stream[] => []);
  for (const s of streams) {
    if (s.guessed && s.album === null) by[s.artist].push(s);
  }
  return artists
    .map(({ id, name }) => ({
      artist: name,
      songs: playedSongs(by[id], songs),
    }))
    .filter((artist) => artist.songs.length >= NEW_ALBUM_SONGS)
    .toSorted((a, b) => b.songs.length - a.songs.length);
}

/** Each song in `streams` that's been played, and how long it seems to be. */
function playedSongs(streams: Stream[], songs: Song[]): PlayedSong[] {
  const times = new Map<number, Map<number, number>>();
  for (const s of streams) {
    if (!isPlay(s)) continue;
    let song = times.get(s.song);
    if (!song) times.set(s.song, (song = new Map()));
    count(song, s.ms);
  }
  return [...times].map(([song, plays]) => {
    // A song lasts as long each time it's played to the end
    const length = songLength(plays);
    return {
      title: songs[song].title,
      length: plays.get(length)! > 1 ? length : null,
    };
  });
}

function keyOf({ artist, title }: Played): string {
  return realAlbumKey(matchKey(artist), matchKey(title));
}

/** Written beside the old file first, so stopping halfway can't spoil it. */
function save() {
  const partial = new URL("albums.json.partial", DATA);
  writeFileSync(partial, JSON.stringify(saved));
  renameSync(partial, SAVED);
}
