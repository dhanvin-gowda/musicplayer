-- MusicPlayer: Store user email & display name on app_users for auth lookup
-- Run this migration in your Supabase Dashboard -> SQL Editor.

alter table public.app_users
  add column if not exists email text,
  add column if not exists full_name text;

create unique index if not exists idx_app_users_email_lower
  on public.app_users (lower(email))
  where email is not null;
