import { useMemo } from "react";
import { BackLink } from "../components/BackLink.tsx";
import { Card } from "../components/Card.tsx";
import { MonthColumns } from "../components/MonthColumns.tsx";
import { PageHead } from "../components/PageHead.tsx";
import { StatTiles } from "../components/StatTiles.tsx";
import { YearTable } from "../components/YearTable.tsx";
import {
  countOf,
  formatHours,
  formatNumber,
  formatPercent,
  formatRank,
} from "../lib/format.ts";
import type { History, Song } from "../lib/history.ts";
import { albumHref, artistHref } from "../lib/route.ts";
import { albumOf } from "../lib/stats/album.ts";
import type { Period } from "../lib/stats/period.ts";
import { songStats } from "../lib/stats/song.ts";
import type { View } from "./view.ts";
import "../styles/overview.css";

interface SongPageProps extends View {
  /** The song, or undefined if it's not in the exports. */
  song: Song | undefined;
}

/** One song: how much the user has played it, and when. */
export function SongPage({
  library: { history },
  dates,
  period,
  dateFilter,
  song,
}: SongPageProps) {
  return (
    <>
      <BackLink dates={dates} />
      {song ? (
        <>
          <PageHead title={song.title} dateFilter={dateFilter}>
            by{" "}
            <a href={artistHref(history.artists[song.artist], dates)}>
              {history.artists[song.artist].name}
            </a>
            <FromAlbum history={history} song={song} dates={dates} />
          </PageHead>
          {period ? (
            <Listening
              // Other dates start each list from the top again
              key={`${period.first} ${period.last}`}
              history={history}
              period={period}

              song={song}
            />
          ) : (
            <NotPlayed />
          )}
        </>
      ) : (
        <PageHead title="Song not found">It isn't in your exports.</PageHead>
      )}
    </>
  );
}

/** The album it's been played from most, if the exports say. */
function FromAlbum({
  history,
  song,
  dates,
}: {
  history: History;
  song: Song;
  dates: Period | null;
}) {
  const id = useMemo(() => albumOf(history, song.id), [history, song]);
  if (id === null) return null;
  const album = history.albums[id];
  return (
    <>
      , from{" "}
      <a href={albumHref(album, history.artists[album.artist], dates)}>
        {album.title}
      </a>
    </>
  );
}

function NotPlayed() {
  return <p className="lede">You didn't play it in these dates.</p>;
}

function Listening({
  history,
  period,
  song,
}: {
  history: History;
  period: Period;
  song: Song;
}) {
  const stats = useMemo(
    () => songStats(history, period, song.id),
    [history, period, song],
  );
  if (stats.ms === 0) return <NotPlayed />;
  return (
    <>
      <StatTiles
        stats={[
          { label: "Plays", value: formatNumber(stats.plays) },
          { label: "Time listened", value: formatHours(stats.ms) },
          {
            label: "Rank",
            value: formatRank(stats.rank),
            note: "of your songs, by plays",
          },
          {
            label: "Rank for the artist",
            value: formatRank(stats.artistRank),
            note: "of your songs by them",
          },
          {
            label: "Share of the artist",
            value: formatPercent(stats.artistShare),
            note: "of your plays of them",
          },
        ]}
      />
      <Card
        title="Plays per month"
        sub={
          stats.months.some((m) => m.partial)
            ? "Faded columns are months that are only partly covered."
            : undefined
        }
      >
        <MonthColumns
          label={`Plays of ${song.title} each month`}
          months={stats.months}
          period={period}
          missingDays={history.missingDays}
          format={formatNumber}
          whole
          value={(m) => m.plays}
          tip={(m) => ({
            value: countOf(m.plays, "play"),
            lines: [`${formatHours(m.ms)} in all`],
          })}
        />
      </Card>
      {/* For one year, the totals say it all */}
      {stats.years.length > 1 && (
        <Card title="Year by year" sub="Ranked by plays among all your songs.">
          <YearTable
            headings={["Rank", "Plays", "Time"]}
            rows={stats.years.map(({ year, rank, plays, ms }) => ({
              year,
              cells: [formatRank(rank), formatNumber(plays), formatHours(ms)],
            }))}
            period={period}
          />
        </Card>
      )}
    </>
  );
}
