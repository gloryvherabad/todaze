-- todaze: fixes "Saved without the color" on habits.
-- That message means the API can't see habits.color yet: either migration 0015 was not
-- run, or it was run but the API's schema cache wasn't refreshed. This makes sure the
-- column exists (safe to run again) and refreshes the cache.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

alter table public.habits
  add column if not exists color text
    check (
      color is null
      or color in ('gray', 'blue', 'green', 'pink', 'orange', 'purple', 'red', 'yellow')
      or color ~ '^#[0-9a-fA-F]{6}$'
    );

notify pgrst, 'reload schema';
