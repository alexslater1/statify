import type { User } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { isOwner } from "./account.ts";

// Making the real client needs an address and key
vi.mock("./supabase.ts", () => ({ supabase: {} }));

const USER: User = {
  id: "1",
  app_metadata: {},
  user_metadata: {},
  aud: "authenticated",
  created_at: "2026-12-31T00:00:00Z",
};

describe("isOwner", () => {
  it("accepts the mark that users can't give themselves", () => {
    expect(isOwner({ ...USER, app_metadata: { owner: true } })).toBe(true);
  });

  it("ignores a mark in the details users can change", () => {
    expect(isOwner({ ...USER, user_metadata: { owner: true } })).toBe(false);
  });
});
