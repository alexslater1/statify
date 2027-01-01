import { createClient } from "@supabase/supabase-js";

// The key is meant to be public. The rules in db/migrations decide who can
// read or change anything. With no address set, this is the local database, so
// the site still runs without one until someone logs in.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || "http://127.0.0.1:54321",
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "local",
  { db: { schema: "statify" } },
);
