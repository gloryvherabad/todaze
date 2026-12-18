-- todaze: Lists. Tasks you repeat now and then (not every day), with an optional category.
-- From a list task you can add a task to today or to any date, and its history is
-- the dates you completed it.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

create table public.list_tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 500),
  category_id uuid,
  created_at  timestamptz not null default now(),
  -- Deleting a category keeps the list task and clears its category.
  foreign key (user_id, category_id)
    references public.categories (user_id, id) on delete set null (category_id)
);

create unique index list_tasks_user_title_key on public.list_tasks (user_id, lower(btrim(title)));

alter table public.list_tasks enable row level security;

create policy "Own list tasks: read"   on public.list_tasks for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own list tasks: insert" on public.list_tasks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own list tasks: update" on public.list_tasks for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own list tasks: delete" on public.list_tasks for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.list_tasks from anon;
grant select, insert, update, delete on public.list_tasks to authenticated;

-- Remember which list task a task was added from. No foreign key on purpose, like habit_id:
-- deleting a list task never runs into the rule that locks tasks on past days.
alter table public.tasks add column if not exists list_task_id uuid;

create index if not exists tasks_user_list_task_idx
  on public.tasks (user_id, list_task_id)
  where deleted_at is null and list_task_id is not null;
