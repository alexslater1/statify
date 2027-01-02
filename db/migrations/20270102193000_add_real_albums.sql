-- migrate:up

-- What's really on each album, from MusicBrainz. It's the same for everyone and
-- only the app reads it, all at once, so it's a single row.
create table statify.real_albums (
  id boolean primary key default true check (id),
  content text not null, -- gzipped JSON, in base64; see src/lib/realAlbums.ts
  updated_at timestamptz not null default now()
);

alter table statify.real_albums enable row level security;

-- There's no way to change it through the API. `npm run albums` writes the SQL
-- that does.
grant select on statify.real_albums to authenticated;
create policy "Anyone logged in can read real albums" on statify.real_albums
  for select to authenticated using (true);

-- migrate:down

drop table statify.real_albums;
