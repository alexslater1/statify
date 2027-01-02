import { useMemo, useState } from "react";
import { Calendar } from "../charts/Calendar.tsx";
import { scrollSub } from "../charts/layout.ts";
import { BARS_SHOWN, RankedBars } from "../charts/RankedBars.tsx";
import { quantileBins } from "../charts/scale.ts";
import { ScaleLegend } from "../charts/ScaleLegend.tsx";
import { PANELS_SHOWN, SmallMultiples } from "../charts/SmallMultiples.tsx";
import { WeekHourChart } from "../charts/WeekHourChart.tsx";
import { AlbumListens } from "../components/AlbumListens.tsx";
import { Card } from "../components/Card.tsx";
import type { Exports } from "../components/exports.ts";
import { ExportsCard } from "../components/ExportsCard.tsx";
import { Flag } from "../components/Flag.tsx";
import { MonthColumns } from "../components/MonthColumns.tsx";
import { PageHead } from "../components/PageHead.tsx";
import { StatTiles } from "../components/StatTiles.tsx";
import { savedEach, type Each } from "../components/topChoice.ts";
import { TopEach } from "../components/TopEach.tsx";
import { dataProblems } from "../lib/coverage.ts";
import { addDays, weekday } from "../lib/dates.ts";
import {
  countOf,
  formatDayLong,
  formatDays,
  formatDuration,
  formatHours,
  formatList,
  formatMonth,
  formatNumber,
  formatPercent,
  MONTHS,
  WEEKDAYS,
} from "../lib/format.ts";
import type { Artist, History, Stream } from "../lib/history.ts";
import { albumHref, artistHref, songHref } from "../lib/route.ts";
import type { Export } from "../lib/spotify/exports.ts";
import {
  topAlbums,
  type AlbumListen,
  type AlbumTotal,
} from "../lib/stats/albums.ts";
import { newArtists } from "../lib/stats/discovery.ts";
import {
  inPeriod,
  months,
  streamsIn,
  type Period,
} from "../lib/stats/period.ts";
import { artistMonths, series, weekdayHour } from "../lib/stats/series.ts";
import { topArtists, topSongs } from "../lib/stats/top.ts";
import { totals } from "../lib/stats/totals.ts";
import type { View } from "./view.ts";
import "../styles/overview.css";

type OverviewProps = View &
  Pick<Exports, "reading" | "notice" | "synced"> & {
    exports: Export[];
    onAdd: Exports["add"];
    onRemove: Exports["remove"];
    onRemoveFile: Exports["removeFile"];
  };

const HOUR = 3_600_000;

/** What the app shows once there's data: the listening, then the exports. */
export function Overview({
  exports,
  library,
  dates,
  period,
  dateFilter,
  ...data
}: OverviewProps) {
  const { overlaps, gaps, history, albumListens, epListens } = library;
  const streams = useMemo(
    () => (period ? streamsIn(history, period) : []),
    [history, period],
  );
  // Here so that they stay the same when the dates change
  const [artistsEach, setArtistsEach] = useState(() => savedEach("artists"));
  const [songsEach, setSongsEach] = useState(() => savedEach("songs"));
  const [albumsEach, setAlbumsEach] = useState(() => savedEach("albums"));
  // Oldest first, like the files in each
  const inOrder = [...exports].sort(
    (a, b) => compare(a.from, b.from) || compare(a.to, b.to),
  );
  const problems = dataProblems(inOrder, overlaps, gaps);

  return (
    <>
      <PageHead title="Your listening" dateFilter={dateFilter}>
        {period && streams.length > 0
          ? `${countOf(streams.length, "stream")} from ${formatDays(period.first, period.last)}`
          : library.period
            ? "You didn't listen to anything in these dates"
            : "There's no listening in these exports"}
        {exports.length > 1 && `, merged from ${exports.length} exports`}. Times
        are in your timezone, and a play is 30 seconds or more.
      </PageHead>
      {problems.length > 0 && (
        <Flag
          title={gaps.length > 0 ? "Gaps in your data" : "Check your data"}
          items={problems}
        />
      )}
      {period && streams.length > 0 && (
        <Listening
          // Other dates start each list from the top again
          key={`${period.first} ${period.last}`}
          history={history}
          streams={streams}
          period={period}
          dates={dates}
          artistsEach={artistsEach}
          onArtistsEach={setArtistsEach}
          songsEach={songsEach}
          onSongsEach={setSongsEach}
          albumsEach={albumsEach}
          onAlbumsEach={setAlbumsEach}
          exports={inOrder}
          albumListens={albumListens}
          epListens={epListens}
        />
      )}
      <h2 className="section-title">Your data</h2>
      <ExportsCard exports={inOrder} overlaps={overlaps} {...data} />
    </>
  );
}

/** Everything the charts show, worked out once. `streams` are the period's. */
function listeningStats(
  history: History,
  streams: Stream[],
  albumListens: AlbumListen[],
  epListens: AlbumListen[],
  period: Period,
) {
  const { missingDays } = history;
  const top = topArtists(streams);
  const trends = artistMonths(
    streams,
    period,
    top.map((a) => a.artist),
  );
  return {
    totals: totals(streams, period, missingDays),
    months: series(streams, period, "month", missingDays),
    days: series(streams, period, "day", missingDays),
    newArtists: newArtists(history, period),
    weekHours: weekdayHour(streams),
    topArtists: top,
    topSongs: topSongs(streams),
    topAlbums: topAlbums(albumListens.filter((l) => inPeriod(l.day, period))),
    topEps: topAlbums(epListens.filter((l) => inPeriod(l.day, period))),
    // Each artist's months, most listened to first
    trends: top.map((a, i) => ({ ...a, months: trends[i] })),
  };
}

type Stats = ReturnType<typeof listeningStats>;

function Listening({
  history,
  streams,
  period,
  dates,
  artistsEach,
  onArtistsEach,
  songsEach,
  onSongsEach,
  albumsEach,
  onAlbumsEach,
  exports,
  albumListens,
  epListens,
}: {
  history: History;
  streams: Stream[];
  period: Period;
  dates: Period | null;
  artistsEach: Each;
  onArtistsEach(each: Each): void;
  songsEach: Each;
  onSongsEach(each: Each): void;
  albumsEach: Each;
  onAlbumsEach(each: Each): void;
  exports: Export[];
  albumListens: AlbumListen[];
  epListens: AlbumListen[];
}) {
  const { missingDays, artists, songs } = history;
  const stats = useMemo(
    () => listeningStats(history, streams, albumListens, epListens, period),
    [history, streams, albumListens, epListens, period],
  );
  const artistName = (id: number | null) =>
    id === null ? null : artists[id].name;
  const topAlbumsCard = (
    <TopInFull
      id="top-albums"
      what="albums"
      items={stats.topAlbums}
      history={history}
      dates={dates}
    />
  );
  const topEpsCard = (
    <TopInFull
      id="top-eps"
      what="EPs"
      items={stats.topEps}
      history={history}
      dates={dates}
    />
  );

  return (
    <>
      <Totals stats={stats} />

      <h2 className="section-title">Over time</h2>
      <HoursPerMonth
        stats={stats}
        period={period}
        missingDays={missingDays}
        artistName={artistName}
      />
      <EveryDay
        stats={stats}
        period={period}
        missingDays={missingDays}
        artistName={artistName}
      />
      <NewArtists
        stats={stats}
        period={period}
        missingDays={missingDays}
        artistName={artistName}
      />

      <h2 className="section-title">When you listen</h2>
      <WeekHours
        weekHours={stats.weekHours}
        total={stats.totals.ms}
        period={period}
        missingDays={missingDays}
      />

      <h2 className="section-title">Most played</h2>
      <div className="card-pair">
        <Card
          title="Top artists"
          sub={scrollSub(
            "By time listened.",
            stats.topArtists.length > BARS_SHOWN,
          )}
        >
          <RankedBars
            id="artists"
            label="Artists by time listened"
            items={stats.topArtists}
            row={(a) => ({
              key: a.artist,
              name: artists[a.artist].name,
              href: artistHref(artists[a.artist], dates),
              value: a.ms,
              valueText: formatHours(a.ms),
              tip: {
                value: formatHours(a.ms),
                lines: [
                  artists[a.artist].name,
                  countOf(a.plays, "play"),
                  `${formatPercent(a.ms / stats.totals.ms)} of your listening`,
                ],
              },
            })}
          />
        </Card>
        <Card
          title="Top songs"
          sub={scrollSub(
            "By plays of 30 seconds or more.",
            stats.topSongs.length > BARS_SHOWN,
          )}
        >
          <RankedBars
            id="songs"
            label="Songs by plays"
            items={stats.topSongs}
            row={(s) => ({
              key: s.song,
              name: songs[s.song].title,
              href: songHref(
                songs[s.song],
                artists[songs[s.song].artist],
                dates,
              ),
              by: artists[songs[s.song].artist].name,
              byHref: artistHref(artists[songs[s.song].artist], dates),
              value: s.plays,
              valueText: formatNumber(s.plays),
              tip: {
                value: countOf(s.plays, "play"),
                lines: [
                  songs[s.song].title,
                  artists[songs[s.song].artist].name,
                  `${formatHours(s.ms)} in all`,
                ],
              },
            })}
          />
        </Card>
      </div>
      {/* AlbumListens says why if there are none */}
      {stats.topAlbums.length > 0 && stats.topEps.length > 0 ? (
        <div className="card-pair">
          {topAlbumsCard}
          {topEpsCard}
        </div>
      ) : (
        <>
          {stats.topAlbums.length > 0 && topAlbumsCard}
          {stats.topEps.length > 0 && topEpsCard}
        </>
      )}
      <TopEach
        history={history}
        streams={streams}
        albumListens={albumListens}
        period={period}
        dates={dates}
        what="artists"
        each={artistsEach}
        onEach={onArtistsEach}
      />
      <TopEach
        history={history}
        streams={streams}
        albumListens={albumListens}
        period={period}
        dates={dates}
        what="songs"
        each={songsEach}
        onEach={onSongsEach}
      />
      {stats.topAlbums.length > 0 && (
        <TopEach
          history={history}
          streams={streams}
          albumListens={albumListens}
          period={period}
          dates={dates}
          what="albums"
          each={albumsEach}
          onEach={onAlbumsEach}
        />
      )}
      <Card
        title="Your artists, month by month"
        sub={scrollSub(
          "Hours each month, most-played artists first. Each has its own scale, so compare their shapes rather than their heights.",
          stats.trends.length > PANELS_SHOWN,
        )}
      >
        <TopArtistMonths
          stats={stats}
          period={period}
          dates={dates}
          artists={artists}
        />
      </Card>

      <h2 className="section-title">Albums in full</h2>
      <AlbumListens
        history={history}
        all={albumListens}
        months={stats.months}
        period={period}
        exports={exports}
      />
    </>
  );
}

/** Albums or EPs by how many times they've been listened to in full. */
function TopInFull({
  id,
  what,
  items,
  history: { albums, artists },
  dates,
}: {
  id: string;
  what: "albums" | "EPs";
  items: AlbumTotal[];
  history: History;
  dates: Period | null;
}) {
  return (
    <Card
      title={`Top ${what}`}
      sub={scrollSub(
        "By how many times you listened to all or most of them in one sitting.",
        items.length > BARS_SHOWN,
      )}
    >
      <RankedBars
        id={id}
        label={`${what === "EPs" ? "EPs" : "Albums"} by times listened to in full`}
        items={items}
        row={({ album, listens, ms }) => {
          const { title, artist } = albums[album];
          return {
            key: album,
            name: title,
            href: albumHref(albums[album], artists[artist], dates),
            by: artists[artist].name,
            byHref: artistHref(artists[artist], dates),
            value: listens,
            valueText: formatNumber(listens),
            tip: {
              value: countOf(listens, "listen"),
              lines: [
                title,
                artists[artist].name,
                `${formatHours(ms)} in those listens`,
              ],
            },
          };
        }}
      />
    </Card>
  );
}

function Totals({ stats }: { stats: Stats }) {
  const t = stats.totals;
  return (
    <StatTiles
      stats={[
        { label: "Time listened", value: formatHours(t.ms) },
        { label: "Plays", value: formatNumber(t.plays) },
        { label: "Artists", value: formatNumber(t.artists) },
        { label: "Songs", value: formatNumber(t.songs) },
        {
          label: "Days listened",
          value: formatNumber(t.activeDays),
          note:
            `of ${formatNumber(t.days)}` +
            (t.missingDays > 0
              ? `, plus ${formatNumber(t.missingDays)} with no data`
              : ""),
        },
        {
          label: "Average day",
          value: formatDuration(t.ms / t.activeDays),
          note: "when you listened",
        },
      ]}
    />
  );
}

function HoursPerMonth({
  stats,
  period,
  missingDays,
  artistName,
}: {
  stats: Stats;
  period: Period;
  missingDays: string[];
  artistName(id: number | null): string | null;
}) {
  return (
    <Card
      title="Hours per month"
      sub={
        stats.months.some((m) => m.partial)
          ? "Faded columns are months that are only partly covered."
          : undefined
      }
    >
      <MonthColumns
        label="Hours listened each month"
        months={stats.months}
        period={period}
        missingDays={missingDays}
        format={(hours) => formatHours(hours * HOUR)}
        value={(m) => m.ms / HOUR}
        tip={(m) => {
          const top = artistName(m.topArtist);
          return {
            value: formatHours(m.ms),
            lines: [
              countOf(m.plays, "play"),
              ...(top ? [`Top artist: ${top}`] : []),
            ],
          };
        }}
      />
    </Card>
  );
}

function NewArtists({
  stats,
  period,
  missingDays,
  artistName,
}: {
  stats: Stats;
  period: Period;
  missingDays: string[];
  artistName(id: number | null): string | null;
}) {
  return (
    <Card
      title="New artists per month"
      sub="Artists you played for the first time. That means first in your data, so the first few months run high."
    >
      <MonthColumns
        label="Artists played for the first time each month"
        months={stats.months}
        period={period}
        missingDays={missingDays}
        format={formatNumber}
        whole
        value={(_, i) => stats.newArtists[i].artists.length}
        tip={(_, i) => {
          const { artists } = stats.newArtists[i];
          const finds = artists.slice(0, 3).map((id) => artistName(id)!);
          return {
            value: countOf(artists.length, "new artist"),
            lines:
              finds.length > 0
                ? [`Most played since: ${formatList(finds)}`]
                : [],
          };
        }}
      />
    </Card>
  );
}

function EveryDay({
  stats,
  period,
  missingDays,
  artistName,
}: {
  stats: Stats;
  period: Period;
  missingDays: string[];
  artistName(id: number | null): string | null;
}) {
  const byDay = new Map(stats.days.map((d) => [d.key, d]));
  const minutes = new Map(stats.days.map((d) => [d.key, d.ms / 60_000]));
  const bins = quantileBins([...minutes.values()]);
  const missing = new Set(missingDays);
  return (
    <Card title="Every day" sub="How long you listened each day.">
      <Calendar
        label="Minutes listened each day"
        first={period.first}
        last={period.last}
        values={minutes}
        missing={missing}
        bins={bins}
        tip={(day) => {
          if (missing.has(day)) {
            return {
              value: "No data",
              lines: [formatDayLong(day), "None of your exports cover it"],
            };
          }
          const d = byDay.get(day);
          const top = artistName(d?.topArtist ?? null);
          return {
            value: d && d.ms > 0 ? formatDuration(d.ms) : "No listening",
            lines: [formatDayLong(day), ...(top ? [`Top artist: ${top}`] : [])],
          };
        }}
      />
      <ScaleLegend
        bins={bins}
        unit="min"
        none="No listening"
        noData={missing.size > 0}
      />
    </Card>
  );
}

function WeekHours({
  weekHours,
  total,
  period,
  missingDays,
}: {
  weekHours: number[][];
  total: number;
  period: Period;
  missingDays: string[];
}) {
  // How many of each weekday there's data for, for "on a typical Friday"
  const weekdays = new Array<number>(7).fill(0);
  const missing = new Set(missingDays);
  for (let day = period.first; day <= period.last; day = addDays(day, 1)) {
    if (!missing.has(day)) weekdays[weekday(day)]++;
  }
  const flat = weekHours.flat();
  const peak = flat.indexOf(Math.max(...flat));
  const byDay = weekHours.map((row) => row.reduce((a, b) => a + b, 0));
  const busiest = byDay.indexOf(Math.max(...byDay));
  const hours = weekHours.map((row) => row.map((ms) => ms / HOUR));
  const bins = quantileBins(hours.flat());
  const hour = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;
  return (
    <Card
      title="Day of the week and hour"
      sub={`You listen most on ${WEEKDAYS[Math.floor(peak / 24)]}s around ${hour(peak % 24)}, and most overall on ${WEEKDAYS[busiest]}s.`}
    >
      <WeekHourChart
        label="Hours listened by day of the week and hour"
        values={hours}
        bins={bins}
        tip={(day, h) => {
          const ms = weekHours[day][h];
          return {
            value: `${formatHours(ms)} in all`,
            lines: [
              `${WEEKDAYS[day]}s, ${hour(h)}–${hour(h + 1)}`,
              `About ${formatDuration(ms / Math.max(1, weekdays[day]))} on a typical ${WEEKDAYS[day]}`,
              `${formatPercent(ms / total)} of your listening`,
            ],
          };
        }}
      />
      <ScaleLegend bins={bins} unit="h" none="No listening" />
    </Card>
  );
}

function TopArtistMonths({
  stats,
  period,
  dates,
  artists,
}: {
  stats: Stats;
  period: Period;
  dates: Period | null;
  artists: Artist[];
}) {
  const monthKeys = months(period);
  const short = (month: string) =>
    `${MONTHS[Number(month.slice(5)) - 1]} ’${month.slice(2, 4)}`;
  return (
    <SmallMultiples
      id="trends"
      items={stats.trends}
      panel={({ artist, ms, months }) => ({
        key: artist,
        name: artists[artist].name,
        href: artistHref(artists[artist], dates),
        note: `${formatHours(ms)} · peak ${formatHours(Math.max(...months))}`,
        values: months,
        tip: (i) => ({
          value: formatHours(months[i]),
          lines: [artists[artist].name, formatMonth(monthKeys[i])],
        }),
      })}
      firstLabel={short(monthKeys[0])}
      lastLabel={short(monthKeys[monthKeys.length - 1])}
      label={(name) => `Hours each month listening to ${name}`}
    />
  );
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
