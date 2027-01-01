import { AddFiles } from "../components/AddFiles.tsx";
import { Card } from "../components/Card.tsx";
import type { Exports } from "../components/exports.ts";
import { PrivacySettingsLink } from "../components/PrivacySettingsLink.tsx";
import "../styles/welcome.css";

type WelcomeProps = Pick<Exports, "reading" | "notice" | "synced"> & {
  onAdd: Exports["add"];
};

/** What the app shows before any data is added. */
export function Welcome({ onAdd, reading, notice, synced }: WelcomeProps) {
  return (
    <>
      <h1>Stats from your Spotify listening history</h1>
      <p className="lede">
        Add your Spotify data export to see what you've been listening to.{" "}
        {synced
          ? "It'll be on every device you log in on."
          : "It never leaves this device."}
      </p>
      <section className="drop-zone" aria-labelledby="drop-zone-title">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v12M7 10l5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
        <h2 id="drop-zone-title">Drop your Spotify data here</h2>
        <p>
          The .zip Spotify sends you, the folder it unzips to, or the streaming
          history files inside. Account data and Extended streaming history both
          work, and you can add as many exports as you have.
        </p>
        <AddFiles onAdd={onAdd} reading={reading} notice={notice} />
      </section>
      <div className="welcome-cards">
        <Card title="Get your data">
          <p>
            On Spotify's <PrivacySettingsLink /> page, request one or both of
            these:
          </p>
          <ul>
            <li>
              <strong>Extended streaming history</strong> has everything you've
              played since you joined Spotify, including music videos. It's the
              fullest picture, but can take up to 30 days to arrive.
            </li>
            <li>
              <strong>Account data</strong> only covers about the last year, but
              takes up to 5 days, so it's a quicker start. Add any older ones
              you've kept to go back further.
            </li>
          </ul>
          <p>
            Spotify emails you a download link. Drop the .zip here, with no need
            to unzip it. If you add both, the extended history is used where
            they overlap, and account data fills in anything newer.
          </p>
        </Card>
        <Card title={synced ? "Your data syncs" : "Your data stays here"}>
          {synced ? (
            <p>
              You're logged in, so your listening history is saved to your
              account, which only you can read. Your files are still read on
              this device.
            </p>
          ) : (
            <p>
              Statify runs entirely in your browser. Nothing is uploaded: your
              files are read on this device and kept in this browser, so they're
              still here next time.
            </p>
          )}
          <p>
            Only the music streaming history is read, not the rest of the
            export, like payment details or searches, and only what you played
            and when is kept, not details like IP addresses. You can remove it
            at any time.
          </p>
        </Card>
      </div>
    </>
  );
}
