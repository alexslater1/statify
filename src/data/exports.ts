import { pack, unpack } from "../lib/pack.ts";
import type { SavedExport } from "../lib/saved.ts";
import type { Account } from "../lib/sync.ts";
import { supabase } from "./supabase.ts";

/** The exports kept in the owner's account. Each call throws if it fails. */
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
    const { data } = await supabase
      .from("exports")
      .insert({ name })
      .select("id")
      .single()
      .overrideTypes<{ id: number }, { merge: false }>()
      .throwOnError();
    // One at a time, as together they could be too big for one request
    for (const { path, text } of files) {
      await supabase
        .from("export_files")
        .insert({ export_id: data.id, path, content: await pack(text) })
        .throwOnError();
    }
    await supabase.rpc("finish_upload", { upload_id: data.id }).throwOnError();
    return data.id;
  },

  async remove(id) {
    await supabase.from("exports").delete().eq("id", id).throwOnError();
  },
};
