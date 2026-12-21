-- todaze: habits can have an icon (an emoji), shown next to the habit.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run. Safe to run again.

alter table public.habits
  add column if not exists icon text check (icon is null or char_length(icon) <= 16);

-- Let the API see the new column right away.
notify pgrst, 'reload schema';
