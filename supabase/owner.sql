-- Someone to log in as, only on this computer: owner@example.com, "password"
insert into auth.users
  (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
   raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
   confirmation_token, recovery_token, email_change, email_change_token_new)
select
  gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated',
  'authenticated', 'owner@example.com',
  extensions.crypt('password', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}',
  '{"username": "alex", "name": "Alex Slater"}', now(), now(), '', '', '', ''
where not exists (select from auth.users where email = 'owner@example.com');
