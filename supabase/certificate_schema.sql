-- Certificates for Golden Detector
-- Run in Supabase → SQL Editor after progress_schema.sql
-- Safe to re-run (IF NOT EXISTS / OR REPLACE).

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  recipient_name text not null,
  score integer not null check (score >= 0 and score <= 10),
  certificate_number text not null unique,
  issued_at timestamptz not null default now()
);

create index if not exists certificates_user_id_idx on public.certificates (user_id);
create index if not exists certificates_issued_at_idx on public.certificates (issued_at desc);

alter table public.certificates enable row level security;

grant usage on schema public to anon, authenticated;
revoke all on table public.certificates from anon, authenticated;
grant select, insert on table public.certificates to authenticated;

drop policy if exists certificates_select_own on public.certificates;
create policy certificates_select_own on public.certificates
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists certificates_insert_own on public.certificates;
create policy certificates_insert_own on public.certificates
  for insert to authenticated
  with check (auth.uid() = user_id);

-- No UPDATE/DELETE for clients: one certificate per user; reissue returns the same row.

comment on table public.certificates is 'Issued course certificates; one per user; RLS: own rows only';
