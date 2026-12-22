"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Layers, RefreshCw, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { GoogleMark } from "@/components/ui/GoogleMark";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import type { useGoogleCalendar } from "@/lib/use-google-calendar";
import { readLocal } from "@/lib/local-store";
import { syncedLabel } from "./GoogleCalendarDialog";

export type SourceFilter = { todaze: boolean; google: boolean };

const KEY = "todaze.calendar.sources";

/** Which sources the calendar shows. Remembered on this device. */
export function useSourceFilter() {
  const [filter, setFilter] = useState<SourceFilter>({ todaze: true, google: true });
  useEffect(() => {
    try {
      const saved = JSON.parse(readLocal(KEY) ?? "null") as (Partial<SourceFilter> & { tudu?: boolean }) | null;
      if (saved) setFilter({ todaze: (saved.todaze ?? saved.tudu) !== false, google: saved.google !== false });
    } catch {
      // Ignore a broken saved value.
    }
  }, []);
  const update = (next: SourceFilter) => {
    setFilter(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  return [filter, update] as const;
}

/** The "Sources" popover: show or hide todaze tasks and Google events, sync, manage calendars. */
export function CalendarSources({
  filter,
  onFilterChange,
  google,
  onManage,
}: {
  filter: SourceFilter;
  onFilterChange: (f: SourceFilter) => void;
  google: ReturnType<typeof useGoogleCalendar>;
  onManage: () => void;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const connected = !!google.connection;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !wrapRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const syncNow = async () => {
    const err = await google.syncNow();
    toast(err ? { message: err, tone: "error" } : { message: "Google Calendar is up to date" });
  };

  const someHidden = !filter.todaze || (connected && !filter.google);

  return (
    <div ref={wrapRef} className="relative">
      <Button
        ref={triggerRef}
        size="sm"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <Layers className="size-4" aria-hidden />
        Sources
        {someHidden && <span className="size-1.5 rounded-full bg-primary" aria-label="Some sources are hidden" />}
      </Button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Calendar sources"
          className="absolute right-0 top-full z-30 mt-1 w-72 rounded-lg bg-bg p-2 shadow-popover"
        >
          <p className="px-2 pt-1 pb-1.5 text-label text-text-secondary">Show on calendar</p>
          <Toggle
            label="Todaze tasks"
            checked={filter.todaze}
            onChange={(v) => onFilterChange({ ...filter, todaze: v })}
          />
          {google.available && (
            <Toggle
              label="Google Calendar"
              icon={<GoogleMark className="size-3.5" />}
              checked={filter.google}
              disabled={!connected}
              hint={connected ? undefined : "Not connected"}
              onChange={(v) => onFilterChange({ ...filter, google: v })}
            />
          )}

          <div className="my-2 h-px bg-border" />

          {!google.available ? (
            <p className="px-2 pb-1 text-secondary text-text-secondary">
              To connect Google Calendar, run <code className="text-text">0013_google_calendar.sql</code> in Supabase.
            </p>
          ) : connected ? (
            <>
              <p className="px-2 pb-1 text-secondary text-text-secondary">
                {google.sync === "syncing" ? "Syncing…" : syncedLabel(google.connection!.last_synced_at)}
              </p>
              {google.connection!.last_sync_error && (
                <p className="px-2 pb-1 text-secondary text-error">{google.connection!.last_sync_error}</p>
              )}
              <MenuButton
                icon={<RefreshCw className={cn("size-4", google.sync === "syncing" && "animate-spin")} />}
                disabled={google.sync === "syncing"}
                onClick={() => void syncNow()}
              >
                Sync now
              </MenuButton>
              <MenuButton
                icon={<Settings2 className="size-4" />}
                onClick={() => {
                  setOpen(false);
                  onManage();
                }}
              >
                Manage connected calendars
              </MenuButton>
            </>
          ) : (
            <a
              href="/api/google/connect"
              className="flex min-h-9 pointer-coarse:min-h-touch items-center gap-2 rounded-sm px-2 text-body hover:bg-hover"
            >
              <GoogleMark className="size-4" />
              Connect Google Calendar
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function Toggle({
  label,
  icon,
  checked,
  disabled,
  hint,
  onChange,
}: {
  label: string;
  icon?: React.ReactNode;
  checked: boolean;
  disabled?: boolean;
  hint?: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "flex min-h-9 pointer-coarse:min-h-touch items-center gap-2 rounded-sm px-2 text-body",
        disabled ? "cursor-not-allowed text-text-disabled" : "cursor-pointer hover:bg-hover",
      )}
    >
      <input
        type="checkbox"
        checked={checked && !disabled}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-primary"
      />
      {icon}
      <span className="flex-1">{label}</span>
      {hint && <span className="text-label">{hint}</span>}
    </label>
  );
}

function MenuButton({
  icon,
  children,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-9 pointer-coarse:min-h-touch w-full items-center gap-2 rounded-sm px-2 text-left text-body hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span className="text-text-secondary" aria-hidden>
        {icon}
      </span>
      {children}
    </button>
  );
}
