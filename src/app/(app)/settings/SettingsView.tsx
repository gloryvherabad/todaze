"use client";

import { useMemo, useState, type ReactNode } from "react";
import { LogOut } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { useSignOut } from "@/components/layout/useSignOut";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import type { Profile } from "@/lib/types";
import { STORAGE_ERROR } from "@/lib/use-rows";
import { GoogleCalendarSettings } from "./GoogleCalendarSettings";
import { SyncPanel } from "./SyncPanel";

function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    // Styled like a task row: a label on the left, a pill on the right.
    <div className="flex min-h-touch items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
      <label htmlFor={htmlFor} className="min-w-0 text-body">
        {label}
      </label>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

const selectClass =
  "h-9 max-w-44 rounded-full bg-hover pr-3 pl-4 text-body hover:bg-border focus:outline-none focus-visible:outline-1 focus-visible:outline-primary";

/** The settings. On its own page it has a header; inside the More page the More page supplies the heading. */
export function SettingsView({ embedded = false }: { embedded?: boolean }) {
  const { db, profile } = useApp();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const { signOut, busy: signingOut, dialog: signOutDialog } = useSignOut();

  const timezones = useMemo(() => {
    const list = Intl.supportedValuesOf("timeZone");
    return list.includes("UTC") ? list : ["UTC", ...list];
  }, []);

  const save = async (patch: Partial<Pick<Profile, "timezone" | "week_starts_on">>) => {
    setSaving(true);
    const { error } = await db.update("profiles", profile.id, patch);
    setSaving(false);
    if (error) {
      toast({ message: STORAGE_ERROR, tone: "error" });
      return;
    }
    toast({ message: "Settings saved" });
  };

  return (
    <>
      {!embedded && <PageHeader title="Settings" />}

      {!embedded && (
      <section aria-labelledby="account-heading" className="mb-10">
        <h2 id="account-heading" className="mb-2 text-subheading">Account</h2>
        <div className="flex items-center gap-3 border-b border-border py-4">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.avatar_url} alt="" className="size-10 rounded-full" referrerPolicy="no-referrer" />
          ) : (
            <span aria-hidden className="flex size-10 items-center justify-center rounded-full bg-hover text-subheading">
              {(profile.full_name ?? profile.email ?? "?").charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-body font-medium">{profile.full_name ?? "Your account"}</p>
            <p className="truncate text-secondary text-text-secondary">{profile.email}</p>
          </div>
        </div>
      </section>
      )}

      <section aria-labelledby="prefs-heading" className="mb-10">
        <h2 id="prefs-heading" className="mb-2 text-subheading">Preferences</h2>
        <div className="rounded-2xl border border-border bg-surface px-4">
        <Row label="Timezone" htmlFor="timezone">
          <select
            id="timezone"
            className={selectClass}
            value={profile.timezone}
            disabled={saving}
            onChange={(e) => save({ timezone: e.target.value })}
          >
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Week starts on" htmlFor="week-start">
          <select
            id="week-start"
            className={selectClass}
            value={profile.week_starts_on}
            disabled={saving}
            onChange={(e) => save({ week_starts_on: Number(e.target.value) as 0 | 1 })}
          >
            <option value={1}>Monday</option>
            <option value={0}>Sunday</option>
          </select>
        </Row>
        </div>
      </section>

      <GoogleCalendarSettings />

      <SyncPanel />

      <Button onClick={signOut} loading={signingOut}>
        {!signingOut && <LogOut className="size-4" aria-hidden />}
        {signingOut ? "Signing out" : "Sign out"}
      </Button>
      {signOutDialog}
    </>
  );
}
