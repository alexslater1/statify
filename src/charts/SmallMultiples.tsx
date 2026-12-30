import {
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { MaybeLink } from "../components/MaybeLink.tsx";
import {
  useTooltipControl,
  type TooltipContent,
} from "../components/tooltip.ts";
import "../styles/small-multiples.css";
import { ChartFrame } from "./ChartFrame.tsx";
import { moveAlong, moveInList } from "./layout.ts";
import { PHONE, TABLET, useMedia } from "./useMedia.ts";
import { useRowWindow } from "./useRowWindow.ts";

export interface Multiple {
  key: string | number;
  name: string;
  /** The page the name links to. */
  href?: string;
  /** Beside the name, like the total and the highest value. */
  note: string;
  values: number[];
  tip(point: number): TooltipContent;
}

interface SmallMultiplesProps<T> {
  items: T[];
  /** An item's panel. Only called for panels about to be seen. */
  panel(item: T): Multiple;
  /** Under each panel's first and last points. */
  firstLabel: string;
  lastLabel: string;
  /** What each panel shows, for screen readers, given its name. */
  label(name: string): string;
  /** See useRowWindow. */
  id: string;
}

const HEIGHT = 96;
const HEAD = 25; // the name over each chart
const GAP = 20; // between rows
const MARGIN = { top: 8, right: 6, bottom: 18, left: 6 };

/** Panels that show without scrolling on a wide page. */
export const PANELS_SHOWN = 6;

/**
 * A small line chart for each of several series, each on its own scale so even
 * the smallest shows its shape. They scroll when there are more than a few.
 */
export function SmallMultiples<T>(props: SmallMultiplesProps<T>) {
  const phone = useMedia(PHONE);
  const tablet = useMedia(TABLET);
  const columns = phone ? 1 : tablet ? 2 : 3;
  // Fewer on a phone, so there's still page around them to scroll by
  const shown = phone ? 3 : PANELS_SHOWN / columns;
  return <Panels key={columns} {...props} columns={columns} shown={shown} />;
}

function Panels<T>({
  items,
  panel,
  id,
  columns,
  shown,
  ...labels
}: SmallMultiplesProps<T> & { columns: number; shown: number }) {
  const [active, setActive] = useState(0);
  const count = items.length;
  const { first, start, end, box, space, reveal } = useRowWindow({
    id,
    rows: Math.ceil(count / columns),
    rowHeight: HEAD + HEIGHT + GAP,
    shown,
    spare: 2,
  });
  const from = start * columns;
  const to = Math.min(count, end * columns);
  // Like RankedBars, the Tab key only stops at one panel's name and chart
  const stop = active >= from && active < to ? active : first * columns;

  const onKeyDown = (e: KeyboardEvent) => {
    // In a chart, the left and right arrows move along it instead
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
    const next = moveInList(stop, e.key, count, shown, columns);
    if (next === null) return;
    e.preventDefault();
    const inChart = (e.target as Element).matches('[role="img"]');
    reveal(Math.floor(next / columns), () => setActive(next))
      .querySelector<HTMLElement>(
        `[data-panel="${next}"] ${inChart ? '[role="img"]' : "a"}`,
      )
      ?.focus({ preventScroll: true });
  };

  return (
    <div
      {...box}
      className="multiples-scroll"
      style={{ maxHeight: shown * (HEAD + HEIGHT + GAP) }}
    >
      <ul
        className="multiples"
        style={
          {
            ...space,
            "--columns": columns,
            "--panel-height": `${HEAD + HEIGHT}px`,
            "--row-gap": `${GAP}px`,
          } as CSSProperties
        }
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          const li = e.target.closest<HTMLElement>("[data-panel]");
          if (li) setActive(Number(li.dataset.panel));
        }}
      >
        {items.slice(from, to).map((item, n) => {
          const i = from + n;
          const m = panel(item);
          const tabIndex = i === stop ? 0 : -1;
          return (
            <li
              key={m.key}
              data-panel={i}
              aria-setsize={count}
              aria-posinset={i + 1}
            >
              <div className="multiple-head">
                <span className="multiple-name">
                  <MaybeLink href={m.href} tabIndex={tabIndex}>
                    {m.name}
                  </MaybeLink>
                </span>
                <span className="multiple-note">{m.note}</span>
              </div>
              <Panel {...labels} multiple={m} tabIndex={tabIndex} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Panel({
  multiple: { name, values, tip },
  firstLabel,
  lastLabel,
  label,
  tabIndex,
}: {
  multiple: Multiple;
  firstLabel: string;
  lastLabel: string;
  label(name: string): string;
  tabIndex: number;
}) {
  const tooltip = useTooltipControl();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...values);
  const peak = values.indexOf(max);
  return (
    <ChartFrame
      label={label(name)}
      height={HEIGHT}
      tabIndex={tabIndex}
      first={() => peak}
      move={(i, key) => moveAlong(i, key, values.length)}
      content={tip}
      markId={String}
    >
      {(width, active) => {
        const plotWidth = width - MARGIN.left - MARGIN.right;
        const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
        const x = (i: number) =>
          MARGIN.left +
          (values.length > 1
            ? (i / (values.length - 1)) * plotWidth
            : plotWidth / 2);
        const y = (v: number) =>
          MARGIN.top + plotHeight * (1 - v / Math.max(1e-9, max));
        const points = values.map((v, i) => `${x(i)},${y(v)}`).join("L");
        const shown = hover ?? active;
        const nearest = (e: PointerEvent<SVGSVGElement>) => {
          const left = e.currentTarget.getBoundingClientRect().left;
          const i = Math.round(
            ((e.clientX - left - MARGIN.left) / plotWidth) *
              (values.length - 1),
          );
          return Math.max(0, Math.min(values.length - 1, i));
        };
        return (
          <svg
            width={width}
            height={HEIGHT}
            aria-hidden="true"
            onPointerMove={(e) => {
              const i = nearest(e);
              setHover(i);
              tooltip.show(tip(i), { x: e.clientX, y: e.clientY });
            }}
            onPointerLeave={() => {
              setHover(null);
              tooltip.hide();
            }}
          >
            <path
              className="area"
              d={`M${x(0)},${y(0)}L${points}L${x(values.length - 1)},${y(0)}Z`}
            />
            <line
              className="axis-line"
              x1={MARGIN.left}
              x2={width - MARGIN.right}
              y1={y(0)}
              y2={y(0)}
            />
            <path className="line" d={`M${points}`} />
            {values.length === 1 && (
              <circle className="dot" cx={x(0)} cy={y(values[0])} r={4} />
            )}
            <text x={MARGIN.left} y={HEIGHT - 4}>
              {firstLabel}
            </text>
            {values.length > 1 && (
              <text x={width - MARGIN.right} y={HEIGHT - 4} textAnchor="end">
                {lastLabel}
              </text>
            )}
            {shown !== null && (
              <>
                <line
                  className="crosshair"
                  x1={x(shown)}
                  x2={x(shown)}
                  y1={MARGIN.top}
                  y2={y(0)}
                />
                <circle
                  className="dot"
                  cx={x(shown)}
                  cy={y(values[shown])}
                  r={4}
                />
              </>
            )}
            {active !== null && (
              // Where the tooltip points for the keyboard
              <rect
                data-mark={active}
                x={x(active)}
                y={y(values[active])}
                width={0}
                height={0}
              />
            )}
          </svg>
        );
      }}
    </ChartFrame>
  );
}
