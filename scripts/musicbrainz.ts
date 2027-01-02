import { setTimeout as sleep } from "node:timers/promises";

const API_URL = "https://musicbrainz.org/ws/2";
// It allows one request a second, and often refuses a few as too busy
const REQUEST_GAP_MS = 1100;
const TIMEOUT_MS = 30_000;
const MAX_TRIES = 40;

let nextRequestAt = 0;

/** Asks MusicBrainz, and keeps trying while it's busy or can't be reached. */
export async function askMusicBrainz<Answer>(
  path: string,
  search: Record<string, string>,
): Promise<Answer> {
  const params = new URLSearchParams({ ...search, fmt: "json", limit: "100" });
  let problem: unknown;
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    await sleep(Math.max(0, nextRequestAt - Date.now()));
    nextRequestAt = Date.now() + REQUEST_GAP_MS;
    try {
      const response = await fetch(`${API_URL}/${path}?${params}`, {
        headers: { "User-Agent": "album-lookup/0.1" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return (await response.json()) as Answer;
      problem = `it answered with ${response.status}`;
      // Asking again won't change any other answer
      if (response.status < 500 && response.status !== 429) break;
    } catch (error) {
      problem = error;
    }
  }
  throw new Error("MusicBrainz didn't answer", { cause: problem });
}
