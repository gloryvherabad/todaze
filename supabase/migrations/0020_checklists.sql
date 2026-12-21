-- todaze: Lists. A list has a title and its own tasks; tick a task off inside its list.
-- (The older list_tasks table from 0016 now backs "Recurring tasks" on the Habits page.)
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

create table public.checklists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  sort_order  double precision not null default extract(epoch from now()) * 1000,
  created_at  timestamptz not null default now(),
  unique (user_id, id)
);

create table public.checklist_items (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  checklist_id  uuid not null,
  title         text not null check (char_length(btrim(title)) between 1 and 500),
  is_done       boolean not null default false,
  sort_order    double precision not null default extract(epoch from now()) * 1000,
  created_at    timestamptz not null default now(),
  -- Deleting a list deletes its tasks. The pair keeps items inside their owner's lists.
  foreign key (user_id, checklist_id) references public.checklists (user_id, id) on delete cascade
);

create index checklists_user_idx on public.checklists (user_id, sort_order);
create index checklist_items_list_idx on public.checklist_items (checklist_id, sort_order);

alter table public.checklists enable row level security;
alter table public.checklist_items enable row level security;

create policy "Own checklists: read"   on public.checklists for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own checklists: insert" on public.checklists for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own checklists: update" on public.checklists for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own checklists: delete" on public.checklists for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Own checklist items: read"   on public.checklist_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own checklist items: insert" on public.checklist_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own checklist items: update" on public.checklist_items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own checklist items: delete" on public.checklist_items for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.checklists from anon;
revoke all on public.checklist_items from anon;
grant select, insert, update, delete on public.checklists to authenticated;
grant select, insert, update, delete on public.checklist_items to authenticated;
