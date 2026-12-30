import { useMemo } from "react";
import { BackLink } from "../components/BackLink.tsx";
import { Card } from "../components/Card.tsx";
import { MonthColumns } from "../components/MonthColumns.tsx";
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
import type { Library } from "../lib/library.ts";
import { artistHref } from "../lib/route.ts";
import type { Period } from "../lib/stats/period.ts";
import { songStats } from "../lib/stats/song.ts";
import "../styles/overview.css";

interface SongPageProps {
  library: Library;
  /** The song, or undefined if it's not in the exports. */
  song: Song | undefined;
}

/** One song: how much the user has played it, and when. */
export function SongPage({
  library: { history, period },
  song,
}: SongPageProps) {
  return (
    <>
      <BackLink />
      {song && period ? (
        <Listening history={history} period={period} song={song} />
      ) : (
        <>
          <h1>Song not found</h1>
          <p className="lede">It isn't in your exports.</p>
        </>
      )}
    </>
  );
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
  const artist = history.artists[song.artist];
  return (
    <>
      <h1>{song.title}</h1>
      <p className="lede">
        by <a href={artistHref(artist)}>{artist.name}</a>
      </p>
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
            ? "Faded columns are months your data only partly covers."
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
    </>
  );
}
