-- MusicPlayer: User identity & saved songs schema
-- Run this migration once in your Supabase Dashboard -> SQL Editor.

-- 1. Unique app users (UUID generated on device via expo-crypto)
create table if not exists public.app_users (
  id text primary key,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- 2. Linked songs with metadata and valid music URL per user
create table if not exists public.user_songs (
  id text not null,
  user_id text not null references public.app_users(id) on delete cascade,
  title text not null,
  artist text not null,
  album text not null default 'Single',
  duration_label text not null default '3:20',
  duration_sec integer not null default 200,
  music_url text not null check (length(trim(music_url)) > 0),
  youtube_video_id text,
  artwork_url text,
  explicit boolean not null default false,
  cover_colors jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_user_songs_user_created
  on public.user_songs (user_id, created_at desc);

alter table public.app_users enable row level security;
alter table public.user_songs enable row level security;

drop policy if exists "Allow app_users read/write" on public.app_users;
create policy "Allow app_users read/write"
  on public.app_users for all
  using (true)
  with check (true);

drop policy if exists "Allow user_songs read/write" on public.user_songs;
create policy "Allow user_songs read/write"
  on public.user_songs for all
  using (true)
  with check (true);
