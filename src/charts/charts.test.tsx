import { describe, expect, it } from "vitest";
import { html, text } from "../test/render.tsx";
import { RankedBars, type Ranked } from "./RankedBars.tsx";
import { quantileBins } from "./scale.ts";
import { ScaleLegend } from "./ScaleLegend.tsx";
import { SmallMultiples } from "./SmallMultiples.tsx";

describe("ScaleLegend", () => {
  const bins = quantileBins(Array.from({ length: 70 }, (_, i) => i + 1));

  it("gives the empty shade, then each shade with the cuts between", () => {
    expect(
      text(<ScaleLegend bins={bins} unit="min" none="No listening" />),
    ).toBe(" No listening 11 21 31 41 51 61 min ");
  });

  it("shades from light to dark, using the darkest when there are fewer", () => {
    const shades = (b: typeof bins) =>
      [
        ...html(<ScaleLegend bins={b} unit="h" none="None" />).matchAll(
          /var\(--seq-(\d)\)/g,
        ),
      ].map((m) => Number(m[1]));
    expect(shades(bins)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(shades(quantileBins([5, 5, 5, 5, 5, 5, 5, 50]))).toEqual([6, 7]);
  });

  it("explains no-data squares only when asked", () => {
    const legend = (noData: boolean) =>
      text(<ScaleLegend bins={bins} unit="h" none="None" noData={noData} />);
    expect(legend(true)).toContain("No data");
    expect(legend(false)).not.toContain("No data");
  });
});

describe("RankedBars", () => {
  const rows = [
    {
      key: 1,
      name: "Paper Lanterns",
      by: "The Test Pilots",
      value: 40,
      valueText: "40",
      tip: { value: "40" },
    },
    {
      key: 2,
      name: "Sundial",
      value: 10,
      valueText: "10",
      tip: { value: "10" },
    },
  ];

  const list = (items: Ranked[]) => (
    <RankedBars items={items} row={(r) => r} id="test" label="Test" />
  );

  it("numbers each row and gives its value", () => {
    expect(text(list(rows))).toBe(
      " 1 Paper Lanterns · The Test Pilots 40 2 Sundial 10 ",
    );
  });

  it("links names that have a page, instead of focusing the row", () => {
    const [first, second] = html(
      list([{ ...rows[0], byHref: "#/artist/thetestpilots" }, rows[1]]),
    ).split("</li>");
    expect(first).toMatch(
      /<a [^>]*href="#\/artist\/thetestpilots" tabindex="0">The Test Pilots/,
    );
    expect(first).not.toMatch(/<li[^>]*tabindex/);
    expect(second).not.toContain("href");
    expect(second).toMatch(/<li[^>]*tabindex="-1"/); // arrow keys reach it
  });

  it("sizes bars against the longest", () => {
    const widths = [
      ...html(list(rows)).matchAll(/width:calc\(\(100% - 8ch\) \* ([\d.]+)\)/g),
    ].map((m) => Number(m[1]));
    expect(widths).toEqual([1, 0.25]);
  });

  it("draws only the rows near the top of a long list", () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({
      ...rows[1],
      key: i,
    }));
    const page = html(list(many));
    expect(page.match(/<li/g)).toHaveLength(21);
    // The rest is empty space, so the scrollbar is right
    expect(page).toContain(`padding-bottom:${(5000 - 21) * 29}px`);
    expect(page).toContain('aria-setsize="5000"');
  });
});

describe("SmallMultiples", () => {
  const page = (count: number) =>
    html(
      <SmallMultiples
        items={Array.from({ length: count }, (_, i) => i)}
        panel={(i) => ({
          key: i,
          name: `Artist ${i}`,
          href: `#/artist/${i}`,
          note: "1 h",
          values: [1, 2],
          tip: () => ({ value: "1 h" }),
        })}
        firstLabel="Jan"
        lastLabel="Feb"
        label={(name) => name}
        id="test"
      />,
    );

  it("draws only the panels near the top of a long list", () => {
    // Two rows of three in view, one part in view and two spare
    expect(page(3000).match(/<li/g)).toHaveLength(15);
    expect(page(3000)).toContain('aria-setsize="3000"');
    expect(page(4).match(/<li/g)).toHaveLength(4);
  });

  it("only has the Tab key stop at one panel's name and chart", () => {
    expect(page(3000).match(/tabindex="0"/g)).toHaveLength(2);
  });
});
