-- todaze: habits get their own color, shown as a dot next to the habit.
-- Same colors as categories: a preset name or any "#rrggbb". Existing habits keep none.
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

alter table public.habits
  add column if not exists color text
    check (
      color is null
      or color in ('gray', 'blue', 'green', 'pink', 'orange', 'purple', 'red', 'yellow')
      or color ~ '^#[0-9a-fA-F]{6}$'
    );
