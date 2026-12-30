import { describe, expect, it } from "vitest";
import { artistHref, parseRoute } from "./route.ts";

describe("parseRoute", () => {
  it.each(["thetestpilots", "ザテスト", "!!!", "a/b", "100%"])(
    "gets back the artist %s from their link",
    (key) => {
      const href = artistHref({ id: 0, key, name: "" });
      expect(parseRoute(href)).toEqual({ page: "artist", key });
    },
  );

  it.each(["", "#", "#/", "#/nonsense", "#/artist/", "#/artist/%E0%A4%A"])(
    "shows the overview for %j",
    (hash) => {
      expect(parseRoute(hash)).toEqual({ page: "overview" });
    },
  );
});
