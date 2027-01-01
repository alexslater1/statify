import { describe, expect, it } from "vitest";
import { buildHistory } from "../lib/history.ts";
import { wholeHistory } from "../lib/stats/period.ts";
import { albumStreams, stream } from "../test/fixtures.ts";
import { html, text } from "../test/render.tsx";
import type { Each, What } from "./topChoice.ts";
import { TopEach } from "./TopEach.tsx";

const history = buildHistory(
  [
    stream("2025-01-06 10:00", "Sundial", "Jo Example"),
    stream("2025-01-07 10:00"),
    stream("2025-01-12 10:00"),
    // Too short to be a play, and the only listening that week
    stream("2025-01-20 10:00", "Night Shift", "Al Placeholder", 10_000),
    stream("2025-01-31 10:00", "Sundial", "Jo Example"),
  ],
  [],
);
const card = (what: What, each: Each, dates = null as null | typeof period) => (
  <TopEach
    history={history}
    streams={history.streams}
    period={period}
    dates={dates}
    what={what}
    each={each}
    onEach={() => {}}
  />
);
const period = wholeHistory(history);

describe("TopEach", () => {
  it("has each week's top songs by plays, newest first", () => {
    expect(text(card("songs", "week"))).toContain(
      "Top songs each week The 5 you played most, newest week first. Months Weeks " +
        "27 Jan – 2 Feb 2025 1 play · partly covered 1 Sundial 1 play · Jo Example " +
        "20 Jan – 26 Jan 2025 0 plays " +
        "13 Jan – 19 Jan 2025 No listening " +
        "6 Jan – 12 Jan 2025 3 plays 1 Paper Lanterns 2 plays · The Test Pilots 2 Sundial 1 play · Jo Example",
    );
  });

  it("has each month's top albums by time", () => {
    const history = buildHistory(
      [
        ...albumStreams("2025-01-06 10:00", ["A", "B"]),
        ...albumStreams("2025-01-07 10:00", ["C"], { album: "Sundials" }),
        stream("2025-01-08 10:00", "D", "Jo Example"),
      ],
      [],
    );
    const albums = (
      <TopEach
        history={history}
        streams={history.streams}
        period={wholeHistory(history)}
        dates={null}
        what="albums"
        each="month"
        onEach={() => {}}
      />
    );
    expect(text(albums)).toContain(
      "Top albums each month The 5 you listened to most, newest month first. Months Weeks " +
        "Jan 2025 12 min · partly covered 1 Night Shift 6 min · The Test Pilots 2 Sundials 3 min · The Test Pilots",
    );
    expect(html(albums)).toContain('href="#/album/thetestpilots/nightshift"');
  });

  it("links to each one's page, keeping the dates", () => {
    const link = (what: What) =>
      /class="name-link" href="([^"]*)"/.exec(
        html(card(what, "month", period)),
      )![1];
    const dates = "?from=2025-01-06&amp;to=2025-01-31";
    expect(link("artists")).toBe(`#/artist/joexample${dates}`);
    expect(link("songs")).toBe(`#/song/joexample/sundial${dates}`);
  });
});
