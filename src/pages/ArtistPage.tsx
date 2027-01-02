import { useMemo } from "react";
import { scrollSub } from "../charts/layout.ts";
import { BARS_SHOWN, RankedBars } from "../charts/RankedBars.tsx";
import { BackLink } from "../components/BackLink.tsx";
import { Card } from "../components/Card.tsx";
import { MonthColumns } from "../components/MonthColumns.tsx";
import { PageHead } from "../components/PageHead.tsx";
import { StatTiles } from "../components/StatTiles.tsx";
import { TopAlbums } from "../components/TopAlbums.tsx";
import { YearTable } from "../components/YearTable.tsx";
import {
  countOf,
  formatHours,
  formatNumber,
  formatPercent,
  formatRank,
} from "../lib/format.ts";
import type { Artist } from "../lib/history.ts";
import { songHref } from "../lib/route.ts";
import type { Library } from "../lib/library.ts";
import { artistAlbums, artistStats } from "../lib/stats/artist.ts";
import type { Period } from "../lib/stats/period.ts";
import type { View } from "./view.ts";
import "../styles/overview.css";

const HOUR = 3_600_000;

interface ArtistPageProps extends View {
  /** The artist, or undefined if they're not in the exports. */
  artist: Artist | undefined;
}

/** One artist: how much the user has listened to them, and when. */
export function ArtistPage({
  library,
  dates,
  period,
  dateFilter,
  artist,
}: ArtistPageProps) {
  return (
    <>
      <BackLink dates={dates} />
      {artist ? (
        <>
          <PageHead title={artist.name} dateFilter={dateFilter} />
          {period ? (
            <Listening
              // Other dates start each list from the top again
              key={`${period.first} ${period.last}`}
              library={library}
              period={period}
              dates={dates}
              artist={artist}
            />
          ) : (
            <NotPlayed />
          )}
        </>
      ) : (
        <PageHead title="Artist not found">
          There's nothing by them in your exports.
        </PageHead>
      )}
    </>
  );
}

function NotPlayed() {
  return <p className="lede">You didn't play them in these dates.</p>;
}

function Listening({
  library: { history, albumListens, epListens },
  period,
  dates,
  artist,
}: {
  library: Library;
  period: Period;
  dates: Period | null;
  artist: Artist;
}) {
  const stats = useMemo(
    () => artistStats(history, period, artist.id),
    [history, period, artist],
  );
  const albums = useMemo(
    () => artistAlbums(history, albumListens, period, artist.id),
    [history, albumListens, period, artist],
  );
  const eps = useMemo(
    () => artistAlbums(history, epListens, period, artist.id),
    [history, epListens, period, artist],
  );
  if (stats.ms === 0) return <NotPlayed />;
  return (
    <>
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
            ? "Faded columns are months that are only partly covered."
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
      {/* For one year, the totals say it all */}
      <div className={stats.years.length > 1 ? "card-pair" : "card-single"}>
        {stats.years.length > 1 && (
          <Card title="Year by year" sub="Ranked by time listened.">
            <YearTable
              headings={["Rank", "Time", "Share of listening"]}
              rows={stats.years.map(({ year, rank, ms, share }) => ({
                year,
                cells: [
                  formatRank(rank),
                  formatHours(ms),
                  formatPercent(share),
                ],
              }))}
              period={period}
            />
          </Card>
        )}
        {stats.topSongs.length > 0 && (
          <Card
            title="Top songs"
            sub={scrollSub(
              "By plays of 30 seconds or more.",
              stats.topSongs.length > BARS_SHOWN,
            )}
          >
            <RankedBars
              id="songs"
              label={`Songs by ${artist.name}, by plays`}
              items={stats.topSongs}
              row={(s) => ({
                key: s.song,
                name: history.songs[s.song].title,
                href: songHref(history.songs[s.song], artist, dates),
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
              })}
            />
          </Card>
        )}
      </div>
      <TopAlbums
        history={history}
        dates={dates}
        albums={albums}
        eps={eps}
        oneArtist
      />
    </>
  );
}
