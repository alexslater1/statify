import { HOME } from "../lib/route.ts";
import "../styles/back-link.css";

/** The way back to the overview from an artist's or song's page. */
export function BackLink() {
  return (
    <a className="back-link" href={HOME}>
      ← Your listening
    </a>
  );
}
