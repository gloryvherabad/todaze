-- todaze: wishlist. Things you want to buy, how long they've been on your
-- wishlist, and when you bought them.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

create table public.wishlist_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  item_name    text not null check (char_length(btrim(item_name)) between 1 and 200),
  image_url    text check (image_url is null or (image_url ~* '^https?://' and char_length(image_url) <= 2000)),
  product_url  text check (product_url is null or (product_url ~* '^https?://' and char_length(product_url) <= 2000)),
  price        numeric(12, 2) check (price is null or price >= 0),
  currency     text not null default 'PHP' check (currency ~ '^[A-Z]{3}$'),
  notes        text check (notes is null or char_length(notes) <= 2000),
  status       text not null default 'active' check (status in ('active', 'purchased')),
  created_at   timestamptz not null default now(),
  purchased_at timestamptz,
  updated_at   timestamptz not null default now(),
  -- A purchased item always has a purchase time, an active one never does.
  check ((status = 'purchased') = (purchased_at is not null))
);

create index wishlist_items_user_idx on public.wishlist_items (user_id, created_at desc);

alter table public.wishlist_items enable row level security;

create policy "Own wishlist: read"   on public.wishlist_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own wishlist: insert" on public.wishlist_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own wishlist: update" on public.wishlist_items for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own wishlist: delete" on public.wishlist_items for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.wishlist_items from anon;
grant select, insert, update, delete on public.wishlist_items to authenticated;

-- The database owns every timestamp:
-- 1. created_at is set on insert and never changes.
-- 2. purchased_at is set when the status becomes 'purchased' and cleared when it goes back to 'active'.
-- 3. updated_at changes on every edit. user_id never changes.
create or replace function public.enforce_wishlist_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.purchased_at := case when new.status = 'purchased' then now() else null end;
    return new;
  end if;

  new.user_id := old.user_id;
  new.created_at := old.created_at;
  if new.status = 'purchased' and old.status <> 'purchased' then
    new.purchased_at := now();
  elsif new.status = 'active' then
    new.purchased_at := null;
  else
    new.purchased_at := old.purchased_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.enforce_wishlist_rules() from public, anon, authenticated;

create trigger wishlist_items_enforce_rules
  before insert or update on public.wishlist_items
  for each row execute function public.enforce_wishlist_rules();

-- Uploaded product images. Each person can only add, change or remove files
-- in their own folder (named after their user id). File names are random, so
-- the public links can't be guessed.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wishlist-images', 'wishlist-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
on conflict (id) do nothing;

create policy "Own wishlist images: insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'wishlist-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own wishlist images: update" on storage.objects for update to authenticated
  using (bucket_id = 'wishlist-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Own wishlist images: delete" on storage.objects for delete to authenticated
  using (bucket_id = 'wishlist-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
