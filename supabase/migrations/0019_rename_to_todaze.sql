-- todaze: the app was renamed from tudu. Tasks made in the app now have
-- source = 'todaze' (was 'tudu'). Google tasks are unchanged.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run again.

-- Drop the old check on tasks.source, whatever it is named.
do $$
declare c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = any (con.conkey)
    where con.conrelid = 'public.tasks'::regclass and con.contype = 'c' and att.attname = 'source'
  loop
    execute format('alter table public.tasks drop constraint %I', c.conname);
  end loop;
end $$;

update public.tasks set source = 'todaze' where source = 'tudu';

alter table public.tasks
  alter column source set default 'todaze',
  add constraint tasks_source_check check (source in ('todaze', 'google'));

notify pgrst, 'reload schema';
