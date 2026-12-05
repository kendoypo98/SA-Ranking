-- Student Assistant Evaluation: database schema, Row Level Security and public leaderboards.
-- Run in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Safe to run again, and it upgrades the earlier 1-5 star version (see "upgrade" below).
--
-- Scoring follows the ITO evaluation sheet: every criterion is scored in POINTS up to its maximum,
-- and the six criteria add up to 100.  Two evaluations exist:
--   * Best Student Assistant   (evaluations)      one row per supervisor + student + month
--   * Best in Laboratory       (lab_evaluations)  one row per supervisor + laboratory + month

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- upgrade from the old star version
-- Star ratings (1-5) cannot be converted into points, so the old evaluations table is replaced.
-- Students, accounts and profiles are kept.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'evaluations' and column_name = 'quality') then
    drop table public.evaluations cascade;
  end if;
end $$;
drop function if exists public.leaderboard(date);

-- ---------------------------------------------------------------- tables
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 80),
  role        text not null default 'supervisor' check (role in ('supervisor', 'admin')),
  created_at  timestamptz not null default now()
);

create table if not exists public.students (
  id          uuid primary key default gen_random_uuid(),
  full_name   text not null check (char_length(btrim(full_name)) between 1 and 80),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index if not exists students_name_key on public.students (lower(btrim(full_name)));

create table if not exists public.laboratories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index if not exists laboratories_name_key on public.laboratories (lower(btrim(name)));

-- Best Student Assistant (max points in brackets)
create table if not exists public.evaluations (
  id               uuid primary key default gen_random_uuid(),
  student_id       uuid not null references public.students(id) on delete cascade,
  supervisor_id    uuid not null references auth.users(id) on delete restrict,
  period           date not null check (extract(day from period) = 1),   -- first day of the month
  punctuality      numeric(5,2) not null check (punctuality     between 0 and 20),  -- Punctuality and attendance [20]
  monitoring       numeric(5,2) not null check (monitoring      between 0 and 20),  -- Responsibility in monitoring each class [20]
  reporting        numeric(5,2) not null check (reporting       between 0 and 20),  -- Accuracy/timely Computer Room + Lab Status Reports [20]
  equipment        numeric(5,2) not null check (equipment       between 0 and 15),  -- Handling of equipment and troubleshooting [15]
  professionalism  numeric(5,2) not null check (professionalism between 0 and 15),  -- Professionalism and conduct [15]
  teamwork         numeric(5,2) not null check (teamwork        between 0 and 10),  -- Initiative and teamwork [10]
  comment          text check (comment is null or char_length(comment) <= 300),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (student_id, supervisor_id, period)
);
create index if not exists evaluations_period_idx on public.evaluations (period);

-- Best in Laboratory
create table if not exists public.lab_evaluations (
  id                 uuid primary key default gen_random_uuid(),
  laboratory_id      uuid not null references public.laboratories(id) on delete cascade,
  supervisor_id      uuid not null references auth.users(id) on delete restrict,
  period             date not null check (extract(day from period) = 1),
  cleanliness        numeric(5,2) not null check (cleanliness       between 0 and 20),  -- Cleanliness and orderliness [20]
  equipment_condition numeric(5,2) not null check (equipment_condition between 0 and 20), -- Condition/functionality of computers and equipment [20]
  status_report      numeric(5,2) not null check (status_report     between 0 and 20),  -- Laboratory Status Report [20]
  room_report        numeric(5,2) not null check (room_report       between 0 and 20),  -- Computer Room Report [20]
  issue_reporting    numeric(5,2) not null check (issue_reporting   between 0 and 10),  -- Timely reporting of issues/damages/missing items [10]
  safety             numeric(5,2) not null check (safety            between 0 and 10),  -- Safety and security [10]
  comment            text check (comment is null or char_length(comment) <= 300),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (laboratory_id, supervisor_id, period)
);
create index if not exists lab_evaluations_period_idx on public.lab_evaluations (period);

-- ---------------------------------------------------------------- helpers
create or replace function public.current_role_name()
returns text
language sql stable security definer set search_path = ''
as $$ select role from public.profiles where id = auth.uid() $$;

-- New auth user -> profile (always 'supervisor'; promote the owner to admin with SQL below).
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep updated_at fresh and make the identifying columns immutable.
create or replace function public.evaluations_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.student_id <> old.student_id
     or new.supervisor_id <> old.supervisor_id
     or new.period <> old.period then
    raise exception 'evaluation keys cannot be changed';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists evaluations_guard on public.evaluations;
create trigger evaluations_guard
  before update on public.evaluations
  for each row execute function public.evaluations_guard();

create or replace function public.lab_evaluations_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.laboratory_id <> old.laboratory_id
     or new.supervisor_id <> old.supervisor_id
     or new.period <> old.period then
    raise exception 'evaluation keys cannot be changed';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists lab_evaluations_guard on public.lab_evaluations;
create trigger lab_evaluations_guard
  before update on public.lab_evaluations
  for each row execute function public.lab_evaluations_guard();

-- ---------------------------------------------------------------- abuse limits
-- A compromised supervisor account could otherwise fill the lists with junk through the API.
create or replace function public.cap_rows()
returns trigger
language plpgsql set search_path = ''
as $$
declare n integer;
begin
  execute format('select count(*) from public.%I', tg_table_name) into n;
  if n >= tg_argv[0]::integer then
    raise exception 'this list is full (% rows)', tg_argv[0];
  end if;
  return new;
end;
$$;

drop trigger if exists students_cap on public.students;
create trigger students_cap before insert on public.students
  for each row execute function public.cap_rows(1000);

drop trigger if exists laboratories_cap on public.laboratories;
create trigger laboratories_cap before insert on public.laboratories
  for each row execute function public.cap_rows(300);

-- ---------------------------------------------------------------- RLS
alter table public.profiles        enable row level security;
alter table public.students        enable row level security;
alter table public.laboratories    enable row level security;
alter table public.evaluations     enable row level security;
alter table public.lab_evaluations enable row level security;

revoke all on public.profiles, public.students, public.laboratories,
              public.evaluations, public.lab_evaluations from anon;

-- Helpers are for signed-in users only (the public API would otherwise expose them to anyone).
revoke execute on function public.current_role_name() from public, anon;
grant  execute on function public.current_role_name() to authenticated;

-- profiles: you can read your own; admins read all. Nobody edits roles from the app.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.current_role_name() = 'admin');

-- Everyone may change their own display name, and nothing else on their profile: the column grant below
-- limits UPDATE to full_name, so role can never be edited from the app.
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- students / laboratories: supervisors and admins can read, add (the Excel import), rename and switch on/off.
-- Only ADMINS can delete: deleting also deletes every score recorded for it (on delete cascade), so a
-- single stolen supervisor password must not be able to wipe the data. "Inactive" (Admin tab) hides a name.
drop policy if exists students_select on public.students;
create policy students_select on public.students for select to authenticated
  using (public.current_role_name() in ('supervisor', 'admin'));

drop policy if exists students_insert on public.students;
create policy students_insert on public.students for insert to authenticated
  with check (public.current_role_name() in ('supervisor', 'admin'));

drop policy if exists students_update on public.students;
create policy students_update on public.students for update to authenticated
  using (public.current_role_name() in ('supervisor', 'admin'))
  with check (public.current_role_name() in ('supervisor', 'admin'));

drop policy if exists students_delete on public.students;
create policy students_delete on public.students for delete to authenticated
  using (public.current_role_name() = 'admin');

drop policy if exists laboratories_select on public.laboratories;
create policy laboratories_select on public.laboratories for select to authenticated
  using (public.current_role_name() in ('supervisor', 'admin'));

drop policy if exists laboratories_insert on public.laboratories;
create policy laboratories_insert on public.laboratories for insert to authenticated
  with check (public.current_role_name() in ('supervisor', 'admin'));

drop policy if exists laboratories_update on public.laboratories;
create policy laboratories_update on public.laboratories for update to authenticated
  using (public.current_role_name() in ('supervisor', 'admin'))
  with check (public.current_role_name() in ('supervisor', 'admin'));

drop policy if exists laboratories_delete on public.laboratories;
create policy laboratories_delete on public.laboratories for delete to authenticated
  using (public.current_role_name() = 'admin');

-- evaluations: supervisors read/write/remove ONLY their own rows (no bias from seeing peers' scores);
-- admins can read all (to track progress) but cannot rate.
-- New ratings can only be created for the CURRENT month (UTC); a supervisor can go back and
-- correct any month they already rated.
drop policy if exists evaluations_select on public.evaluations;
create policy evaluations_select on public.evaluations for select to authenticated
  using (supervisor_id = auth.uid() or public.current_role_name() = 'admin');

drop policy if exists evaluations_insert on public.evaluations;
create policy evaluations_insert on public.evaluations for insert to authenticated
  with check (
    supervisor_id = auth.uid()
    and public.current_role_name() = 'supervisor'
    and period = date_trunc('month', (now() at time zone 'utc'))::date
    and exists (select 1 from public.students s where s.id = student_id and s.active)
  );

drop policy if exists evaluations_update on public.evaluations;
create policy evaluations_update on public.evaluations for update to authenticated
  using (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor')
  with check (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor');

drop policy if exists evaluations_delete on public.evaluations;
create policy evaluations_delete on public.evaluations for delete to authenticated
  using (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor');

drop policy if exists lab_evaluations_select on public.lab_evaluations;
create policy lab_evaluations_select on public.lab_evaluations for select to authenticated
  using (supervisor_id = auth.uid() or public.current_role_name() = 'admin');

drop policy if exists lab_evaluations_insert on public.lab_evaluations;
create policy lab_evaluations_insert on public.lab_evaluations for insert to authenticated
  with check (
    supervisor_id = auth.uid()
    and public.current_role_name() = 'supervisor'
    and period = date_trunc('month', (now() at time zone 'utc'))::date
    and exists (select 1 from public.laboratories l where l.id = laboratory_id and l.active)
  );

drop policy if exists lab_evaluations_update on public.lab_evaluations;
create policy lab_evaluations_update on public.lab_evaluations for update to authenticated
  using (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor')
  with check (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor');

drop policy if exists lab_evaluations_delete on public.lab_evaluations;
create policy lab_evaluations_delete on public.lab_evaluations for delete to authenticated
  using (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor');

-- ---------------------------------------------------------------- live updates ("pulse")
-- The public leaderboard must refresh by itself, but the score tables are private (RLS), so they cannot be
-- streamed to visitors. Instead ONE row holds a timestamp that is bumped whenever scores or the lists change.
-- Visitors may read just that timestamp (and subscribe to it with Supabase Realtime); when it changes their
-- page re-asks for the leaderboard. No score or name ever travels over the live channel.
create table if not exists public.leaderboard_pulse (
  id          integer primary key default 1 check (id = 1),
  changed_at  timestamptz not null default now()
);
insert into public.leaderboard_pulse (id) values (1) on conflict (id) do nothing;

alter table public.leaderboard_pulse enable row level security;
revoke all on public.leaderboard_pulse from anon, authenticated;
grant select on public.leaderboard_pulse to anon, authenticated;
drop policy if exists pulse_read on public.leaderboard_pulse;
create policy pulse_read on public.leaderboard_pulse for select to anon, authenticated using (true);

create or replace function public.touch_leaderboard_pulse()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.leaderboard_pulse set changed_at = now() where id = 1;
  return null;
end;
$$;

-- Statement-level, so an Excel import of 40 names pings once, not 40 times.
drop trigger if exists pulse_evaluations on public.evaluations;
create trigger pulse_evaluations after insert or update or delete on public.evaluations
  for each statement execute function public.touch_leaderboard_pulse();
drop trigger if exists pulse_lab_evaluations on public.lab_evaluations;
create trigger pulse_lab_evaluations after insert or update or delete on public.lab_evaluations
  for each statement execute function public.touch_leaderboard_pulse();
drop trigger if exists pulse_students on public.students;
create trigger pulse_students after insert or update or delete on public.students
  for each statement execute function public.touch_leaderboard_pulse();
drop trigger if exists pulse_laboratories on public.laboratories;
create trigger pulse_laboratories after insert or update or delete on public.laboratories
  for each statement execute function public.touch_leaderboard_pulse();

-- Let Supabase Realtime broadcast changes of this one table.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'leaderboard_pulse') then
    alter publication supabase_realtime add table public.leaderboard_pulse;
  end if;
end $$;

-- ---------------------------------------------------------------- public leaderboards
-- Aggregates only: no comments, no supervisor identities. Callable without logging in.
-- Overall (out of 100) = mean of each supervisor's own total, so every supervisor has equal weight.
create or replace function public.leaderboard(p_period date default null)
returns table (
  rank                 bigint,
  student_id           uuid,
  full_name            text,
  overall              numeric,
  avg_punctuality      numeric,
  avg_monitoring       numeric,
  avg_reporting        numeric,
  avg_equipment        numeric,
  avg_professionalism  numeric,
  avg_teamwork         numeric,
  raters               integer,
  rater_total          integer
)
language sql stable security definer set search_path = ''
as $$
  with per_sup as (
    select e.student_id, e.supervisor_id,
           avg(e.punctuality)::numeric     as a,
           avg(e.monitoring)::numeric      as b,
           avg(e.reporting)::numeric       as c,
           avg(e.equipment)::numeric       as d,
           avg(e.professionalism)::numeric as e_,
           avg(e.teamwork)::numeric        as f
    from public.evaluations e
    where (p_period is null or e.period = p_period)
      and e.punctuality + e.monitoring + e.reporting + e.equipment + e.professionalism + e.teamwork > 0  -- 0 total = not scored
    group by e.student_id, e.supervisor_id
  ),
  agg as (
    select ps.student_id,
           avg(ps.a + ps.b + ps.c + ps.d + ps.e_ + ps.f) as overall,
           avg(ps.a) as a, avg(ps.b) as b, avg(ps.c) as c,
           avg(ps.d) as d, avg(ps.e_) as e_, avg(ps.f) as f,
           count(*)::int as raters
    from per_sup ps
    group by ps.student_id
  ),
  total as (
    select count(*)::int as n from public.profiles where role = 'supervisor'
  )
  select rank() over (order by round(a.overall, 2) desc, a.raters desc) as rank,
         s.id, s.full_name,
         round(a.overall, 2),
         round(a.a, 2), round(a.b, 2), round(a.c, 2),
         round(a.d, 2), round(a.e_, 2), round(a.f, 2),
         a.raters,
         (select n from total)
  from agg a
  join public.students s on s.id = a.student_id and s.active
  order by 1, s.full_name;
$$;

drop function if exists public.lab_leaderboard(date);
create or replace function public.lab_leaderboard(p_period date default null)
returns table (
  rank                bigint,
  laboratory_id       uuid,
  name                text,
  overall             numeric,
  avg_cleanliness     numeric,
  avg_equipment_condition numeric,
  avg_status_report   numeric,
  avg_room_report     numeric,
  avg_issue_reporting numeric,
  avg_safety          numeric,
  raters              integer,
  rater_total         integer
)
language sql stable security definer set search_path = ''
as $$
  with per_sup as (
    select e.laboratory_id, e.supervisor_id,
           avg(e.cleanliness)::numeric         as a,
           avg(e.equipment_condition)::numeric as b,
           avg(e.status_report)::numeric       as c,
           avg(e.room_report)::numeric         as d,
           avg(e.issue_reporting)::numeric     as e_,
           avg(e.safety)::numeric              as f
    from public.lab_evaluations e
    where (p_period is null or e.period = p_period)
      and e.cleanliness + e.equipment_condition + e.status_report + e.room_report + e.issue_reporting + e.safety > 0  -- 0 total = not scored
    group by e.laboratory_id, e.supervisor_id
  ),
  agg as (
    select ps.laboratory_id,
           avg(ps.a + ps.b + ps.c + ps.d + ps.e_ + ps.f) as overall,
           avg(ps.a) as a, avg(ps.b) as b, avg(ps.c) as c,
           avg(ps.d) as d, avg(ps.e_) as e_, avg(ps.f) as f,
           count(*)::int as raters
    from per_sup ps
    group by ps.laboratory_id
  ),
  total as (
    select count(*)::int as n from public.profiles where role = 'supervisor'
  )
  select rank() over (order by round(a.overall, 2) desc, a.raters desc) as rank,
         l.id, l.name,
         round(a.overall, 2),
         round(a.a, 2), round(a.b, 2), round(a.c, 2),
         round(a.d, 2), round(a.e_, 2), round(a.f, 2),
         a.raters,
         (select n from total)
  from agg a
  join public.laboratories l on l.id = a.laboratory_id and l.active
  order by 1, l.name;
$$;

-- Scoring progress for the Manage page: how many students / laboratories each supervisor has scored in a
-- month. Counts only. Scores and remarks stay private to each supervisor (RLS above still applies to the
-- tables), so sharing progress cannot bias anyone. Signed-in supervisors and admins only.
create or replace function public.scoring_progress(p_period date)
returns table (supervisor_id uuid, supervisor_name text, students_done integer, labs_done integer)
language sql stable security definer set search_path = ''
as $$
  select p.id,
         p.full_name,
         (select count(*)::int from public.evaluations e     where e.supervisor_id = p.id and e.period = p_period),
         (select count(*)::int from public.lab_evaluations l where l.supervisor_id = p.id and l.period = p_period)
  from public.profiles p
  where p.role = 'supervisor'
    and public.current_role_name() in ('supervisor', 'admin')
  order by p.full_name, p.id;
$$;
revoke all on function public.scoring_progress(date) from public, anon;
grant execute on function public.scoring_progress(date) to authenticated;

revoke all on function public.leaderboard(date)     from public;
revoke all on function public.lab_leaderboard(date) from public;
grant execute on function public.leaderboard(date)     to anon, authenticated;
grant execute on function public.lab_leaderboard(date) to anon, authenticated;

-- ---------------------------------------------------------------- after you invite your users
-- 1) Invite the supervisors + yourself: Dashboard > Authentication > Users > Invite user.
-- 2) Promote yourself (the owner) so you can deactivate students and see progress:
--      update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOU@example.com');
-- 3) Optionally set display names:
--      update public.profiles set full_name = 'Mr. Reyes' where id = (select id from auth.users where email = 'sup1@example.com');
-- 4) Sign in on the evaluator page > Import, and upload ITO_SA_Evaluation_Format.xlsx to load the students and laboratories.
