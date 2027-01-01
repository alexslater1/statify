-- migrate:up

create schema if not exists statify;

create table statify.exports (
  id bigint generated always as identity primary key,
  name text not null check (name ~ '\S'),
  -- false until all its files are here, so half an upload is never used
  ready boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index exports_name_key on statify.exports (name) where ready;

create table statify.export_files (
  export_id bigint not null references statify.exports (id) on delete cascade,
  path text not null,
  content text not null, -- gzipped, in base64
  primary key (export_id, path)
);

alter table statify.exports enable row level security;
alter table statify.export_files enable row level security;

grant usage on schema statify to authenticated;
grant select, insert, update, delete on statify.exports, statify.export_files
  to authenticated;

-- Other apps share these accounts, so being logged in isn't enough. Users can
-- change their user_metadata but not their app_metadata, where the mark is.
create policy "Only the owner can use exports" on statify.exports
  for all to authenticated
  using ((select auth.jwt()) -> 'app_metadata' -> 'owner' = 'true'::jsonb);
create policy "Only the owner can use export files" on statify.export_files
  for all to authenticated
  using ((select auth.jwt()) -> 'app_metadata' -> 'owner' = 'true'::jsonb);

-- Puts an uploaded export in place of any other with its name, and clears up
-- uploads that were never finished.
create function statify.finish_upload(upload_id bigint) returns void
language sql
begin atomic
  delete from statify.exports
  where (ready and name = (select name from statify.exports where id = upload_id))
    or (not ready and id <> upload_id and created_at < now() - interval '1 day');
  update statify.exports set ready = true where id = upload_id;
end;

revoke execute on function statify.finish_upload from public;
grant execute on function statify.finish_upload to authenticated;

-- migrate:down

-- Left empty on purpose: undoing this would delete every export
