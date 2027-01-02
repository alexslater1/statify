import { useEffect, useState } from "react";
import { findName } from "./account.ts";
import { supabase } from "./supabase.ts";

/** The ID of who's logged in, null if nobody is, or undefined until known. */
export function useUser(): string | null | undefined {
  const [userId, setUserId] = useState<string | null>();

  useEffect(() => {
    let current: string | null = null;
    // Also called once at the start, with any login saved on this device
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null;
      // Starts again, so that nothing still syncing can mix up two people's
      // exports
      if (current && next !== current) window.location.reload();
      else setUserId(next);
      current = next;
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return userId;
}

/** Their name, or null until it's known. The page works without it. */
export function useName(userId: string): string | null {
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    findName(userId).then(setName, console.error);
  }, [userId]);

  return name;
}
