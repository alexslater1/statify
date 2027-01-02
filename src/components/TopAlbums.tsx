import { scrollSub } from "../charts/layout.ts";
import { BARS_SHOWN, RankedBars } from "../charts/RankedBars.tsx";
import { countOf, formatHours, formatNumber } from "../lib/format.ts";
import type { History } from "../lib/history.ts";
import { albumHref, artistHref } from "../lib/route.ts";
import type { AlbumTotal } from "../lib/stats/albums.ts";
import type { Period } from "../lib/stats/period.ts";
import { Card } from "./Card.tsx";

interface TopAlbumsProps {
  history: History;
  dates: Period | null;
  albums: AlbumTotal[];
  eps: AlbumTotal[];
  /** Whether they're all by one artist, so it doesn't need saying. */
  oneArtist?: boolean;
}

/**
 * Albums and EPs by how many times they've been listened to in full, side by
 * side. Leaves out either if there are none.
 */
export function TopAlbums({ albums, eps, ...rest }: TopAlbumsProps) {
  const cards = (
    <>
      {albums.length > 0 && (
        <TopInFull id="top-albums" what="albums" items={albums} {...rest} />
      )}
      {eps.length > 0 && (
        <TopInFull id="top-eps" what="EPs" items={eps} {...rest} />
      )}
    </>
  );
  return albums.length > 0 && eps.length > 0 ? (
    <div className="card-pair">{cards}</div>
  ) : (
    cards
  );
}

function TopInFull({
  id,
  what,
  items,
  history: { albums, artists },
  dates,
  oneArtist = false,
}: Pick<TopAlbumsProps, "history" | "dates" | "oneArtist"> & {
  id: string;
  what: "albums" | "EPs";
  items: AlbumTotal[];
}) {
  return (
    <Card
      title={`Top ${what}`}
      sub={scrollSub(
        "By how many times you listened to all or most of them in one sitting.",
        items.length > BARS_SHOWN,
      )}
    >
      <RankedBars
        id={id}
        label={`${what === "EPs" ? "EPs" : "Albums"} by times listened to in full`}
        items={items}
        row={({ album, listens, ms }) => {
          const { title, artist } = albums[album];
          const { name } = artists[artist];
          return {
            key: album,
            name: title,
            href: albumHref(albums[album], artists[artist], dates),
            ...(!oneArtist && {
              by: name,
              byHref: artistHref(artists[artist], dates),
            }),
            value: listens,
            valueText: formatNumber(listens),
            tip: {
              value: countOf(listens, "listen"),
              lines: [
                title,
                ...(oneArtist ? [] : [name]),
                `${formatHours(ms)} in those listens`,
              ],
            },
          };
        }}
      />
    </Card>
  );
}
