-- Student Assistant Evaluation: database schema, Row Level Security and public leaderboards.
-- Run in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Safe to run again, and it upgrades the earlier 1-5 star version (see "upgrade" below).
--
-- Scoring follows the ITO evaluation sheet: every criterion is scored in POINTS up to its maximum,
-- and the six criteria add up to 100.  Two evaluations exist:
--   * Best Student Assistant   (evaluations)      one row per supervisor + student + DAY
--   * Best in Laboratory       (lab_evaluations)  one row per supervisor + laboratory + DAY
-- Scoring is DAILY: a supervisor scores each person every day (points per criterion, 100 in total) and
-- the leaderboard shows the running PERCENTAGE (points earned / points possible) over the days.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
-- create_evaluator() calls extensions.crypt(); if pgcrypto was installed somewhere else, move it.
do $$
begin
  if exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
             where e.extname = 'pgcrypto' and n.nspname <> 'extensions') then
    alter extension pgcrypto set schema extensions;
  end if;
end $$;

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

-- Upgrade from MONTHLY to DAILY scoring: the old "period" (first day of a month) becomes "score_date".
-- Existing monthly scores are kept and simply count as one day each (dated the 1st of their month).
do $$
declare t text;
begin
  foreach t in array array['evaluations', 'lab_evaluations'] loop
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = t and column_name = 'period') then
      execute format('alter table public.%I drop constraint if exists %I', t, t || '_period_check');
      execute format('alter table public.%I rename column period to score_date', t);
    end if;
  end loop;
end $$;
-- Return types and parameters changed, so the old versions must go before they are re-created below.
drop function if exists public.leaderboard(date, date);
drop function if exists public.lab_leaderboard(date);
drop function if exists public.lab_leaderboard(date, date);
drop function if exists public.scoring_progress(date);

-- ---------------------------------------------------------------- tables
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '' check (char_length(full_name) <= 80),
  role        text not null default 'supervisor' check (role in ('supervisor', 'admin')),
  created_at  timestamptz not null default now()
);

-- Who may create evaluator (supervisor) accounts from the app: a flag that only the project owner can set
-- with SQL (it is not editable from the app), and a unique index that lets AT MOST ONE account hold it.
alter table public.profiles add column if not exists can_create_evaluators boolean not null default false;
create unique index if not exists only_one_account_creator on public.profiles ((true)) where can_create_evaluators;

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
  score_date       date not null,                                                       -- the day this score is for
  punctuality      numeric(5,2) not null check (punctuality     between 0 and 20),  -- Punctuality and attendance [20]
  monitoring       numeric(5,2) not null check (monitoring      between 0 and 20),  -- Responsibility in monitoring each class [20]
  reporting        numeric(5,2) not null check (reporting       between 0 and 20),  -- Accuracy/timely Computer Room + Lab Status Reports [20]
  equipment        numeric(5,2) not null check (equipment       between 0 and 15),  -- Handling of equipment and troubleshooting [15]
  professionalism  numeric(5,2) not null check (professionalism between 0 and 15),  -- Professionalism and conduct [15]
  teamwork         numeric(5,2) not null check (teamwork        between 0 and 10),  -- Initiative and teamwork [10]
  comment          text check (comment is null or char_length(comment) <= 300),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (student_id, supervisor_id, score_date)
);
create index if not exists evaluations_date_idx on public.evaluations (score_date);

-- Best in Laboratory
create table if not exists public.lab_evaluations (
  id                 uuid primary key default gen_random_uuid(),
  laboratory_id      uuid not null references public.laboratories(id) on delete cascade,
  supervisor_id      uuid not null references auth.users(id) on delete restrict,
  score_date         date not null,                                                       -- the day this score is for
  cleanliness        numeric(5,2) not null check (cleanliness       between 0 and 20),  -- Cleanliness and orderliness [20]
  equipment_condition numeric(5,2) not null check (equipment_condition between 0 and 20), -- Condition/functionality of computers and equipment [20]
  status_report      numeric(5,2) not null check (status_report     between 0 and 20),  -- Laboratory Status Report [20]
  room_report        numeric(5,2) not null check (room_report       between 0 and 20),  -- Computer Room Report [20]
  issue_reporting    numeric(5,2) not null check (issue_reporting   between 0 and 10),  -- Timely reporting of issues/damages/missing items [10]
  safety             numeric(5,2) not null check (safety            between 0 and 10),  -- Safety and security [10]
  comment            text check (comment is null or char_length(comment) <= 300),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (laboratory_id, supervisor_id, score_date)
);
create index if not exists lab_evaluations_date_idx on public.lab_evaluations (score_date);

-- ---------------------------------------------------------------- semesters ("terms")
-- The Super Evaluator (the one account flagged can_create_evaluators) starts and ends each semester. Scores belong
-- to the semester that was running when they were saved (term_id). Ending a semester saves its results (a snapshot
-- of the rankings, so the Best Student Assistant is kept) and the live leaderboard starts again from empty. Ended
-- semesters stay in the database: they can be viewed, exported, printed as certificates, or reopened.
create table if not exists public.terms (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  started_by  uuid references auth.users(id) on delete set null,
  ended_by    uuid references auth.users(id) on delete set null,
  summary     jsonb,                                  -- the saved rankings, written when the semester ends
  note        text check (note is null or char_length(note) <= 300)
);
-- At most ONE semester can be running at a time.
create unique index if not exists only_one_open_term on public.terms ((true)) where ended_at is null;
alter table public.terms enable row level security;
revoke all on public.terms from anon, authenticated;     -- closed: reached only through the functions below

alter table public.evaluations     add column if not exists term_id uuid references public.terms(id) on delete cascade;
alter table public.lab_evaluations add column if not exists term_id uuid references public.terms(id) on delete cascade;

-- Existing installs: everything scored so far belongs to a first semester, which is left running.
do $$
declare
  v uuid;
begin
  if not exists (select 1 from public.terms) then
    insert into public.terms (name, started_at)
    values ('Semester 1', coalesce(least((select min(created_at) from public.evaluations),
                                         (select min(created_at) from public.lab_evaluations)), now()));
  end if;
  select id into v from public.terms order by (ended_at is null) desc, started_at limit 1;
  perform set_config('sa.skip_activity', '1', true);          -- this bookkeeping must not flood the activity history
  update public.evaluations     set term_id = v where term_id is null;
  update public.lab_evaluations set term_id = v where term_id is null;
  perform set_config('sa.skip_activity', '', true);
end $$;
alter table public.evaluations     alter column term_id set not null;
alter table public.lab_evaluations alter column term_id set not null;

-- One score per person, evaluator and day WITHIN a semester.
alter table public.evaluations     drop constraint if exists evaluations_student_id_supervisor_id_score_date_key;
alter table public.lab_evaluations drop constraint if exists lab_evaluations_laboratory_id_supervisor_id_score_date_key;
create unique index if not exists evaluations_one_per_day     on public.evaluations     (student_id,    supervisor_id, score_date, term_id);
create unique index if not exists lab_evaluations_one_per_day on public.lab_evaluations (laboratory_id, supervisor_id, score_date, term_id);
create index if not exists evaluations_term_idx     on public.evaluations (term_id);
create index if not exists lab_evaluations_term_idx on public.lab_evaluations (term_id);

create or replace function public.open_term_id()
returns uuid
language sql stable security definer set search_path = ''
as $$ select id from public.terms where ended_at is null limit 1 $$;
revoke all on function public.open_term_id() from public, anon;
grant execute on function public.open_term_id() to authenticated;

create or replace function public.is_super()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select can_create_evaluators from public.profiles where id = auth.uid()), false) $$;
revoke all on function public.is_super() from public, anon;
grant execute on function public.is_super() to authenticated;

-- Every new score is stamped with the running semester. With none running, scoring is refused.
create or replace function public.assign_term()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v uuid;
begin
  select id into v from public.terms where ended_at is null;
  if v is null then
    raise exception 'No semester is running. Ask the Super Evaluator to start one.' using errcode = 'P0001';
  end if;
  new.term_id := v;
  return new;
end;
$$;
drop trigger if exists evaluations_assign_term on public.evaluations;
create trigger evaluations_assign_term before insert on public.evaluations
  for each row execute function public.assign_term();
drop trigger if exists lab_evaluations_assign_term on public.lab_evaluations;
create trigger lab_evaluations_assign_term before insert on public.lab_evaluations
  for each row execute function public.assign_term();

-- Who is signed in, whatever the page: the running semester (anyone, also the public leaderboard). No rows = none running.
create or replace function public.current_term()
returns table (id uuid, name text, started_at timestamptz)
language sql stable security definer set search_path = ''
as $$ select t.id, t.name, t.started_at from public.terms t where t.ended_at is null limit 1 $$;
revoke all on function public.current_term() from public;
grant execute on function public.current_term() to anon, authenticated;

-- The ranking of one semester (both lists), the same maths as the live leaderboards: each evaluator's own average
-- daily total first, then evaluators averaged. Everyone who was scored is included, active or not. Internal only.
create or replace function public.term_results(p_term uuid)
returns table (kind text, rank bigint, entity_id uuid, name text, overall numeric, days integer, raters integer)
language sql stable security definer set search_path = ''
as $$
  with s as (
    select 'student'::text as kind, e.student_id as eid, e.supervisor_id as sid, e.score_date as d,
           (e.punctuality + e.monitoring + e.reporting + e.equipment + e.professionalism + e.teamwork) as t
    from public.evaluations e where e.term_id = p_term
    union all
    select 'lab'::text, l.laboratory_id, l.supervisor_id, l.score_date,
           (l.cleanliness + l.equipment_condition + l.status_report + l.room_report + l.issue_reporting + l.safety)
    from public.lab_evaluations l where l.term_id = p_term
  ),
  scored as (select * from s where t > 0),
  per_sup as (select kind, eid, sid, avg(t) as a from scored group by kind, eid, sid),
  agg as (select kind, eid, avg(a) as overall, count(*)::int as raters from per_sup group by kind, eid),
  span as (select kind, eid, count(distinct d)::int as days from scored group by kind, eid)
  select a.kind,
         rank() over (partition by a.kind order by round(a.overall, 2) desc, a.raters desc),
         a.eid,
         coalesce(st.full_name, lb.name, '(deleted)'),
         round(a.overall, 2),
         sp.days,
         a.raters
  from agg a
  join span sp on sp.kind = a.kind and sp.eid = a.eid
  left join public.students st on a.kind = 'student' and st.id = a.eid
  left join public.laboratories lb on a.kind = 'lab' and lb.id = a.eid
  order by 1, 2, 4;
$$;
revoke all on function public.term_results(uuid) from public, anon, authenticated;

create or replace function public.term_summary(p_term uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'student', coalesce((select jsonb_agg(jsonb_build_object('rank', r.rank, 'id', r.entity_id, 'name', r.name,
                                                             'overall', r.overall, 'days', r.days, 'raters', r.raters)
                                          order by r.rank, r.name) from public.term_results(p_term) r where r.kind = 'student'), '[]'::jsonb),
    'lab',     coalesce((select jsonb_agg(jsonb_build_object('rank', r.rank, 'id', r.entity_id, 'name', r.name,
                                                             'overall', r.overall, 'days', r.days, 'raters', r.raters)
                                          order by r.rank, r.name) from public.term_results(p_term) r where r.kind = 'lab'), '[]'::jsonb),
    'evaluators', (select count(distinct x.sid) from (select supervisor_id as sid from public.evaluations where term_id = p_term
                                                      union all select supervisor_id from public.lab_evaluations where term_id = p_term) x),
    'scores', (select count(*) from public.evaluations where term_id = p_term) + (select count(*) from public.lab_evaluations where term_id = p_term)
  );
$$;
revoke all on function public.term_summary(uuid) from public, anon, authenticated;

-- Start a semester. Super Evaluator only; only when none is running.
create or replace function public.start_term(p_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v uuid;
begin
  if not public.is_super() then raise exception 'Only the Super Evaluator can start a semester.' using errcode = '42501'; end if;
  if v_name = '' or char_length(v_name) > 80 then raise exception 'Give the semester a name of up to 80 characters.'; end if;
  if exists (select 1 from public.terms where ended_at is null) then
    raise exception 'A semester is already running. End it before starting a new one.';
  end if;
  insert into public.terms (name, started_by) values (v_name, auth.uid()) returning id into v;
  update public.leaderboard_pulse set changed_at = now() where id = 1;
  return v;
end;
$$;
revoke all on function public.start_term(text) from public, anon;
grant execute on function public.start_term(text) to authenticated;

-- End the running semester: its rankings are saved, scoring stops, and the live leaderboard becomes empty.
create or replace function public.end_term(p_note text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v uuid;
  v_sum jsonb;
begin
  if not public.is_super() then raise exception 'Only the Super Evaluator can end a semester.' using errcode = '42501'; end if;
  select id into v from public.terms where ended_at is null for update;
  if v is null then raise exception 'There is no running semester to end.'; end if;
  v_sum := public.term_summary(v);
  update public.terms
     set ended_at = now(), ended_by = auth.uid(), summary = v_sum, note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
   where id = v;
  update public.leaderboard_pulse set changed_at = now() where id = 1;
  return v_sum;
end;
$$;
revoke all on function public.end_term(text) from public, anon;
grant execute on function public.end_term(text) to authenticated;

-- Bring an ended semester back (its scores count again; scoring resumes). Only when none is running.
create or replace function public.reopen_term(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_super() then raise exception 'Only the Super Evaluator can reopen a semester.' using errcode = '42501'; end if;
  if exists (select 1 from public.terms where ended_at is null) then
    raise exception 'A semester is already running. End it before reopening another.';
  end if;
  update public.terms set ended_at = null, ended_by = null, summary = null where id = p_id and ended_at is not null;
  if not found then raise exception 'That semester was not found.'; end if;
  update public.leaderboard_pulse set changed_at = now() where id = 1;
end;
$$;
revoke all on function public.reopen_term(uuid) from public, anon;
grant execute on function public.reopen_term(uuid) to authenticated;

-- The semesters, newest first, with their winners. Super Evaluator and administrators only.
create or replace function public.list_terms()
returns table (id uuid, name text, started_at timestamptz, ended_at timestamptz, is_open boolean, scores integer,
               best_student jsonb, best_lab jsonb)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (public.is_super() or public.current_role_name() = 'admin') then
    raise exception 'Only the Super Evaluator can see the semesters.' using errcode = '42501';
  end if;
  return query
  select t.id, t.name, t.started_at, t.ended_at, (t.ended_at is null),
         coalesce((s.j ->> 'scores')::int, 0),
         coalesce((select jsonb_agg(x) from jsonb_array_elements(s.j -> 'student') x where (x ->> 'rank')::int = 1), '[]'::jsonb),
         coalesce((select jsonb_agg(x) from jsonb_array_elements(s.j -> 'lab') x where (x ->> 'rank')::int = 1), '[]'::jsonb)
  from public.terms t
  cross join lateral (select coalesce(t.summary, public.term_summary(t.id)) as j) s
  order by t.started_at desc;
end;
$$;
revoke all on function public.list_terms() from public, anon;
grant execute on function public.list_terms() to authenticated;

-- One semester with its full saved rankings (live ones while it is still running).
create or replace function public.get_term(p_id uuid)
returns table (id uuid, name text, started_at timestamptz, ended_at timestamptz, is_open boolean, note text,
               summary jsonb, started_by_name text, ended_by_name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (public.is_super() or public.current_role_name() = 'admin') then
    raise exception 'Only the Super Evaluator can see the semesters.' using errcode = '42501';
  end if;
  return query
  select t.id, t.name, t.started_at, t.ended_at, (t.ended_at is null), t.note,
         coalesce(t.summary, public.term_summary(t.id)),
         (select p.full_name from public.profiles p where p.id = t.started_by),
         (select p.full_name from public.profiles p where p.id = t.ended_by)
  from public.terms t where t.id = p_id;
end;
$$;
revoke all on function public.get_term(uuid) from public, anon;
grant execute on function public.get_term(uuid) to authenticated;

-- Every score of a semester, for the history export (who scored whom, every criterion, remarks).
create or replace function public.term_scores(p_id uuid)
returns table (kind text, subject text, evaluator text, score_date date, total numeric, details jsonb, comment text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (public.is_super() or public.current_role_name() = 'admin') then
    raise exception 'Only the Super Evaluator can export a semester.' using errcode = '42501';
  end if;
  return query
  select 'student'::text, coalesce(s.full_name, '(deleted)'), coalesce(p.full_name, ''), e.score_date,
         (e.punctuality + e.monitoring + e.reporting + e.equipment + e.professionalism + e.teamwork),
         jsonb_build_object('punctuality', e.punctuality, 'monitoring', e.monitoring, 'reporting', e.reporting,
                            'equipment', e.equipment, 'professionalism', e.professionalism, 'teamwork', e.teamwork),
         e.comment
  from public.evaluations e
  left join public.students s on s.id = e.student_id
  left join public.profiles p on p.id = e.supervisor_id
  where e.term_id = p_id
  union all
  select 'lab'::text, coalesce(l.name, '(deleted)'), coalesce(p.full_name, ''), x.score_date,
         (x.cleanliness + x.equipment_condition + x.status_report + x.room_report + x.issue_reporting + x.safety),
         jsonb_build_object('cleanliness', x.cleanliness, 'equipment_condition', x.equipment_condition, 'status_report', x.status_report,
                            'room_report', x.room_report, 'issue_reporting', x.issue_reporting, 'safety', x.safety),
         x.comment
  from public.lab_evaluations x
  left join public.laboratories l on l.id = x.laboratory_id
  left join public.profiles p on p.id = x.supervisor_id
  where x.term_id = p_id
  order by 1, 2, 4, 3;
end;
$$;
revoke all on function public.term_scores(uuid) from public, anon;
grant execute on function public.term_scores(uuid) to authenticated;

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
     or new.term_id <> old.term_id
     or new.score_date <> old.score_date then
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
     or new.term_id <> old.term_id
     or new.score_date <> old.score_date then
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
-- Every evaluator (supervisor or admin) can delete, from Manage. Deleting also deletes every score recorded for it
-- (on delete cascade), so the app asks them to type DELETE first. "Inactive" (the switch in Manage) hides a name
-- without losing its scores.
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
  using (public.current_role_name() in ('supervisor', 'admin'));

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
  using (public.current_role_name() in ('supervisor', 'admin'));

-- evaluations: supervisors read/write/remove ONLY their own rows (no bias from seeing peers' scores);
-- admins can read all (to track progress) but cannot rate.
-- New scores can only be created for TODAY or YESTERDAY (a window of UTC date -2 .. +1, so it holds in
-- every timezone); a supervisor can go back and correct any day they already scored.
drop policy if exists evaluations_select on public.evaluations;
create policy evaluations_select on public.evaluations for select to authenticated
  using (supervisor_id = auth.uid() or public.current_role_name() = 'admin');

drop policy if exists evaluations_insert on public.evaluations;
create policy evaluations_insert on public.evaluations for insert to authenticated
  with check (
    supervisor_id = auth.uid()
    and public.current_role_name() = 'supervisor'
    and score_date between ((now() at time zone 'utc')::date - 2) and ((now() at time zone 'utc')::date + 1)
    and exists (select 1 from public.students s where s.id = student_id and s.active)
  );

drop policy if exists evaluations_update on public.evaluations;
create policy evaluations_update on public.evaluations for update to authenticated
  using (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor' and term_id = public.open_term_id())
  with check (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor' and term_id = public.open_term_id());

drop policy if exists evaluations_delete on public.evaluations;
create policy evaluations_delete on public.evaluations for delete to authenticated
  using (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor' and term_id = public.open_term_id());

drop policy if exists lab_evaluations_select on public.lab_evaluations;
create policy lab_evaluations_select on public.lab_evaluations for select to authenticated
  using (supervisor_id = auth.uid() or public.current_role_name() = 'admin');

drop policy if exists lab_evaluations_insert on public.lab_evaluations;
create policy lab_evaluations_insert on public.lab_evaluations for insert to authenticated
  with check (
    supervisor_id = auth.uid()
    and public.current_role_name() = 'supervisor'
    and score_date between ((now() at time zone 'utc')::date - 2) and ((now() at time zone 'utc')::date + 1)
    and exists (select 1 from public.laboratories l where l.id = laboratory_id and l.active)
  );

drop policy if exists lab_evaluations_update on public.lab_evaluations;
create policy lab_evaluations_update on public.lab_evaluations for update to authenticated
  using (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor' and term_id = public.open_term_id())
  with check (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor' and term_id = public.open_term_id());

drop policy if exists lab_evaluations_delete on public.lab_evaluations;
create policy lab_evaluations_delete on public.lab_evaluations for delete to authenticated
  using (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor' and term_id = public.open_term_id());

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

-- ---------------------------------------------------------------- activity history ("who scored whom, and when")
-- A running record so evaluators can see what their colleagues have done and get notified. It stores WHO did
-- WHAT to WHOM and WHEN, never the points or remarks, so showing it cannot bias anyone. The table itself is
-- closed to everyone; signed-in supervisors and admins read it only through recent_activity().
create table if not exists public.activity_log (
  id               bigint generated always as identity primary key,
  happened_at      timestamptz not null default now(),
  supervisor_id    uuid not null,                       -- no foreign key: history outlives an account
  supervisor_name  text not null default '',            -- name at the time (fallback if the profile is gone)
  kind             text not null check (kind in ('student', 'lab')),
  subject_name     text not null,
  score_date       date not null,                       -- the day the score is FOR
  action           text not null check (action in ('scored', 'updated', 'removed'))
);
create index if not exists activity_log_id_desc_idx on public.activity_log (id desc);
alter table public.activity_log enable row level security;
revoke all on public.activity_log from anon, authenticated;

create or replace function public.log_score_activity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r        jsonb;
  v_kind   text;
  v_name   text;
  v_action text;
begin
  -- Deleting an evaluator account removes its scores in bulk; that must not flood the history with "removed".
  if current_setting('sa.skip_activity', true) = '1' then return null; end if;
  -- An update that changed nothing (same points, same remarks) is not worth a notification.
  if tg_op = 'UPDATE' and (to_jsonb(old) - 'updated_at') = (to_jsonb(new) - 'updated_at') then return null; end if;

  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if tg_table_name = 'evaluations' then
    v_kind := 'student';
    select full_name into v_name from public.students where id = (r ->> 'student_id')::uuid;
  else
    v_kind := 'lab';
    select name into v_name from public.laboratories where id = (r ->> 'laboratory_id')::uuid;
  end if;
  -- Deleting a student/laboratory cascades to its scores. By then the person is already gone, so a delete whose
  -- subject no longer exists is that cascade, NOT an evaluator removing their score: do not log or notify it.
  if tg_op = 'DELETE' and v_name is null then return null; end if;
  v_action := case tg_op when 'INSERT' then 'scored' when 'UPDATE' then 'updated' else 'removed' end;

  insert into public.activity_log (supervisor_id, supervisor_name, kind, subject_name, score_date, action)
  values ((r ->> 'supervisor_id')::uuid,
          coalesce((select full_name from public.profiles where id = (r ->> 'supervisor_id')::uuid), ''),
          v_kind, coalesce(v_name, '(deleted)'), (r ->> 'score_date')::date, v_action);
  delete from public.activity_log where happened_at < now() - interval '120 days';   -- keep it small
  return null;
end;
$$;

drop trigger if exists activity_evaluations on public.evaluations;
create trigger activity_evaluations after insert or update or delete on public.evaluations
  for each row execute function public.log_score_activity();
drop trigger if exists activity_lab_evaluations on public.lab_evaluations;
create trigger activity_lab_evaluations after insert or update or delete on public.lab_evaluations
  for each row execute function public.log_score_activity();

drop function if exists public.recent_activity(integer);
create or replace function public.recent_activity(p_limit integer default 40)
returns table (
  id               bigint,
  happened_at      timestamptz,
  supervisor_id    uuid,
  supervisor_name  text,
  kind             text,
  subject_name     text,
  score_date       date,
  action           text
)
language sql stable security definer set search_path = ''
as $$
  select a.id, a.happened_at, a.supervisor_id,
         coalesce(nullif(p.full_name, ''), nullif(a.supervisor_name, ''), ''),   -- today's name if they renamed
         a.kind, a.subject_name, a.score_date, a.action
  from public.activity_log a
  left join public.profiles p on p.id = a.supervisor_id
  where public.current_role_name() in ('supervisor', 'admin')
  order by a.id desc
  limit least(greatest(coalesce(p_limit, 40), 1), 200);
$$;
revoke all on function public.recent_activity(integer) from public, anon;
grant execute on function public.recent_activity(integer) to authenticated;

-- The full history, one page at a time (the "View full history" pop-up). Paging, sorting and searching are done
-- here in the database, so thousands of entries stay fast. `total` is the number of entries that match.
-- p_sort: 'newest' (default) | 'oldest' | 'evaluator' (A-Z) | 'person' (A-Z).  p_kind: 'student' | 'lab' | null.
-- The search is a plain, case-insensitive "contains" on the evaluator's or the person's name (no wildcards).
drop function if exists public.activity_page(integer, integer, text, text, text);
create or replace function public.activity_page(
  p_limit integer default 20, p_offset integer default 0, p_sort text default 'newest',
  p_search text default null, p_kind text default null)
returns table (
  id               bigint,
  happened_at      timestamptz,
  supervisor_id    uuid,
  supervisor_name  text,
  kind             text,
  subject_name     text,
  score_date       date,
  action           text,
  total            bigint
)
language sql stable security definer set search_path = ''
as $$
  with rows as (
    select a.id, a.happened_at, a.supervisor_id,
           coalesce(nullif(p.full_name, ''), nullif(a.supervisor_name, ''), '') as supervisor_name,
           a.kind, a.subject_name, a.score_date, a.action
    from public.activity_log a
    left join public.profiles p on p.id = a.supervisor_id
    where public.current_role_name() in ('supervisor', 'admin')
      and (p_kind is null or a.kind = p_kind)
  )
  select r.id, r.happened_at, r.supervisor_id, r.supervisor_name, r.kind, r.subject_name, r.score_date, r.action,
         count(*) over () as total
  from rows r
  where coalesce(btrim(p_search), '') = ''
     or strpos(lower(r.subject_name), lower(btrim(p_search))) > 0
     or strpos(lower(r.supervisor_name), lower(btrim(p_search))) > 0
  order by
    case when p_sort = 'oldest'    then r.id end asc,
    case when p_sort = 'evaluator' then lower(r.supervisor_name) end asc,
    case when p_sort = 'person'    then lower(r.subject_name) end asc,
    r.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;
revoke all on function public.activity_page(integer, integer, text, text, text) from public, anon;
grant execute on function public.activity_page(integer, integer, text, text, text) to authenticated;

-- ---------------------------------------------------------------- public leaderboards
-- Aggregates only: no comments, no supervisor identities. Callable without logging in.
--
-- DAILY scoring -> PERCENTAGE. "overall" is a percentage: points earned / points possible over the chosen
-- days (p_from .. p_to, both optional = all time). With 100 possible per day that is the average daily total.
-- Example: 15/20 on day 1 and 10/20 on day 2 = 25/40 = 62.5%. Each supervisor's own percentage is worked out
-- first, then supervisors are averaged, so every supervisor counts equally. "days" = how many different days
-- have a score.
drop function if exists public.leaderboard(date, date);
create or replace function public.leaderboard(p_from date default null, p_to date default null)
returns table (
  rank                     bigint,
  student_id               uuid,
  full_name                text,
  overall                  numeric,
  avg_punctuality          numeric,
  avg_monitoring           numeric,
  avg_reporting            numeric,
  avg_equipment            numeric,
  avg_professionalism      numeric,
  avg_teamwork             numeric,
  raters                   integer,
  rater_total              integer,
  days                     integer
)
language sql stable security definer set search_path = ''
as $$
  with scored as (
    select x.*
    from public.evaluations x
    where x.term_id = public.open_term_id()                                                                                             -- the running semester only
      and (p_from is null or x.score_date >= p_from)
      and (p_to is null or x.score_date <= p_to)
      and x.punctuality + x.monitoring + x.reporting + x.equipment + x.professionalism + x.teamwork > 0                                  -- a day totalling 0 means "not scored"
  ),
  per_sup as (
    select x.student_id, x.supervisor_id,
           avg(x.punctuality)::numeric as a,
           avg(x.monitoring)::numeric as b,
           avg(x.reporting)::numeric as c,
           avg(x.equipment)::numeric as d,
           avg(x.professionalism)::numeric as e_,
           avg(x.teamwork)::numeric as f
    from scored x
    group by x.student_id, x.supervisor_id
  ),
  agg as (
    select ps.student_id,
           avg(ps.a + ps.b + ps.c + ps.d + ps.e_ + ps.f) as overall,   -- % : points earned / 100 possible per day
           avg(ps.a) as a, avg(ps.b) as b, avg(ps.c) as c,
           avg(ps.d) as d, avg(ps.e_) as e_, avg(ps.f) as f,
           count(*)::int as raters
    from per_sup ps
    group by ps.student_id
  ),
  span as (
    select x.student_id, count(distinct x.score_date)::int as d from scored x group by x.student_id
  ),
  total as (
    select count(*)::int as n from public.profiles where role = 'supervisor'
  )
  select rank() over (order by round(a.overall, 2) desc, a.raters desc) as rank,
         s.id, s.full_name,
         round(a.overall, 2),
         round(a.a, 2),
         round(a.b, 2),
         round(a.c, 2),
         round(a.d, 2),
         round(a.e_, 2),
         round(a.f, 2),
         a.raters,
         (select n from total),
         sp.d
  from agg a
  join public.students s on s.id = a.student_id and s.active
  join span sp on sp.student_id = a.student_id
  order by 1, s.full_name;
$$;

drop function if exists public.lab_leaderboard(date, date);
create or replace function public.lab_leaderboard(p_from date default null, p_to date default null)
returns table (
  rank                     bigint,
  laboratory_id            uuid,
  name                     text,
  overall                  numeric,
  avg_cleanliness          numeric,
  avg_equipment_condition  numeric,
  avg_status_report        numeric,
  avg_room_report          numeric,
  avg_issue_reporting      numeric,
  avg_safety               numeric,
  raters                   integer,
  rater_total              integer,
  days                     integer
)
language sql stable security definer set search_path = ''
as $$
  with scored as (
    select x.*
    from public.lab_evaluations x
    where x.term_id = public.open_term_id()                                                                                             -- the running semester only
      and (p_from is null or x.score_date >= p_from)
      and (p_to is null or x.score_date <= p_to)
      and x.cleanliness + x.equipment_condition + x.status_report + x.room_report + x.issue_reporting + x.safety > 0                                  -- a day totalling 0 means "not scored"
  ),
  per_sup as (
    select x.laboratory_id, x.supervisor_id,
           avg(x.cleanliness)::numeric as a,
           avg(x.equipment_condition)::numeric as b,
           avg(x.status_report)::numeric as c,
           avg(x.room_report)::numeric as d,
           avg(x.issue_reporting)::numeric as e_,
           avg(x.safety)::numeric as f
    from scored x
    group by x.laboratory_id, x.supervisor_id
  ),
  agg as (
    select ps.laboratory_id,
           avg(ps.a + ps.b + ps.c + ps.d + ps.e_ + ps.f) as overall,   -- % : points earned / 100 possible per day
           avg(ps.a) as a, avg(ps.b) as b, avg(ps.c) as c,
           avg(ps.d) as d, avg(ps.e_) as e_, avg(ps.f) as f,
           count(*)::int as raters
    from per_sup ps
    group by ps.laboratory_id
  ),
  span as (
    select x.laboratory_id, count(distinct x.score_date)::int as d from scored x group by x.laboratory_id
  ),
  total as (
    select count(*)::int as n from public.profiles where role = 'supervisor'
  )
  select rank() over (order by round(a.overall, 2) desc, a.raters desc) as rank,
         l.id, l.name,
         round(a.overall, 2),
         round(a.a, 2),
         round(a.b, 2),
         round(a.c, 2),
         round(a.d, 2),
         round(a.e_, 2),
         round(a.f, 2),
         a.raters,
         (select n from total),
         sp.d
  from agg a
  join public.laboratories l on l.id = a.laboratory_id and l.active
  join span sp on sp.laboratory_id = a.laboratory_id
  order by 1, l.name;
$$;

-- Scoring progress for the Manage page: how many students / laboratories each supervisor scored on a day.
-- Counts only. Scores and remarks stay private to each supervisor (RLS above still applies to the tables), so
-- sharing progress cannot bias anyone. Signed-in supervisors and admins only.
create or replace function public.scoring_progress(p_day date)
returns table (supervisor_id uuid, supervisor_name text, students_done integer, labs_done integer)
language sql stable security definer set search_path = ''
as $$
  select p.id,
         p.full_name,
         (select count(*)::int from public.evaluations e     where e.supervisor_id = p.id and e.score_date = p_day and e.term_id = public.open_term_id()),
         (select count(*)::int from public.lab_evaluations l where l.supervisor_id = p.id and l.score_date = p_day and l.term_id = public.open_term_id())
  from public.profiles p
  where p.role = 'supervisor'
    and public.current_role_name() in ('supervisor', 'admin')
  order by p.full_name, p.id;
$$;
revoke all on function public.scoring_progress(date) from public, anon;
grant execute on function public.scoring_progress(date) to authenticated;

revoke all on function public.leaderboard(date, date)     from public;
revoke all on function public.lab_leaderboard(date, date) from public;
grant execute on function public.leaderboard(date, date)     to anon, authenticated;
grant execute on function public.lab_leaderboard(date, date) to anon, authenticated;

-- ---------------------------------------------------------------- create / list / delete evaluator accounts
-- Creates a ready-to-use supervisor account (email + temporary password, no email is sent, so it does not use
-- the email limit). ONLY the one account flagged can_create_evaluators may call it, and it can only ever make
-- plain supervisors, never admins. The profile row is made by the on_auth_user_created trigger.
create or replace function public.create_evaluator(p_email text, p_password text, p_full_name text default '')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name  text := left(btrim(coalesce(p_full_name, '')), 80);
  v_id    uuid := gen_random_uuid();
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and can_create_evaluators) then
    raise exception 'You are not allowed to create accounts.' using errcode = '42501';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address.';
  end if;
  if p_password is null or char_length(p_password) < 10 or char_length(p_password) > 72 then
    raise exception 'The temporary password must be 10 to 72 characters.';
  end if;
  if (select count(*) from public.profiles) >= 25 then
    raise exception 'The limit of 25 accounts has been reached.';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'That email address already has an account.';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}',
    jsonb_build_object('full_name', v_name, 'temp_password', true),
    now(), now(), '', '', '', '', '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
    'email', now(), now(), now()
  );
  return v_id;
end;
$$;
revoke all on function public.create_evaluator(text, text, text) from public, anon;
grant execute on function public.create_evaluator(text, text, text) to authenticated;

-- The account list for the one account that manages evaluators (empty for everyone else).
drop function if exists public.list_evaluators();
create or replace function public.list_evaluators()
returns table (
  id               uuid,
  full_name        text,
  email            text,
  role             text,
  created_at       timestamptz,
  last_sign_in_at  timestamptz,
  scores           bigint,
  is_me            boolean
)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.full_name, u.email::text, p.role, p.created_at, u.last_sign_in_at,
         (select count(*) from public.evaluations e where e.supervisor_id = p.id)
           + (select count(*) from public.lab_evaluations l where l.supervisor_id = p.id),
         p.id = auth.uid()
  from public.profiles p
  join auth.users u on u.id = p.id
  where exists (select 1 from public.profiles me where me.id = auth.uid() and me.can_create_evaluators)
  order by (p.id = auth.uid()) desc, lower(coalesce(nullif(p.full_name, ''), u.email)), u.email;
$$;
revoke all on function public.list_evaluators() from public, anon;
grant execute on function public.list_evaluators() to authenticated;

-- Deletes an evaluator account. ONLY the one account flagged can_create_evaluators may call it, and only for
-- plain evaluators: never itself, never an administrator. Their saved scores feed the leaderboard, so if there are
-- any the caller must say so explicitly (p_delete_scores) and they are deleted with the account.
create or replace function public.delete_evaluator(p_id uuid, p_delete_scores boolean default false)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_role   text;
  v_scores bigint;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and can_create_evaluators) then
    raise exception 'You are not allowed to delete accounts.' using errcode = '42501';
  end if;
  if p_id is null then raise exception 'Choose an evaluator to delete.'; end if;
  if p_id = auth.uid() then raise exception 'You cannot delete your own account.'; end if;
  select role into v_role from public.profiles where id = p_id;
  if v_role is null then raise exception 'That account no longer exists.'; end if;
  if v_role <> 'supervisor' then raise exception 'Only evaluator accounts can be deleted here.'; end if;

  select (select count(*) from public.evaluations where supervisor_id = p_id)
       + (select count(*) from public.lab_evaluations where supervisor_id = p_id) into v_scores;
  if v_scores > 0 and not coalesce(p_delete_scores, false) then
    raise exception 'This evaluator has % saved scores. Deleting the account also deletes them, so confirm that to continue.', v_scores;
  end if;

  perform set_config('sa.skip_activity', '1', true);          -- this transaction only: no "removed" spam
  delete from public.evaluations where supervisor_id = p_id;
  delete from public.lab_evaluations where supervisor_id = p_id;
  delete from auth.users where id = p_id;                     -- cascades to the profile and the login records
end;
$$;
revoke all on function public.delete_evaluator(uuid, boolean) from public, anon;
grant execute on function public.delete_evaluator(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------- placeholder email addresses
-- Supabase refuses to send mail to reserved placeholder domains (example.com, *.test, ...), so such an account can
-- never confirm an email change by link, and the normal "change email" fails ("Email address ... is invalid").
-- is_placeholder_email() recognises them; change_my_email() lets ONLY such an account switch to another address
-- directly, after re-checking its password. Accounts with a real address keep the safe confirm-by-email flow.
create or replace function public.is_placeholder_email(p_email text)
returns boolean
language sql immutable set search_path = ''
as $$
  select lower(split_part(btrim(coalesce(p_email, '')), '@', 2)) ~ '^(example\.(com|net|org)|localhost|.+\.(test|example|invalid|localhost))$'
$$;

create or replace function public.change_my_email(p_new_email text, p_password text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_new  text := lower(btrim(coalesce(p_new_email, '')));
  v_cur  text;
  v_hash text;
begin
  if auth.uid() is null then raise exception 'You are not signed in.' using errcode = '42501'; end if;
  select email, encrypted_password into v_cur, v_hash from auth.users where id = auth.uid();
  if v_cur is null then raise exception 'Account not found.'; end if;

  if not public.is_placeholder_email(v_cur) then
    raise exception 'Your email is a real address, so a change must be confirmed by a link sent to it. Use the normal email change.';
  end if;
  if char_length(v_new) > 254 or v_new !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address.';
  end if;
  if v_new = lower(v_cur) then raise exception 'That is already your email address.'; end if;

  if p_password is null or v_hash is null or extensions.crypt(p_password, v_hash) <> v_hash then
    perform pg_sleep(0.7);                                    -- slow down password guessing
    raise exception 'Your current password is not correct.';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_new and id <> auth.uid()) then
    raise exception 'That email address already has an account.';
  end if;

  update auth.users set email = v_new, updated_at = now() where id = auth.uid();
  update auth.identities
     set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(v_new)), updated_at = now()
   where user_id = auth.uid() and provider = 'email';
end;
$$;
revoke all on function public.change_my_email(text, text) from public, anon;
grant execute on function public.change_my_email(text, text) to authenticated;

-- ---------------------------------------------------------------- after you invite your users
-- 1) Invite the supervisors + yourself: Dashboard > Authentication > Users > Invite user.
-- 2) Promote yourself (the owner) so you can deactivate students and see progress:
--      update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOU@example.com');
-- 3) Optionally set display names:
--      update public.profiles set full_name = 'Mr. Reyes' where id = (select id from auth.users where email = 'sup1@example.com');
-- 3b) Choose the ONE account that may create evaluator accounts in the app (it gets an "Accounts" tab).
--      Only one account can hold this; to move it, first run:  update public.profiles set can_create_evaluators = false;
--      update public.profiles set can_create_evaluators = true
--      where id = (select id from auth.users where email = 'SUPERVISOR2@EMAIL.COM');
-- 4) Sign in on the evaluator page > Import, and upload ITO_SA_Evaluation_Format.xlsx to load the students and laboratories.
