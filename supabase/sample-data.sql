-- SAMPLE / DEMO DATA ONLY. Run in Supabase > SQL Editor AFTER schema.sql.
-- Creates 3 supervisor logins so you can try the app right away.
-- Load the students and laboratories by importing ITO_SA_Evaluation_Format.xlsx on the evaluator page (Import tab).
--
-- Sample logins (password for all three):  Supervisor#2026
--     supervisor1@example.com   Sample Supervisor 1
--     supervisor2@example.com   Sample Supervisor 2
--     supervisor3@example.com   Sample Supervisor 3
--
-- !! These passwords are public (they are in this file). Delete the accounts before real use:
--      Dashboard > Authentication > Users > delete the three @example.com users.
-- Safe to run more than once: existing accounts are skipped.

create extension if not exists pgcrypto;

do $$
declare
  rec record;
  uid uuid;
begin
  for rec in
    select * from (values
      ('supervisor1@example.com', 'Sample Supervisor 1'),
      ('supervisor2@example.com', 'Sample Supervisor 2'),
      ('supervisor3@example.com', 'Sample Supervisor 3')
    ) as t(email, full_name)
  loop
    if exists (select 1 from auth.users where email = rec.email) then
      continue;
    end if;

    uid := gen_random_uuid();

    -- The on_auth_user_created trigger from schema.sql creates the matching profile (role = supervisor).
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', rec.email,
      crypt('Supervisor#2026', gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}',
      jsonb_build_object('full_name', rec.full_name),
      now(), now(), '', '', '', ''
    );

    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), uid, uid::text,
      jsonb_build_object('sub', uid::text, 'email', rec.email, 'email_verified', true),
      'email', now(), now(), now()
    );
  end loop;
end $$;
