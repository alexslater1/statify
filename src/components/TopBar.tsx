import { logOut } from "../data/account.ts";
import type { History } from "../lib/history.ts";
import { homeHref } from "../lib/route.ts";
import type { Period } from "../lib/stats/period.ts";
import "../styles/top-bar.css";
import { Search } from "./Search.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

/**
 * `history` is what can be searched, or null before there's any. `owner` is
 * whether the owner is logged in, or null until that's known.
 */
export function TopBar({
  history,
  dates,
  owner,
}: {
  history: History | null;
  dates: Period | null;
  owner: boolean | null;
}) {
  return (
    <header className="top-bar">
      <a className="brand" href={homeHref(dates)}>
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
        Statify
      </a>
      {history && <Search history={history} dates={dates} />}
      <div className="bar-end">
        {owner === false && (
          <a className="account" href="#/login">
            Log in
          </a>
        )}
        {owner && (
          <button className="account" type="button" onClick={logOut}>
            Log out
          </button>
        )}
        <ThemeToggle />
      </div>
    </header>
  );
}
