import { useMemo } from "react";
import { RankedBars } from "../charts/RankedBars.tsx";
import { Card } from "../components/Card.tsx";
import { MonthColumns } from "../components/MonthColumns.tsx";
import { StatTiles } from "../components/StatTiles.tsx";
import {
  countOf,
  formatDay,
  formatHours,
  formatNumber,
  formatPercent,
} from "../lib/format.ts";
import type { Artist, History } from "../lib/history.ts";
import type { Library } from "../lib/library.ts";
import { HOME } from "../lib/route.ts";
import { artistStats, type ArtistYear } from "../lib/stats/artist.ts";
import type { Period } from "../lib/stats/period.ts";
import "../styles/overview.css";
import "../styles/artist.css";

const HOUR = 3_600_000;

interface ArtistPageProps {
  library: Library;
  /** The artist, or undefined if they're not in the exports. */
  artist: Artist | undefined;
}

/** One artist: how much the user has listened to them, and when. */
export function ArtistPage({
  library: { history, period },
  artist,
}: ArtistPageProps) {
  return (
    <>
      <a className="back-link" href={HOME}>
        ← Your listening
      </a>
      {artist && period ? (
        <Listening history={history} period={period} artist={artist} />
      ) : (
        <>
          <h1>Artist not found</h1>
          <p className="lede">There's nothing by them in your exports.</p>
        </>
      )}
    </>
  );
}

function Listening({
  history,
  period,
  artist,
}: {
  history: History;
  period: Period;
  artist: Artist;
}) {
  const stats = useMemo(
    () => artistStats(history, period, artist.id, 10),
    [history, period, artist],
  );
  return (
    <>
      <h1>{artist.name}</h1>
      <StatTiles
        stats={[
          { label: "Time listened", value: formatHours(stats.ms) },
          { label: "Plays", value: formatNumber(stats.plays) },
          {
            label: "Rank",
            value: formatRank(stats.rank),
            note: "of your artists, by time",
          },
          {
            label: "Share",
            value: formatPercent(stats.share),
            note: "of your listening",
          },
          {
            label: "Months at #1",
            value: formatNumber(stats.monthsAtTop),
            note: `of ${formatNumber(stats.monthsListened)}`,
          },
        ]}
      />

      <Card
        title="Hours per month"
        sub={
          stats.months.some((m) => m.partial)
            ? "Faded columns are months your data only partly covers."
            : undefined
        }
      >
        <MonthColumns
          label={`Hours listening to ${artist.name} each month`}
          months={stats.months}
          period={period}
          missingDays={history.missingDays}
          format={(hours) => formatHours(hours * HOUR)}
          value={(m) => m.ms / HOUR}
          tip={(m) => ({
            value: formatHours(m.ms),
            lines: [
              countOf(m.plays, "play"),
              `${formatPercent(m.share)} of your listening that month`,
              ...m.topSongs.map(
                (s, i) =>
                  `${i + 1}. ${history.songs[s.song].title} (${countOf(s.plays, "play")})`,
              ),
            ],
          })}
        />
      </Card>
      <div className="card-pair">
        <Card title="Year by year" sub="Ranked by time listened.">
          <Years years={stats.years} period={period} />
        </Card>
        {stats.topSongs.length > 0 && (
          <Card title="Top songs" sub="By plays of 30 seconds or more.">
            <RankedBars
              rows={stats.topSongs.map((s) => ({
                key: s.song,
                name: history.songs[s.song].title,
                value: s.plays,
                valueText: formatNumber(s.plays),
                tip: {
                  value: countOf(s.plays, "play"),
                  lines: [
                    history.songs[s.song].title,
                    `${formatHours(s.ms)} in all`,
                    `${formatPercent(s.plays / stats.plays)} of your ${artist.name} plays`,
                  ],
                },
              }))}
            />
          </Card>
        )}
      </div>
    </>
  );
}

function Years({ years, period }: { years: ArtistYear[]; period: Period }) {
  return (
    <table className="years">
      <thead>
        <tr>
          <th scope="col">Year</th>
          <th scope="col">Rank</th>
          <th scope="col">Time</th>
          <th scope="col">Share of listening</th>
        </tr>
      </thead>
      <tbody>
        {years.map(({ year, rank, ms, share }) => {
          const covered = coverage(year, period);
          return (
            <tr key={year}>
              <th scope="row">
                {year}
                {covered && <span className="covered">{covered}</span>}
              </th>
              <td>{formatRank(rank)}</td>
              <td>{formatHours(ms)}</td>
              <td>{formatPercent(share)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Which part of a year the data covers, or null for all of it. */
function coverage(year: string, { first, last }: Period): string | null {
  const from = first > `${year}-01-01` ? `from ${dayInYear(first)}` : null;
  const to = last < `${year}-12-31` ? `to ${dayInYear(last)}` : null;
  return from || to ? [from, to].filter(Boolean).join(" ") : null;
}

/** "2025-11-07" as "7 Nov". */
function dayInYear(day: string): string {
  return formatDay(day).slice(0, -5);
}

function formatRank(rank: number | null): string {
  return rank === null ? "–" : `#${formatNumber(rank)}`;
}
