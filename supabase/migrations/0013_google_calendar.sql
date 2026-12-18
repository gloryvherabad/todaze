-- todaze: Google Calendar import (one way: Google -> todaze).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
--
-- Imported events are ordinary tasks with source = 'google'. Editing,
-- completing or deleting them in todaze never touches Google Calendar.

-- 1. Extra task details. Manual tasks can use them too.
alter table public.tasks
  add column if not exists source text not null default 'tudu' check (source in ('tudu', 'google')),
  add column if not exists description text check (description is null or char_length(description) <= 8000),
  add column if not exists end_time time,
  add column if not exists location text check (location is null or char_length(location) <= 1000),
  add column if not exists google_calendar_id text,
  add column if not exists google_event_id text,
  add column if not exists google_event_url text,
  -- What Google last said about the event. A field is only overwritten when
  -- Google changes it, so edits made in todaze are kept until then.
  add column if not exists google_snapshot jsonb;

-- One task per Google event: no duplicate imports.
create unique index if not exists tasks_google_event_key
  on public.tasks (user_id, google_calendar_id, google_event_id)
  where google_event_id is not null;

-- 2. The connected Google account. Holds OAuth tokens, so only the server
--    (service role) can read or write it. The browser gets the status from
--    google_connection() below.
create table if not exists public.google_accounts (
  user_id                 uuid primary key references public.profiles (id) on delete cascade,
  google_email            text,
  refresh_token           text not null,
  access_token            text,
  access_token_expires_at timestamptz,
  connected_at            timestamptz not null default now(),
  last_synced_at          timestamptz,
  last_sync_error         text
);

alter table public.google_accounts enable row level security;
revoke all on public.google_accounts from public, anon, authenticated;

-- Connection status for the signed-in user, without the tokens.
create or replace function public.google_connection()
returns table (google_email text, connected_at timestamptz, last_synced_at timestamptz, last_sync_error text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.google_email, a.connected_at, a.last_synced_at, a.last_sync_error
  from public.google_accounts a
  where a.user_id = (select auth.uid());
$$;

revoke execute on function public.google_connection() from public, anon;
grant execute on function public.google_connection() to authenticated;

-- 3. The calendars in that Google account, and which ones to import.
create table if not exists public.google_calendars (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  calendar_id text not null,
  summary     text not null,
  color       text,
  is_primary  boolean not null default false,
  selected    boolean not null default false,
  primary key (user_id, calendar_id)
);

alter table public.google_calendars enable row level security;

create policy "Own Google calendars: read" on public.google_calendars for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Own Google calendars: choose" on public.google_calendars for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.google_calendars from public, anon, authenticated;
grant select on public.google_calendars to authenticated;
-- People can only switch a calendar on or off; the server keeps the list.
grant update (selected) on public.google_calendars to authenticated;
