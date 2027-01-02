import { pack, unpack } from "../lib/pack.ts";
import type { SavedExport } from "../lib/saved.ts";
import type { Account } from "../lib/sync.ts";
import { supabase } from "./supabase.ts";

const DAY = 86_400_000;

/** The exports kept in someone's account. Each call throws if it fails. */
export const account: Account = {
  async list() {
    const { data } = await supabase
      .from("exports")
      .select("id, name")
      .eq("ready", true)
      .overrideTypes<{ id: number; name: string }[], { merge: false }>()
      .throwOnError();
    return data;
  },

  async download({ id, name }) {
    const { data } = await supabase
      .from("export_files")
      .select("path, content")
      .eq("export_id", id)
      .order("path")
      .overrideTypes<{ path: string; content: string }[], { merge: false }>()
      .throwOnError();
    const files = await Promise.all(
      data.map(async ({ path, content }) => ({
        path,
        text: await unpack(content),
      })),
    );
    return { name, files };
  },

  async upload({ name, files }: SavedExport) {
    // Uploads that were cut off take up space until they're removed. A newer
    // one might still be coming from another device.
    await supabase
      .from("exports")
      .delete()
      .eq("ready", false)
      .lt("created_at", new Date(Date.now() - DAY).toISOString())
      .throwOnError();
    const { data } = await supabase
      .from("exports")
      .insert({ name })
      .select("id")
      .single()
      .overrideTypes<{ id: number }, { merge: false }>()
      .throwOnError();
    try {
      // One at a time, as together they could be too big for one request
      for (const { path, text } of files) {
        await supabase
          .from("export_files")
          .insert({ export_id: data.id, path, content: await pack(text) })
          .throwOnError();
      }
    } catch (error) {
      // Gives back the space it used. If this fails too, it goes in a day.
      await supabase.from("exports").delete().eq("id", data.id);
      throw error;
    }
    await supabase.rpc("finish_upload", { upload_id: data.id }).throwOnError();
    return data.id;
  },

  async remove(id) {
    await supabase.from("exports").delete().eq("id", id).throwOnError();
  },
};
