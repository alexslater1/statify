import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase.ts";

/**
 * Whether an account can keep exports. This only decides what to show, as the
 * database checks the same mark itself.
 */
export function isOwner(user: User): boolean {
  return user.app_metadata.owner === true;
}

/** Logs in, or returns a message saying why it couldn't. */
export async function logIn(
  email: string,
  password: string,
): Promise<string | null> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error?.code === "invalid_credentials") {
    return "That email and password don't match.";
  }
  if (error) {
    console.error(error);
    return "Couldn't log in. Check your connection and try again.";
  }
  if (!isOwner(data.user)) {
    await logOut();
    return "That account can't sync listening history.";
  }
  return null;
}

/** Logs out on this device only. */
export async function logOut(): Promise<void> {
  // This device forgets the login first, so an error only means that the
  // server couldn't be told
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) console.error(error);
}
