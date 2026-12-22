-- todaze: working offline and syncing later.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run again.
--
-- The app syncs without this file too. Running it adds:
-- 1. Real times. A task added at 9:00 offline and synced at 12:00 keeps 9:00 as
--    its created (and completed) time, instead of the time it synced.
-- 2. edited_at: when a row was last edited by a person. When the same thing is
--    changed on two devices, the later edit wins, not the later sync.

alter table public.tasks add column if not exists edited_at timestamptz;
alter table public.wishlist_items add column if not exists edited_at timestamptz;
alter table public.categories add column if not exists edited_at timestamptz;
alter table public.habits add column if not exists edited_at timestamptz;
alter table public.projects add column if not exists edited_at timestamptz;
alter table public.list_tasks add column if not exists edited_at timestamptz;

-- Used by the app to ask for "everything changed since my last sync".
create index if not exists tasks_user_updated_idx on public.tasks (user_id, updated_at, id);

-- A time sent by a device, or now when it's missing or in the future (a wrong clock).
create or replace function public.device_time(t timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case when t is null or t > now() then now() else t end;
$$;

-- edited_at: the time the device sent, or now when the change didn't come with one.
create or replace function public.set_edited_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.edited_at is not distinct from old.edited_at then
    new.edited_at := now();
  else
    new.edited_at := public.device_time(new.edited_at);
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['tasks', 'wishlist_items', 'categories', 'habits', 'projects', 'list_tasks'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_set_edited_at', t);
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_edited_at()',
      t || '_set_edited_at', t);
  end loop;
end;
$$;

-- Task rules, as in 0011, now keeping the times a device sends.
create or replace function public.enforce_task_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    return old;
  end if;

  if tg_op = 'INSERT' then
    new.deleted_at := null;
    new.completed_at := case when new.is_completed then public.device_time(new.completed_at) else null end;
    new.created_at := public.device_time(new.created_at);
    new.updated_at := now();
    return new;
  end if;

  -- UPDATE
  new.user_id := old.user_id;
  new.created_at := old.created_at;

  if new.is_completed and not old.is_completed then
    new.completed_at := public.device_time(new.completed_at);
  elsif not new.is_completed then
    new.completed_at := null;
  else
    new.completed_at := old.completed_at;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- Wishlist rules, as in 0012, now keeping the times a device sends.
create or replace function public.enforce_wishlist_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := public.device_time(new.created_at);
    new.updated_at := now();
    new.purchased_at := case when new.status = 'purchased' then public.device_time(new.purchased_at) else null end;
    return new;
  end if;

  new.user_id := old.user_id;
  new.created_at := old.created_at;
  if new.status = 'purchased' and old.status <> 'purchased' then
    new.purchased_at := public.device_time(new.purchased_at);
  elsif new.status = 'active' then
    new.purchased_at := null;
  else
    new.purchased_at := old.purchased_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.device_time(timestamptz) from public, anon, authenticated;
revoke execute on function public.set_edited_at() from public, anon, authenticated;
revoke execute on function public.enforce_task_rules() from public, anon, authenticated;
revoke execute on function public.enforce_wishlist_rules() from public, anon, authenticated;

-- Let the API see the new columns right away.
notify pgrst, 'reload schema';
