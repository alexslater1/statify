import { useEffect, useState } from "react";
import type { PackedAlbums } from "../lib/albumStorage.ts";
import { loadAlbums } from "../lib/loadAlbums.ts";
import type { RealAlbums } from "../lib/realAlbums.ts";
import { supabase } from "./supabase.ts";

/**
 * What's really on each album, null if that isn't known, or undefined until
 * this browser's copy is open. The page works without it.
 */
export function useRealAlbums(): RealAlbums | null | undefined {
  const [albums, setAlbums] = useState<RealAlbums | null>();

  useEffect(() => {
    let wanted = true;
    loadAlbums(findNewer, (next) => wanted && setAlbums(next)).catch(
      console.error,
    );
    return () => {
      wanted = false;
    };
  }, []);

  return albums;
}

async function findNewer(
  updatedAt: string | null,
): Promise<PackedAlbums | null> {
  const query = supabase.from("real_albums").select("content, updated_at");
  const { data } = await (
    updatedAt === null ? query : query.neq("updated_at", updatedAt)
  )
    .maybeSingle()
    .overrideTypes<PackedAlbums, { merge: false }>()
    .throwOnError();
  return data;
}
