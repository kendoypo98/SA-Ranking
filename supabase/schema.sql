-- Student Assistant Ranking: database schema, Row Level Security and public leaderboard.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

create extension if not exists pgcrypto;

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

create table if not exists public.evaluations (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.students(id) on delete cascade,
  supervisor_id  uuid not null references auth.users(id) on delete restrict,
  period         date not null check (extract(day from period) = 1),   -- first day of the month
  punctuality    smallint not null check (punctuality   between 1 and 5),
  quality        smallint not null check (quality       between 1 and 5),
  initiative     smallint not null check (initiative    between 1 and 5),
  communication  smallint not null check (communication between 1 and 5),
  teamwork       smallint not null check (teamwork      between 1 and 5),
  reliability    smallint not null check (reliability   between 1 and 5),
  comment        text check (comment is null or char_length(comment) <= 300),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (student_id, supervisor_id, period)
);

create index if not exists evaluations_period_idx on public.evaluations (period);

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

-- ---------------------------------------------------------------- RLS
alter table public.profiles    enable row level security;
alter table public.students    enable row level security;
alter table public.evaluations enable row level security;

revoke all on public.profiles, public.students, public.evaluations from anon;

-- profiles: you can read your own; admins read all. Nobody edits roles from the app.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.current_role_name() = 'admin');

-- students: supervisors and admins can read; only admins can add / (de)activate. No deletes.
drop policy if exists students_select on public.students;
create policy students_select on public.students for select to authenticated
  using (public.current_role_name() in ('supervisor', 'admin'));

drop policy if exists students_insert on public.students;
create policy students_insert on public.students for insert to authenticated
  with check (public.current_role_name() = 'admin');

drop policy if exists students_update on public.students;
create policy students_update on public.students for update to authenticated
  using (public.current_role_name() = 'admin')
  with check (public.current_role_name() = 'admin');

-- evaluations: supervisors read/write ONLY their own rows (no bias from seeing peers' scores);
-- admins can read all (to track progress) but cannot rate. No deletes.
drop policy if exists evaluations_select on public.evaluations;
create policy evaluations_select on public.evaluations for select to authenticated
  using (supervisor_id = auth.uid() or public.current_role_name() = 'admin');

drop policy if exists evaluations_insert on public.evaluations;
create policy evaluations_insert on public.evaluations for insert to authenticated
  with check (
    supervisor_id = auth.uid()
    and public.current_role_name() = 'supervisor'
    and exists (select 1 from public.students s where s.id = student_id and s.active)
  );

drop policy if exists evaluations_update on public.evaluations;
create policy evaluations_update on public.evaluations for update to authenticated
  using (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor')
  with check (supervisor_id = auth.uid() and public.current_role_name() = 'supervisor');

-- ---------------------------------------------------------------- public leaderboard
-- Aggregates only: no comments, no supervisor identities. Callable without logging in.
-- Overall = mean of each supervisor's own mean, so every supervisor has equal weight.
create or replace function public.leaderboard(p_period date default null)
returns table (
  rank              bigint,
  student_id        uuid,
  full_name         text,
  overall           numeric,
  avg_punctuality   numeric,
  avg_quality       numeric,
  avg_initiative    numeric,
  avg_communication numeric,
  avg_teamwork      numeric,
  avg_reliability   numeric,
  raters            integer,
  rater_total       integer
)
language sql stable security definer set search_path = ''
as $$
  with per_sup as (
    select e.student_id, e.supervisor_id,
           avg(e.punctuality)::numeric   as p,
           avg(e.quality)::numeric       as q,
           avg(e.initiative)::numeric    as i,
           avg(e.communication)::numeric as c,
           avg(e.teamwork)::numeric      as t,
           avg(e.reliability)::numeric   as r
    from public.evaluations e
    where p_period is null or e.period = p_period
    group by e.student_id, e.supervisor_id
  ),
  agg as (
    select ps.student_id,
           avg((ps.p + ps.q + ps.i + ps.c + ps.t + ps.r) / 6.0) as overall,
           avg(ps.p) as p, avg(ps.q) as q, avg(ps.i) as i,
           avg(ps.c) as c, avg(ps.t) as t, avg(ps.r) as r,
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
         round(a.p, 2), round(a.q, 2), round(a.i, 2),
         round(a.c, 2), round(a.t, 2), round(a.r, 2),
         a.raters,
         (select n from total)
  from agg a
  join public.students s on s.id = a.student_id and s.active
  order by 1, s.full_name;
$$;

revoke all on function public.leaderboard(date) from public;
grant execute on function public.leaderboard(date) to anon, authenticated;

-- ---------------------------------------------------------------- after you invite your users
-- 1) Invite the 3 supervisors + yourself: Dashboard > Authentication > Users > Invite user.
-- 2) Promote yourself (the owner) so you can add students:
--      update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOU@example.com');
-- 3) Optionally set display names:
--      update public.profiles set full_name = 'Mr. Reyes' where id = (select id from auth.users where email = 'sup1@example.com');
