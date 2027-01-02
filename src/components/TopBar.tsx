import { logOut } from "../data/account.ts";
import type { History } from "../lib/history.ts";
import { homeHref } from "../lib/route.ts";
import type { Period } from "../lib/stats/period.ts";
import "../styles/top-bar.css";
import { Search } from "./Search.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

interface TopBarProps {
  /** What can be searched, or null before there's any. */
  history: History | null;
  dates: Period | null;
  /** The name of whoever is logged in, or null until it's known. */
  name?: string | null;
  loggedIn?: boolean;
}

export function TopBar({ history, dates, name, loggedIn }: TopBarProps) {
  return (
    <header className="top-bar">
      <a className="brand" href={homeHref(dates)}>
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
        Statify
      </a>
      {history && <Search history={history} dates={dates} />}
      <div className="bar-end">
        {name && <span className="person">{name}</span>}
        {loggedIn && (
          <button className="account" type="button" onClick={logOut}>
            Log out
          </button>
        )}
        <ThemeToggle />
      </div>
    </header>
  );
}
