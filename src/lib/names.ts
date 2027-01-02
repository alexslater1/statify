// Spotify lists some songs and artists under more than one name ("Sundial" /
// "Sundial - Remastered", "I've" / "I’ve"), so names are matched loosely.

// A letter, number or underscore in any script. \w and \b only know English
// letters.
const WORD = String.raw`[\p{L}\p{N}_]`;
const wholeWords = (words: string) =>
  String.raw`(?<!${WORD})(?:${words})(?!${WORD})`;

// A tag at the end of a title: "Song - 2011 Remaster", "Song (Radio Edit)",
// "Song [Mono]"
const TAG = /\s*(?:\s-\s([^()[\]-]*)|\(([^()]*)\)|\[([^[\]]*)\])\s*$/u;
// Tags that only relabel the same recording, so they're dropped...
const SAME_RECORDING = new RegExp(
  String.raw`^(?:feat\.?|ft\.|featuring|with)\s|` +
    wholeWords(
      "remaster(?:ed)?|radio edit|single version|album version|" +
        "full length version|single edit|edit|mono|stereo|bonus track",
    ),
  "iu",
);
// ...unless they also name a different recording: "Live - 2011 Remaster",
// "Radio Edit Remix"
const OTHER_RECORDING = new RegExp(
  wholeWords("live|re-?mix|mix|demo|acoustic|unplugged|instrumental|session"),
  "iu",
);
// Featured artists can sit anywhere: "Song (feat. X) [Interlude]"
const FEAT = /\s*[([](?:feat\.?|ft\.|featuring)\s[^()[\]]*[)\]]/giu;

/**
 * The title without tags that only relabel the same recording, so "Paper
 * Lanterns (Radio Edit) [feat. X]" is "Paper Lanterns". Live versions, remixes,
 * demos and acoustic versions are different recordings and keep their tags.
 */
export function songTitle(track: string): string {
  const title = withoutTags(
    track.replace(FEAT, ""),
    (tag) => SAME_RECORDING.test(tag) && !OTHER_RECORDING.test(tag),
  );
  return title || track;
}

// Tags for a take or mix that wasn't the one released on the album
const ALTERNATE = new RegExp(
  wholeWords("takes?|outtakes?|demos?|rehearsals?|mix|master|version"),
  "iu",
);

/** Whether a title is tagged as a different recording: "Sundial - Live". */
export function isOtherRecording(title: string): boolean {
  const match = TAG.exec(title);
  const tag = match && (match[1] ?? match[2] ?? match[3]);
  return !!tag && (OTHER_RECORDING.test(tag) || ALTERNATE.test(tag));
}

/** `name` without the tags at its end that `drop` picks, unless that's all. */
function withoutTags(name: string, drop: (tag: string) => boolean): string {
  let title = name;
  for (let match = TAG.exec(title); match; match = TAG.exec(title)) {
    if (!drop(match[1] ?? match[2] ?? match[3])) break;
    title = title.slice(0, match.index);
  }
  return title.trim() || name.trim();
}

// Tags on an album that name an edition of it: "(Deluxe Edition)", "[2011
// Remaster]"...
const EDITION = new RegExp(
  wholeWords(
    "deluxe|expanded|extended|edition|reissue|remaster(?:ed)?|bonus tracks?|" +
      "anniversary",
  ),
  "iu",
);
// ...unless they also name different recordings. "(Taylor's Version)" has no
// word for an edition, so it stays a different album too.
const OTHER_ALBUM = new RegExp(
  wholeWords(
    "live|concert|re-?mix(?:es|ed)?|mix(?:es)?|demos?|acoustic|unplugged|" +
      "instrumentals?|sessions?|commentary|karaoke",
  ),
  "iu",
);

/**
 * The album's title without tags for an edition of it, so "Night Shift (Deluxe
 * Edition)" is "Night Shift".
 */
export function albumTitle(album: string): string {
  return withoutTags(
    album,
    (tag) => EDITION.test(tag) && !OTHER_ALBUM.test(tag),
  );
}

// Words in a title that a single wouldn't have
const LONGER = new RegExp(
  wholeWords("ep|lp|deluxe|expanded|edition|reissue|anniversary|mixtape"),
  "iu",
);

/** Whether a release's title says it's an EP or album: "Sundial - EP". */
export function isNamedAlbum(album: string): boolean {
  return LONGER.test(album);
}

const EP = new RegExp(wholeWords("ep"), "iu");

/** Whether a release's title says it's an EP. */
export function isNamedEp(album: string): boolean {
  return EP.test(album);
}

/**
 * A matchKey without any tags, even for a different recording, so a single and
 * each version of its song match: "Sundial (feat. X)", "Sundial - Live".
 */
export function stemKey(name: string): string {
  return matchKey(withoutTags(name.replace(FEAT, ""), () => true) || name);
}

/**
 * A loose form of a name for matching. It ignores case, accents, punctuation
 * and spaces, so "I've" and "I’ve", "Sun Dial (Nightshift)" and "Sundial -
 * Nightshift" match.
 */
export function matchKey(name: string): string {
  const folded = casefold(name);
  // Decomposing splits accents off letters ("é" becomes "e" and "´"), so
  // keeping only letters and numbers drops accents, punctuation and spaces.
  return folded.normalize("NFKD").replace(/[^\p{L}\p{N}_]/gu, "") || folded;
}

/**
 * Each word of a name as a matchKey: "Don't Look (Down)" is "dont", "look" and
 * "down".
 */
export function matchWords(name: string): string[] {
  return name
    .split(/[\s\p{Pd}/()[\]&+,.]+/u)
    .map(matchKey)
    .filter(Boolean);
}

// Lower case, with German ß as "ss" and both forms of the Greek sigma as one
// letter.
function casefold(text: string): string {
  return text.toLowerCase().replace(/ß/g, "ss").replace(/ς/g, "σ");
}
