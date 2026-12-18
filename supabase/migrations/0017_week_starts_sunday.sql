-- todaze: new accounts start their week on Sunday. Existing accounts keep their choice
-- (change it any time in Settings > Week starts on).
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.

alter table public.profiles alter column week_starts_on set default 0;
