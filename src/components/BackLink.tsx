import { homeHref } from "../lib/route.ts";
import type { Period } from "../lib/stats/period.ts";
import "../styles/back-link.css";

/** The way back to the overview from an artist's or song's page. */
export function BackLink({ dates }: { dates: Period | null }) {
  return (
    <a className="back-link" href={homeHref(dates)}>
      ← Your listening
    </a>
  );
}
