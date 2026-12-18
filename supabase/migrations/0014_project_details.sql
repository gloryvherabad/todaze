-- todaze: project image and target date.
-- Images reuse the wishlist-images storage bucket (each user's own folder).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

alter table public.projects
  add column if not exists image_url text
    check (image_url is null or (image_url ~* '^https?://' and char_length(image_url) <= 2000)),
  add column if not exists target_date date;
