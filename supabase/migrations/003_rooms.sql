-- MusicPlayer: Listening rooms with 6-digit codes valid for 6 hours
-- Run this migration in your Supabase Dashboard -> SQL Editor.

create table if not exists public.rooms (
  id text primary key,
  code text not null check (code ~ '^[0-9]{6}$'),
  host_user_id text not null references public.app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '6 hours')
);

create index if not exists idx_rooms_code_expires
  on public.rooms (code, expires_at desc);

alter table public.rooms enable row level security;

drop policy if exists "Allow rooms read/write" on public.rooms;
create policy "Allow rooms read/write"
  on public.rooms for all
  using (true)
  with check (true);
