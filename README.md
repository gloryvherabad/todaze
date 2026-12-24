# todaze

A minimal, distraction-free daily to-do app. Built with Next.js, Supabase and Vercel.

## Project layout

| Path | What it is |
|---|---|
| `src/app/globals.css` | Design tokens: colors, type scale, radius, spacing. The only place styles are defined. |
| `src/components/ui/` | Shared components (TaskItem, TaskInput, Button, Menu, Dialog, Toast, ...) |
| `src/components/layout/` | App shell: sidebar (desktop), compact rail (tablet), bottom nav (mobile) |
| `src/app/(app)/` | Screens: To do and its calendar, Inbox, Lists, Habits, Recurring, Search, Wishlist, Settings, Design |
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

## Accounts: log in, sign up, forgot password

todaze signs people in with email and password (Supabase Auth), or with Google. Set these once in
Supabase (**Authentication** section):

- **Sign In / Providers > Email**: turn on. Set the minimum password length to **8**.
- **Sign In / Providers > Email**: keep **Confirm email** on, so new accounts confirm their address first.
- **URL Configuration**: set **Site URL** to `https://<your-domain>`. Under **Redirect URLs**, add
  `https://<your-domain>/auth/callback` (and `http://localhost:3000/auth/callback` for local work).
- **Email Templates**: the **Confirm signup** and **Reset password** templates must include `{{ .ConfirmationURL }}`.

Pages: `/login`, `/signup`, `/forgot-password`, `/reset-password`. Reset links and confirmation links
open in the browser that requested them. In the iOS app, email sign-in works directly, but the links in
those emails open in the browser, not in the app.

## Offline and sync

todaze opens and works without a connection. Changes are saved on the device first and sync on their own.

| Path | What it does |
|---|---|
| `public/sw.js` | Service worker. Keeps the app's pages, scripts and pictures on the device. |
| `src/lib/offline/local-db.ts` | The data on this device (IndexedDB): rows as last confirmed by the server, plus the waiting changes. Every screen reads and writes here. |
| `src/lib/offline/sync.ts` | Sends waiting changes in order, then loads what's new. Retries until the server confirms. |
| `src/lib/offline/merge.ts` | The conflict rules. Tested with `npm test`. |

**When it syncs:** when the app opens or comes back into view, after every change, when the connection
returns, and every minute. Failed tries repeat after 1, 2, 4... up to 60 seconds. While the app is fully
closed nothing syncs; it picks up where it left off the next time it opens.

**No duplicates:** each item gets its id on the device, so sending it twice can't add it twice.

**Changed on two devices:**

- Different fields: both edits are kept.
- The same field: the newer edit wins. The other value is listed in **Settings > Sync** and can be put back.
- Edited on one, deleted on the other: whichever happened later wins.
- The same new group, list or habit name added on both: they become one.

Run `supabase/migrations/0021_offline_sync.sql` so the database remembers when each edit was made on the
device. Without it, sync works but compares with the time the other edit reached the server.

Offline mode only runs in production builds (`npm run build && npm start`), not with `npm run dev`.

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
