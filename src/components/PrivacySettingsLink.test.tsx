import { describe, expect, it } from "vitest";
import { html } from "../test/render.tsx";
import { PrivacySettingsLink } from "./PrivacySettingsLink.tsx";

describe("PrivacySettingsLink", () => {
  it("opens Spotify's page in a new tab", () => {
    const link = html(<PrivacySettingsLink />);
    expect(link).toContain('href="https://www.spotify.com/account/privacy/"');
    expect(link).toContain('target="_blank"');
  });
});
