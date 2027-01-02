import { saveAlbums, savedAlbums, type PackedAlbums } from "./albumStorage.ts";
import { unpack } from "./pack.ts";
import { readRealAlbums, type RealAlbums } from "./realAlbums.ts";

/**
 * Gives `show` the real albums kept in this browser, or null if there are none,
 * and then any newer ones. `findNewer` gets those that aren't from `updatedAt`,
 * and throws if it can't.
 */
export async function loadAlbums(
  findNewer: (updatedAt: string | null) => Promise<PackedAlbums | null>,
  show: (albums: RealAlbums | null) => void,
): Promise<void> {
  let updatedAt: string | null = null;
  let albums: RealAlbums | null = null;
  try {
    const saved = await savedAlbums();
    if (saved) {
      albums = readRealAlbums(await unpack(saved.content));
      updatedAt = saved.updated_at;
    }
  } catch (error) {
    // They're downloaded again instead
    console.error(error);
  }
  show(albums);

  const newer = await findNewer(updatedAt);
  if (!newer) return;
  show(readRealAlbums(await unpack(newer.content)));
  await saveAlbums(newer);
}
