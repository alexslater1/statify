-- The accounts all the apps share, only for this computer. The real ones are
-- made by Pick: https://github.com/alexslater1/pick/tree/main/db/migrations
create schema if not exists accounts;

create table accounts.profiles (
  user_id uuid primary key,
  username text not null unique check (username ~ '^[a-z0-9_-]{3,20}$'),
  name text not null check (name ~ '\S' and length(name) <= 40)
);

alter table accounts.profiles enable row level security;
grant usage on schema accounts to anon, authenticated;
grant select on accounts.profiles to anon, authenticated;
create policy "Anyone can read profiles" on accounts.profiles
  for select to anon, authenticated using (true);

create function accounts.add_profile() returns trigger
  language plpgsql security definer set search_path = ''
  as $$
    begin
      insert into accounts.profiles (user_id, username, name) values (
        new.id,
        new.raw_user_meta_data ->> 'username',
        new.raw_user_meta_data ->> 'name'
      );
      return new;
    end
  $$;

create trigger add_profile after insert on auth.users
  for each row execute function accounts.add_profile();
