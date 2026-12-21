# todaze

A minimal, distraction-free daily to-do app. Built with Next.js, Supabase and Vercel.

## Project layout

| Path | What it is |
|---|---|
| `src/app/globals.css` | Design tokens: colors, type scale, radius, spacing. The only place styles are defined. |
| `src/components/ui/` | Shared components (TaskItem, TaskInput, Button, Menu, Dialog, Toast, ...) |
| `src/components/layout/` | App shell: sidebar (desktop), compact rail (tablet), bottom nav (mobile) |
| `src/app/(app)/` | Screens: To do (with unplanned tasks and the calendar), Goals, Habits, Lists, Search, Settings, Design |
| `supabase/migrations/` | Database schema, security rules and task locking |

Visit `/design` to see every token and component in one place.

## Database setup (one time)

1. Open your Supabase project, then **SQL Editor > New query**.
2. Paste the contents of `supabase/migrations/0001_init.sql` and click **Run**.

This creates the `profiles`, `categories` and `tasks` tables, turns on Row Level Security,
and adds the task rules.

Then run each later file in `supabase/migrations/` once, in number order. For example,
`0011_move_tasks_to_past_days.sql` lets tasks move to any day, past days included.

## Environment variables

Set these in Vercel (**Project > Settings > Environment Variables**), and in `.env.local` for local work:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

## Google Calendar import (optional)

The Calendar page can import events from Google Calendar (read only: todaze never
changes your Google Calendar). To turn it on:

1. Run `supabase/migrations/0013_google_calendar.sql` in Supabase.
2. In [Google Cloud Console](https://console.cloud.google.com/), pick or create a project, then:
   - **APIs & Services > Library**: enable the **Google Calendar API**.
   - **APIs & Services > OAuth consent screen**: add the scope
     `https://www.googleapis.com/auth/calendar.readonly`. Set the publishing status to
     **In production** (in "Testing", Google signs people out of the connection every 7 days).
   - **APIs & Services > Credentials > Create credentials > OAuth client ID**: type
     **Web application**, with this **Authorized redirect URI**:
     `https://<your-domain>/api/google/callback` (add `http://localhost:3000/api/google/callback` for local work).
3. Add these environment variables in Vercel, then redeploy:

```
GOOGLE_CLIENT_ID=          # from the OAuth client
GOOGLE_CLIENT_SECRET=      # from the OAuth client
SUPABASE_SERVICE_ROLE_KEY= # Supabase > Project Settings > API > service_role (keep it secret)
CRON_SECRET=               # any long random string; used by the daily background sync
```

Events sync when the Calendar page opens (if the last sync is over 5 minutes old),
every 10 minutes while it stays open, with **Sources > Sync now**, and once a day in the background.

## Local development

```bash
npm install
npm run dev
```
