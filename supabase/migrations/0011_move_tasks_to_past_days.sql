-- todaze: tasks can be moved to any day, past days included.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
--
-- Task rules now:
-- 1. completed_at is set and cleared by the database.
-- 2. user_id and created_at never change.
-- (Past days no longer lock, see 0010, and tasks can be moved to any date.)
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
    new.completed_at := case when new.is_completed then now() else null end;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  -- UPDATE
  new.user_id := old.user_id;
  new.created_at := old.created_at;

  if new.is_completed and not old.is_completed then
    new.completed_at := now();
  elsif not new.is_completed then
    new.completed_at := null;
  else
    new.completed_at := old.completed_at;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.enforce_task_rules() from public, anon, authenticated;
