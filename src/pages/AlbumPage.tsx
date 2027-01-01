import { useMemo } from "react";
import { scrollSub } from "../charts/layout.ts";
import { BARS_SHOWN, RankedBars } from "../charts/RankedBars.tsx";
import { BackLink } from "../components/BackLink.tsx";
import { Card } from "../components/Card.tsx";
import { MonthColumns } from "../components/MonthColumns.tsx";
import { PageHead } from "../components/PageHead.tsx";
import { StatTiles } from "../components/StatTiles.tsx";
import {
  countOf,
  formatDay,
  formatHours,
  formatNumber,
  formatPercent,
  formatRank,
} from "../lib/format.ts";
import type { Album, History } from "../lib/history.ts";
import { artistHref, songHref } from "../lib/route.ts";
import { albumStats } from "../lib/stats/album.ts";
import type { AlbumListen } from "../lib/stats/albums.ts";
import type { Period } from "../lib/stats/period.ts";
import type { View } from "./view.ts";
import "../styles/overview.css";

interface AlbumPageProps extends View {
  /** The album, or undefined if it's not in the exports. */
  album: Album | undefined;
}

/** One album: how often the user has listened to it in full, and its tracks. */
export function AlbumPage({
  library: { history, albumListens },
  dates,
  period,
  dateFilter,
  album,
}: AlbumPageProps) {
  return (
    <>
      <BackLink dates={dates} />
      {album ? (
        <>
          <PageHead title={album.title} dateFilter={dateFilter}>
            by{" "}
            <a href={artistHref(history.artists[album.artist], dates)}>
              {history.artists[album.artist].name}
            </a>
          </PageHead>
          {period ? (
            <Listening
              // Other dates start each list from the top again
              key={`${period.first} ${period.last}`}
              history={history}
              all={albumListens}
              period={period}
              dates={dates}
              album={album}
            />
          ) : (
            <NotPlayed />
          )}
        </>
      ) : (
        <PageHead title="Album not found">It isn't in your exports.</PageHead>
      )}
    </>
  );
}

function NotPlayed() {
  return <p className="lede">You didn't play it in these dates.</p>;
}

function Listening({
  history,
  all,
  period,
  dates,
  album,
}: {
  history: History;
  all: AlbumListen[];
  period: Period;
  dates: Period | null;
  album: Album;
}) {
  const stats = useMemo(
    () => albumStats(history, all, period, album.id),
    [history, all, period, album],
  );
  if (stats.ms === 0) return <NotPlayed />;
  const { songs } = history;
  const artist = history.artists[album.artist];
  const last = stats.listens[stats.listens.length - 1];
  return (
    <>
      <StatTiles
        stats={[
          {
            label: "Full listens",
            value: formatNumber(stats.listens.length),
            note: last && `last on ${formatDay(last.day)}`,
          },
          {
            label: "Rank",
            value: formatRank(stats.rank),
            note: "of your albums, by full listens",
          },
          { label: "Time listened", value: formatHours(stats.ms) },
          {
            label: "Plays",
            value: formatNumber(stats.plays),
            note: "of songs",
          },
        ]}
      />
      {stats.listens.length > 0 && (
        <Card
          title="Full listens per month"
          sub="At least 80% of the album in one sitting, not on shuffle."
        >
          <MonthColumns
            label={`Times you listened to ${album.title} in full each month`}
            months={stats.months}
            period={period}
            missingDays={history.missingDays}
            format={formatNumber}
            whole
            value={(m) => m.listens.length}
            tip={(m) => ({
              value: countOf(m.listens.length, "full listen"),
              lines: [
                ...m.listens.slice(0, 5).map(describeListen),
                ...(m.listens.length > 5
                  ? [`and ${formatNumber(m.listens.length - 5)} more`]
                  : []),
              ],
            })}
          />
        </Card>
      )}
      <div className={stats.missed.length > 0 ? "card-pair" : "card-single"}>
        {stats.topSongs.length > 0 && (
          <Card
            title="Tracks"
            sub={scrollSub(
              "By plays from this album, in full listens or not.",
              stats.topSongs.length > BARS_SHOWN,
            )}
          >
            <RankedBars
              id="tracks"
              label={`Tracks on ${album.title}, by plays`}
              items={stats.topSongs}
              row={({ song, plays, ms }) => ({
                key: song,
                name: songs[song].title,
                href: songHref(songs[song], artist, dates),
                value: plays,
                valueText: formatNumber(plays),
                tip: {
                  value: countOf(plays, "play"),
                  lines: [songs[song].title, `${formatHours(ms)} in all`],
                },
              })}
            />
          </Card>
        )}
        {stats.missed.length > 0 && (
          <Card
            title="Tracks you leave out"
            sub={scrollSub(
              "By how many of your full listens didn't include them.",
              stats.missed.length > BARS_SHOWN,
            )}
          >
            <RankedBars
              id="missed"
              label={`Tracks left out of full listens to ${album.title}`}
              items={stats.missed}
              row={({ song, missed, of }) => ({
                key: song,
                name: songs[song].title,
                href: songHref(songs[song], artist, dates),
                value: missed / of,
                valueText: `${formatNumber(missed)} of ${formatNumber(of)}`,
                tip: {
                  value: `Left out of ${formatPercent(missed / of)}`,
                  lines: [
                    songs[song].title,
                    `${formatNumber(missed)} of ${countOf(of, "full listen")}`,
                  ],
                },
              })}
            />
          </Card>
        )}
      </div>
    </>
  );
}

/** "7 Nov 2025, 11 of 12 tracks" */
function describeListen({ day, tracks, heard }: AlbumListen): string {
  const played = [...tracks].filter((song) => heard.has(song)).length;
  return `${formatDay(day)}, ${played} of ${tracks.size} tracks`;
}
