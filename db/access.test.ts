import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const MIGRATIONS = new URL("./migrations/", import.meta.url);

// The parts of Supabase the migrations and access rules rely on
const SUPABASE = `
  create role anon;
  create role authenticated;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select current_setting('request.jwt.claims', true)::jsonb $$;
`;

const visitor = { role: "anon", claims: {} };
const owner = {
  role: "authenticated",
  claims: { app_metadata: { owner: true } },
};
const otherAccount = {
  role: "authenticated",
  claims: { app_metadata: {}, user_metadata: { owner: true } },
};

const db = new PGlite();

beforeAll(async () => {
  await db.exec(SUPABASE);
  // dbmate makes the schema and this table before it runs the first migration
  await db.exec(`
    create schema statify;
    create table statify.schema_migrations (version varchar primary key);
  `);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    const migration = readFileSync(new URL(file, MIGRATIONS), "utf8");
    await db.exec(migration.split("-- migrate:down")[0]);
  }
  // 1 is in use, 2 would replace it, and 3 was given up on
  await db.exec(`
    insert into statify.exports (name, ready, created_at) values
      ('2026-09', true, now() - interval '9 days'),
      ('2026-09', false, now()),
      ('2025-11', false, now() - interval '2 days');
    insert into statify.export_files values
      (1, '2026-09/StreamingHistory_music_0.json', 'old'),
      (2, '2026-09/StreamingHistory_music_0.json', 'new');
  `);
});

/** Runs queries as the API would for this person, then undoes them. */
function runAs(person: typeof visitor | typeof owner, ...queries: string[]) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(person.claims),
    ]);
    await tx.exec(`set local role ${person.role}`);
    const results = [];
    for (const query of queries) results.push(await tx.query(query));
    await tx.rollback();
    return results.at(-1)!;
  });
}

const READ = [
  "select * from statify.exports",
  "select * from statify.export_files",
];
const ADD = [
  "insert into statify.exports (name) values ('2027-01')",
  "insert into statify.export_files values (1, 'another.json', 'x')",
];
const CHANGE = [
  "update statify.exports set name = 'x' where id = 1",
  "delete from statify.exports where id = 1",
  "delete from statify.export_files where export_id = 1",
];
const FINISH = "select statify.finish_upload(2)";

describe("a visitor", () => {
  it.each([...READ, ...ADD, ...CHANGE, FINISH])(
    "can't run: %s",
    async (query) => {
      await expect(runAs(visitor, query)).rejects.toThrow("permission denied");
    },
  );
});

describe("an account without the owner mark", () => {
  it.each(READ)("sees nothing with: %s", async (query) => {
    expect((await runAs(otherAccount, query)).rows).toEqual([]);
  });

  it.each(ADD)("can't run: %s", async (query) => {
    await expect(runAs(otherAccount, query)).rejects.toThrow(
      "row-level security",
    );
  });

  // Postgres hides the rows instead of refusing the query
  it.each(CHANGE)("changes nothing with: %s", async (query) => {
    expect((await runAs(otherAccount, query)).affectedRows).toBe(0);
  });
});

describe("the owner", () => {
  it.each([...ADD, ...CHANGE])("can run: %s", async (query) => {
    expect((await runAs(owner, query)).affectedRows).toBe(1);
  });

  it("replaces an export only once the new one is finished", async () => {
    const ready = "select id from statify.exports where ready";
    expect((await runAs(owner, ready)).rows).toEqual([{ id: 1 }]);
    expect((await runAs(owner, FINISH, ready)).rows).toEqual([{ id: 2 }]);
  });

  it("clears up the replaced export's files and old unfinished uploads", async () => {
    const files = "select content from statify.export_files";
    expect((await runAs(owner, FINISH, files)).rows).toEqual([
      { content: "new" },
    ]);
    const exports = "select id from statify.exports";
    expect((await runAs(owner, FINISH, exports)).rows).toEqual([{ id: 2 }]);
  });
});
