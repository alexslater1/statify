import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ACCOUNTS = new URL("../supabase/accounts.sql", import.meta.url);
const MIGRATIONS = new URL("./migrations/", import.meta.url);

// The parts of Supabase the migrations and access rules rely on
const SUPABASE = `
  create role anon;
  create role authenticated;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select current_setting('request.jwt.claims', true)::jsonb $$;
  create function auth.uid() returns uuid language sql stable as
    $$ select (auth.jwt() ->> 'sub')::uuid $$;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
`;

const ALEX = "00000000-0000-0000-0000-00000000000a";
const SAM = "00000000-0000-0000-0000-00000000000b";

interface Person {
  role: string;
  claims: { sub?: string };
}
const visitor: Person = { role: "anon", claims: {} };
const alex: Person = { role: "authenticated", claims: { sub: ALEX } };
const sam: Person = { role: "authenticated", claims: { sub: SAM } };

const db = new PGlite();

beforeAll(async () => {
  await db.exec(SUPABASE);
  await db.exec(readFileSync(ACCOUNTS, "utf8"));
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
    insert into statify.exports (user_id, name, ready, created_at) values
      ('${ALEX}', '2026-09', true, now() - interval '9 days'),
      ('${ALEX}', '2026-09', false, now()),
      ('${ALEX}', '2025-11', false, now() - interval '2 days');
    insert into statify.export_files values
      (1, '2026-09/StreamingHistory_music_0.json', 'old'),
      (2, '2026-09/StreamingHistory_music_0.json', 'new');
    insert into statify.real_albums (content) values ('albums');
  `);
});

/** Runs queries as the API would for this person, then undoes them. */
function runAs(person: Person, ...queries: string[]) {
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

describe("someone else's account", () => {
  it.each(READ)("sees nothing with: %s", async (query) => {
    expect((await runAs(sam, query)).rows).toEqual([]);
  });

  it.each([
    `insert into statify.exports (user_id, name) values ('${ALEX}', '2027-01')`,
    ADD[1],
  ])("can't run: %s", async (query) => {
    await expect(runAs(sam, query)).rejects.toThrow("row-level security");
  });

  // Postgres hides the rows instead of refusing the query
  it.each(CHANGE)("changes nothing with: %s", async (query) => {
    expect((await runAs(sam, query)).affectedRows).toBe(0);
  });

  it("can have an export with the same name, leaving the first", async () => {
    const { rows } = await runAs(
      sam,
      "insert into statify.exports (name) values ('2026-09')",
      "select statify.finish_upload(max(id)) from statify.exports",
      "reset role",
      "select user_id from statify.exports where ready order by user_id",
    );
    expect(rows).toEqual([{ user_id: ALEX }, { user_id: SAM }]);
  });
});

describe("someone logged in", () => {
  it.each([...ADD, ...CHANGE])("can run: %s", async (query) => {
    expect((await runAs(alex, query)).affectedRows).toBe(1);
  });

  it("replaces an export only once the new one is finished", async () => {
    const ready = "select id from statify.exports where ready";
    expect((await runAs(alex, ready)).rows).toEqual([{ id: 1 }]);
    expect((await runAs(alex, FINISH, ready)).rows).toEqual([{ id: 2 }]);
  });

  it("clears up the replaced export's files and old unfinished uploads", async () => {
    const files = "select content from statify.export_files";
    expect((await runAs(alex, FINISH, files)).rows).toEqual([
      { content: "new" },
    ]);
    const exports = "select id from statify.exports";
    expect((await runAs(alex, FINISH, exports)).rows).toEqual([{ id: 2 }]);
  });
});

describe("real albums", () => {
  const read = "select content from statify.real_albums";

  it("can be read by anyone logged in, but not by a visitor", async () => {
    for (const person of [alex, sam]) {
      expect((await runAs(person, read)).rows).toEqual([{ content: "albums" }]);
    }
    await expect(runAs(visitor, read)).rejects.toThrow("permission denied");
  });

  it.each([
    "insert into statify.real_albums (content) values ('x')",
    "update statify.real_albums set content = 'x'",
    "delete from statify.real_albums",
  ])("can't be changed by anyone with: %s", async (query) => {
    for (const person of [visitor, alex, sam]) {
      await expect(runAs(person, query)).rejects.toThrow("permission denied");
    }
  });
});

describe("the space each person gets", () => {
  const add = (path: string, megabytes: number) =>
    `insert into statify.export_files
      values (1, '${path}', repeat('x', ${megabytes} * 1024 * 1024))`;

  it("has room for 40 MB, unfinished uploads included", async () => {
    await runAs(alex, add("a", 20), add("b", 19));
    await expect(runAs(alex, add("a", 20), add("b", 20))).rejects.toThrow(
      "This account is full",
    );
  });

  it("can't be got round by making a small file bigger", async () => {
    const grow =
      "update statify.export_files set content = repeat('x', 41 * 1024 * 1024)";
    await expect(runAs(alex, `${grow} where export_id = 1`)).rejects.toThrow(
      "This account is full",
    );
  });

  it("isn't used up by anyone else", async () => {
    const { affectedRows } = await runAs(
      alex,
      add("a", 39),
      `select set_config('request.jwt.claims', '{"sub": "${SAM}"}', true)`,
      "insert into statify.exports (name) values ('2026-09')",
      `insert into statify.export_files
        select id, 'a', repeat('x', 39 * 1024 * 1024) from statify.exports`,
    );
    expect(affectedRows).toBe(1);
  });
});
