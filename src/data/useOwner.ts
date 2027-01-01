import { useEffect, useState } from "react";
import { isOwner } from "./account.ts";
import { supabase } from "./supabase.ts";

/** Whether the owner is logged in, or null until that's known. */
export function useOwner(): boolean | null {
  const [owner, setOwner] = useState<boolean | null>(null);

  useEffect(() => {
    // Also called once at the start, with any login saved on this device
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      setOwner(session !== null && isOwner(session.user)),
    );
    return () => data.subscription.unsubscribe();
  }, []);

  return owner;
}
