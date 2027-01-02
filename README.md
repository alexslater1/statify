# Statify

Stats from your Spotify listening history, in a web app that runs in your browser.

**Use it at [alexslater1.github.io/statify](https://alexslater1.github.io/statify/).**

## What it shows

**Your listening**

- Totals: time, plays, artists, songs, albums listened to in full and days listened
- Hours and new artists each month, how long you listened every day, and which days and hours you listen most
- Every artist and song you've played and every album and EP you've listened to in full, most first
- Your top 5 artists, songs and albums for every month or week
- Each artist's hours, month by month
- How often you listen to albums in full, each month and overall, and how much of your listening they are

**Each artist, song and album**: click a name, or search for artists and songs in the bar at the top.

- An artist's page has their time, plays, rank and share of your listening, their hours each month, how they ranked each year, every song of theirs you've played, and their albums and EPs you've listened to in full.
- A song's page has its plays, time and rank, how it ranks among your songs by that artist, its plays each month, and how it ranked each year.
- An album's page has its full listens, when they were, its plays and time, and which tracks you play most. Get to it from your top albums or any of its songs.

On any page, you can choose all time, a year or your own dates.

## Get your data

Request either kind of export on Spotify's [Privacy settings](https://www.spotify.com/account/privacy/) page. Spotify emails you a link when it's ready.

| Export | Covers | Takes | Files |
|---|---|---|---|
| **Extended streaming history** | Everything since you joined Spotify, including music videos | Up to 30 days | `Streaming_History_Audio_*.json`, `Streaming_History_Video_*.json` |
| **Account data** | About the last year | Up to 5 days | `StreamingHistory_music_*.json` |

Drop the `.zip` Spotify sends you, the folder it unzips to, or its streaming history files anywhere on the page. You can also choose the zip or files with the button. Add as many exports as you have.

## Your privacy

Your files are read in your browser, and your listening history is saved to your account. Nobody else who uses Statify can see it. I could, as I run the database it's kept in.

Only the music streaming history files are read, not the rest of the export. From the extended history, only each stream's time, track, artist, album, Spotify ID, length and whether shuffle was on are kept, not details like IP addresses or devices. Remove an export, or one of its files, from the page to delete it everywhere.

Albums are looked up from my own exports, not yours. Everyone with an account can read that list, so it shows which albums I've played, but not how often or when.

## Accounts and syncing

You need an account to use Statify, so your exports are the same on all your devices. The same account works in [Pick](https://github.com/alexslater1/pick), [Relistened](https://github.com/alexslater1/relistened) and [Lineup](https://github.com/alexslater1/lineup), where what you add is public.

- Email addresses aren't shown or checked, and a forgotten password can't be reset by email.
- Each account has 40 MB, as the apps share a small database. Five years of my extended history takes about 16 MB. A new version of an export needs room alongside the old one until it's uploaded, so if it doesn't fit, remove the old one first.
- Each device keeps its own copy in the browser's storage (IndexedDB), and syncs when Statify opens and after each change. If two devices change the same export, the last one to sync wins.
- Two different exports with the same name are both kept, and one gets a new name.
- Logging out hides your exports but leaves that copy in the browser, for when you log in again. To take it off a shared computer, clear the site's data in the browser.
- Exports added before Statify needed an account go to the first account that logs in on that browser.

## How it counts

**Plays.** A play is 30 seconds or more. Artists rank by time listened, songs by plays, and albums by how many times you've listened to them (see below). Podcasts, audiobooks and tracks with an unknown artist are left out, and so are streams the extended history lists twice.

**Albums.** You've listened to an album when you play at least 80% of its tracks in one sitting, not on shuffle. If some of it was on shuffle, it still counts if that was a fifth or less, or if you played 80% of the tracks with shuffle off. Up to two other songs in a row can come in between. Pauses can be up to two hours if you carry on with the same album, or half an hour if you play something else first. Playing it twice in a row counts twice.

Spotify doesn't say what's on an album, so its real track list comes from [MusicBrainz](https://musicbrainz.org/), a public music database. I look those up for the albums I've played (see [Real albums](#real-albums)), so yours might not all be there.

- Any edition counts, so you don't need to hear a deluxe edition's extra tracks. Tracks under 30 seconds aren't needed either, as they can't count as plays.
- Songs are matched by title, allowing for small differences in spelling.

If an album hasn't been looked up, or the match was doubtful, it's worked out from what you've played:

- Its tracks are the ones you've ever played from it. An album you've only played part of can look complete.
- Editions like "(Deluxe Edition)" count as the same album. You don't need to hear the extra tracks if you've also played the standard edition through.
- Some albums get extra tracks without changing name. You don't need to hear demos, live versions and other takes, as long as there are 10 or more other tracks. Where the main album ends is also worked out from the sittings where you played 10 or more of its tracks: if at least two stopped in about the same place, and more stopped there than carried on, that's the end. Three is enough even if more carried on.
- Albums with fewer than 5 tracks you've played aren't counted, or 4 for EPs.

**Albums in account data.** Account data doesn't name albums or say if shuffle was on. Where it's all there is, like since your last extended history, they're worked out from the rest.

- A song counts towards an album it's really on, or one you'd played it from before. If there are a few, it's the one the songs around it are on.
- Shuffle counts as off if the tracks were in the album's order.
- New albums are missing if they haven't been looked up. A newer extended history replaces the guesses. The page says which dates are guesses.

**EPs.** EPs are counted the same way as albums, but have their own list and aren't in any of the album figures.

- If it's been looked up, it goes by what MusicBrainz says it is. A single with at least 4 tracks is listed with the EPs.
- Otherwise, it's anything with 4 to 6 tracks that's under 30 minutes, or with "EP" in its title. That goes by the tracks you've played, so an album you've only played a few tracks from can look like an EP.

**Singles.** Spotify gives each single as an album of its own. A single's plays count towards the album or EP it's on, or towards no album if you haven't played one it's on.

- Spotify doesn't say what's a single, so it's worked out from the songs you've played. It's named after one of them, and either has nothing else but versions of that song, or has up to 3 songs and its title song is also on a bigger release.
- An album you've only played the title track of looks like a single, so it isn't shown.

**Several exports.** Exports often overlap. Where they do, the extended history is used, or else the newer export. Dropping duplicates isn't enough, because Spotify renames some tracks between exports. Below the charts, the page shows each export's dates and files and where they overlap. It warns you if:

- two exports disagree about the same stretch of time
- there's a gap no export covers (it's shown as missing data, not as days you didn't listen)
- a file is missing from the middle of an export

**Times.** Spotify records times in UTC, so they're converted to your computer's timezone, including summer time. Weeks run Monday to Sunday.

**Names.** Spotify sometimes lists the same song under different names, so songs and artists are matched ignoring case, accents, punctuation and quote styles. Tags that only relabel the same recording are dropped: "Let Down - Remastered", "Get Lucky (Radio Edit)" and "Icarus (with Tony Walsh)" count as "Let Down", "Get Lucky" and "Icarus". Live versions, remixes, demos and acoustic versions are different recordings, so they stay separate. Songs by different artists never merge, even with the same title. Each song is shown under its most recent spelling.

## Run it yourself

It needs [Node.js](https://nodejs.org/) 24. The easiest way to get it is with [nvm](https://github.com/nvm-sh/nvm):

1. Install nvm using the script in [its install instructions](https://github.com/nvm-sh/nvm#install--update-script).
2. Open a new terminal, so it loads nvm. A terminal that was already open says `npm` isn't found.
3. Run `nvm install` in this folder. It installs the Node version in `.nvmrc`.

Then:

```
npm install    # once
npm run dev    # then open http://localhost:5173
```

You also need an account to get past the first page, so set up the local database below.

| Command | What it does |
|---|---|
| `npm test` | Runs the tests with Vitest |
| `npm run lint` | Runs ESLint and checks formatting with Prettier |
| `npm run format` | Formats the code with Prettier |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run build` | Checks types and builds the site into `dist/` |
| `npm run albums` | Looks up the real album behind each one you've played |

### Real albums

Spotify's exports don't say what's on an album. `npm run albums` looks up every album in the exports in `data/` on [MusicBrainz](https://musicbrainz.org/), a public music database, and saves its real track list, type and release date in `data/albums.json`. It also finds new albums that account data doesn't name.

The app reads them from the database. When it finishes, the script writes the ones that aren't doubtful to `data/albums.sql`. To put those in the local database:

```
npx supabase db query --file data/albums.sql
```

Add `--remote` for the real one, if it's linked. That replaces the whole list, and each browser downloads the new one when Statify next opens. Nobody can change it by logging in.

- It sends MusicBrainz artist, album and song names from your exports, but not when or how often you played them.
- MusicBrainz allows one request a second, so thousands of albums take hours. They're saved as it goes, those with the most tracks played first. Stop it with Ctrl+C, and it carries on from there next time.
- Albums are found by title, then checked with something that wasn't used to find them: how long the songs are. At least 80% of the songs you've played from it have to be on the real one, and at least half of their lengths, or five, have to be within 5 seconds. Lengths are only known for songs you've played right through more than once, so without any it goes by the songs alone. If the title is different and it's much longer, it's probably a box set, so that's doubtful too.
- It lists the doubtful ones at the end and marks them in the file. `npm run albums -- --check` only does the checking and writes the SQL. Don't run it during a lookup, as both save to the same file.

### Local database

Exports are kept in a Postgres database on [Supabase](https://supabase.com/). You can run an empty copy. It needs [Docker](https://docs.docker.com/get-started/get-docker/).

```
npx supabase start    # the first time downloads a few images
npm run db:migrate    # makes the tables
npm run db:seed       # adds an account to log in with
npx supabase stop     # when you're done
```

Then copy `.env.example` to `.env` and fill it in. `npx supabase status` shows the address (the API URL) and the publishable key. The account is `owner@example.com`, with the password `password`. It only exists in the local database.

The tables are in `db/migrations/`, apart from the one of accounts, which Pick's migrations make and `supabase/accounts.sql` copies. People can only read or change their own exports, and can only read the real albums. `db/access.test.ts` checks that with `npm test`, which doesn't need Docker.

## Publishing

Every push to `main` that passes the checks is published to GitHub Pages by `.github/workflows/ci.yml`.

`data/` is git-ignored, so you can keep your exports there without committing them.
