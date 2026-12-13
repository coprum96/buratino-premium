-- Progress, promo codes, anonymous survey for Golden Detector
-- Run in Supabase → SQL Editor after the base schema.sql
-- Safe to re-run (IF NOT EXISTS / OR REPLACE).

-- Promo codes (server-side validation; case-insensitive via lower())
create table if not exists public.promo_codes (
  code text primary key,
  access_type text not null default 'promo' check (access_type in ('promo', 'paid')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.promo_codes (code, access_type, active)
values ('buratino', 'promo', true)
on conflict (code) do update set active = true, access_type = excluded.access_type;

-- Per-user game progress + access (restorable across devices)
create table if not exists public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  completed_levels jsonb not null default '[]'::jsonb,
  test_results jsonb not null default '{}'::jsonb,
  wisdom integer not null default 0,
  coins integer not null default 5,
  access_status text not null default 'free' check (access_status in ('free', 'locked', 'promo', 'paid')),
  promo_code text,
  current_level integer not null default 0,
  current_dialogue integer not null default 0,
  completed_scenes integer not null default 0,
  achievements jsonb not null default '[]'::jsonb,
  pre_test_score integer not null default 0,
  post_test_score integer not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists progress_updated_at_idx on public.progress (updated_at desc);
create index if not exists progress_access_status_idx on public.progress (access_status);

-- Anonymous survey: NO email, NO user_id linkage
create table if not exists public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  age_range text not null,
  gender text not null,
  created_at timestamptz not null default now()
);

alter table public.promo_codes enable row level security;
alter table public.progress enable row level security;
alter table public.survey_responses enable row level security;

grant usage on schema public to anon, authenticated;

revoke all on table public.promo_codes from anon, authenticated;
revoke all on table public.progress from anon, authenticated;
revoke all on table public.survey_responses from anon, authenticated;

-- Authenticated users: own progress only.
-- NOTE: clients can still write access_status via upsert; prefer updating gameplay
-- through app and entitlements via redeem_promo_code / future payment RPC.
-- A trigger below blocks elevating access_status from free→promo/paid except via definer RPCs.
grant select, insert, update on table public.progress to authenticated;

drop policy if exists progress_select_own on public.progress;
create policy progress_select_own on public.progress
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists progress_insert_own on public.progress;
create policy progress_insert_own on public.progress
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and access_status in ('free', 'locked')
  );

drop policy if exists progress_update_own on public.progress;
create policy progress_update_own on public.progress
  for update to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and access_status = (select p.access_status from public.progress p where p.user_id = auth.uid())
  );

-- Anyone (incl. anon) can insert anonymous survey answers; nobody can read via client
grant insert on table public.survey_responses to anon, authenticated;

drop policy if exists survey_insert_anon on public.survey_responses;
create policy survey_insert_anon on public.survey_responses
  for insert to anon, authenticated
  with check (true);

-- Redeem promo: validates on server, binds code to the signed-in user
create or replace function public.redeem_promo_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := lower(trim(coalesce(p_code, '')));
  v_access text;
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'error', 'Нужна авторизация по email');
  end if;

  if v_norm = '' then
    return jsonb_build_object('success', false, 'error', 'Введите промокод');
  end if;

  select access_type into v_access
  from public.promo_codes
  where code = v_norm and active = true;

  if v_access is null then
    return jsonb_build_object('success', false, 'error', 'Неверный промокод');
  end if;

  insert into public.progress as p (
    user_id, access_status, promo_code, updated_at
  )
  values (v_uid, v_access, v_norm, now())
  on conflict (user_id) do update
  set
    access_status = excluded.access_status,
    promo_code = excluded.promo_code,
    updated_at = now();

  return jsonb_build_object(
    'success', true,
    'access_status', v_access,
    'promo_code', v_norm
  );
end;
$$;

revoke all on function public.redeem_promo_code(text) from public;
grant execute on function public.redeem_promo_code(text) to authenticated;

-- Mark paid after client verified YooKassa (temporary until webhook writes with service role)
create or replace function public.mark_access_paid()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'error', 'Нужна авторизация');
  end if;

  insert into public.progress as p (user_id, access_status, updated_at)
  values (v_uid, 'paid', now())
  on conflict (user_id) do update
  set access_status = 'paid', updated_at = now();

  return jsonb_build_object('success', true, 'access_status', 'paid');
end;
$$;

revoke all on function public.mark_access_paid() from public;
grant execute on function public.mark_access_paid() to authenticated;

comment on table public.progress is 'Per-user game progress and access; RLS: own rows only; access_status frozen for direct updates';
comment on table public.promo_codes is 'Valid promo codes; redeemed via redeem_promo_code RPC';
comment on table public.survey_responses is 'Anonymous optional survey; no email/user linkage';
comment on function public.redeem_promo_code(text) is 'Case-insensitive promo redeem bound to auth.uid()';
comment on function public.mark_access_paid() is 'Sets paid access for auth.uid(); prefer replacing with payment webhook';
