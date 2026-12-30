import type { History } from "../lib/history.ts";
import { homeHref } from "../lib/route.ts";
import type { Period } from "../lib/stats/period.ts";
import "../styles/top-bar.css";
import { Search } from "./Search.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

/** `history` is what can be searched, or null before there's any. */
export function TopBar({
  history,
  dates,
}: {
  history: History | null;
  dates: Period | null;
}) {
  return (
    <header className="top-bar">
      <a className="brand" href={homeHref(dates)}>
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
        Statify
      </a>
      {history && <Search history={history} dates={dates} />}
      <ThemeToggle />
    </header>
  );
}
