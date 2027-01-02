-- migrate:up

-- Accounts are shared with the other apps, and Pick's migrations make the
-- table of them. There are no foreign keys to it, because backups don't
-- include logins and one would stop a backup being restored to a new project.
alter table statify.exports add column user_id uuid;
update statify.exports set user_id =
  (select user_id from accounts.profiles where username = 'alex');
alter table statify.exports
  alter column user_id set default auth.uid(),
  alter column user_id set not null,
  add constraint exports_name_length_check check (length(name) <= 300);

-- Spotify names most exports the same, so two people can have the same name.
-- finish_upload only sees exports of whoever calls it, so it needs no change.
drop index statify.exports_name_key;
create unique index exports_name_key on statify.exports (user_id, name)
  where ready;
create index exports_user_id_idx on statify.exports (user_id);

drop policy "Only the owner can use exports" on statify.exports;
drop policy "Only the owner can use export files" on statify.export_files;
create policy "People can use their own exports" on statify.exports
  for all to authenticated using (user_id = (select auth.uid()));
create policy "People can use their own export files" on statify.export_files
  for all to authenticated using (
    export_id in (
      select id from statify.exports where user_id = (select auth.uid())
    )
  );

-- All the apps share 500 MB, so each person gets 40 MB. Five years of plays is
-- about 16 MB, and replacing an export needs room for both until it's done.
create function statify.check_space() returns trigger
  language plpgsql set search_path = ''
  as $$
    declare
      used bigint;
    begin
      -- One at a time for each person, or two at once could both fit
      perform pg_advisory_xact_lock(
        hashtextextended('statify ' || auth.uid(), 0)
      );
      select coalesce(sum(octet_length(path) + octet_length(content)), 0)
        into used
        from statify.export_files
        join statify.exports on id = export_id
        where user_id = auth.uid()
          and (export_id, path) is distinct from (new.export_id, new.path);
      if used + octet_length(new.path) + octet_length(new.content)
        > 40 * 1024 * 1024
      then
        -- The API answers with this as the status, 413
        raise exception 'This account is full' using errcode = 'PT413';
      end if;
      return new;
    end
  $$;
create trigger check_space before insert or update on statify.export_files
  for each row execute function statify.check_space();

-- migrate:down

-- Left empty on purpose: undoing this would mix everyone's exports together
