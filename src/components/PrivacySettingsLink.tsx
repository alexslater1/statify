/**
 * Where to request an export from Spotify. It opens in a new tab, so Statify
 * stays open to come back to.
 */
export function PrivacySettingsLink() {
  return (
    <a
      href="https://www.spotify.com/account/privacy/"
      target="_blank"
      rel="noreferrer"
    >
      Privacy settings
    </a>
  );
}
