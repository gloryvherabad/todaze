-- todaze: tasks on past days are always editable (no more lock after 48 hours).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
--
-- Past tasks can now be renamed, completed, uncompleted, deleted and added.
-- Moving a task to a past day is still not allowed.
create or replace function public.is_locked_date(d date, uid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select false;
$$;

revoke execute on function public.is_locked_date(date, uuid) from public, anon, authenticated;
