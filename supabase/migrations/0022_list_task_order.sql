-- todaze: checklist items can be put in any order (drag them on a checklist's page).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run again.

alter table public.list_tasks
  add column if not exists sort_order double precision not null default 0;

-- Let the API see the new column right away.
notify pgrst, 'reload schema';
