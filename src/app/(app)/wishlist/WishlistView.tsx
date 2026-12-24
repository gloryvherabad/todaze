"use client";

import { useCallback, useId, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Gift, Plus, ShoppingBag } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchInput } from "@/components/ui/SearchInput";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/app-context";
import { cn } from "@/lib/cn";
import { imageChange } from "@/lib/offline/images";
import type { WishlistItem, WishlistStatus } from "@/lib/types";
import {
  daysOnWishlist,
  SORT_LABELS,
  sortItems,
  type WishlistSort,
} from "@/lib/wishlist";
import { STORAGE_ERROR, useRows } from "@/lib/use-rows";
import { WishlistCard, WishlistCardSkeleton } from "./WishlistCard";
import type { WishlistFormValues } from "./WishlistFormDialog";
import { useEverOpened } from "@/lib/use-ever-opened";

// The form loads the first time it opens (it is large, and most visits never open it).
const WishlistFormDialog = dynamic(() => import("./WishlistFormDialog").then((m) => m.WishlistFormDialog));

type Confirm = { kind: "purchase" | "restore" | "delete"; item: WishlistItem } | null;

const SORTS: Record<WishlistStatus, WishlistSort[]> = {
  active: ["recent", "oldest", "longest", "alpha"],
  purchased: ["purchased", "recent", "oldest", "longest", "alpha"],
};

/** Things you want to buy, how long they've waited, and what you've bought. */
export function WishlistView() {
  const { db, profile, today } = useApp();
  const toast = useToast();
  const { rows: items, loading, setupNeeded } = useRows("wishlist_items");
  const [tab, setTab] = useState<WishlistStatus>("active");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<WishlistSort>("recent");
  const [editing, setEditing] = useState<WishlistItem | null | undefined>(undefined);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);
  const sortId = useId();
  const formMounted = useEverOpened(editing !== undefined);

  // `today` changes at midnight, so the day counts move on by themselves.
  const days = useCallback((i: WishlistItem) => daysOnWishlist(i, today, profile.timezone), [today, profile.timezone]);

  const active = items.filter((i) => i.status === "active");
  const purchased = items.filter((i) => i.status === "purchased");
  const avgDays =
    purchased.length > 0 ? purchased.reduce((sum, i) => sum + days(i), 0) / purchased.length : null;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter(
      (i) =>
        i.status === tab &&
        (!q || i.item_name.toLowerCase().includes(q) || (i.notes ?? "").toLowerCase().includes(q)),
    );
    return sortItems(list, SORTS[tab].includes(sort) ? sort : SORTS[tab][0], days);
  }, [items, tab, query, sort, days]);

  const switchTab = (t: WishlistStatus) => {
    setTab(t);
    if (!SORTS[t].includes(sort)) setSort(SORTS[t][0]);
  };

  const save = async (values: WishlistFormValues): Promise<string | null> => {
    // A picked image is stored on this device and uploads when the item syncs.
    const { imageFile, image_url, ...fields } = values;
    const current = editing ? db.get<WishlistItem>("wishlist_items", editing.id) : null;
    const image = await imageChange(current, editing ?? null, image_url, imageFile);
    const row = { ...fields, ...image.fields };

    if (editing) {
      const { error } = await db.update("wishlist_items", editing.id, row, image.opts);
      if (error) return STORAGE_ERROR;
      toast({ message: "Changes saved" });
    } else {
      const { error } = await db.insert("wishlist_items", row, image.opts);
      if (error) return STORAGE_ERROR;
      setTab("active");
      setSort("recent");
      setQuery("");
      toast({ message: `Added "${row.item_name}" to your wishlist` });
    }
    setEditing(undefined);
    return null;
  };

  const runConfirm = async () => {
    if (!confirm || busy) return;
    const { kind, item } = confirm;
    setBusy(true);
    if (kind === "delete") {
      const image = db.get<WishlistItem>("wishlist_items", item.id)?.image_url;
      const { error } = await db.remove("wishlist_items", item.id, { removeImages: image ? [image] : [] });
      setBusy(false);
      if (error) return toast({ message: STORAGE_ERROR, tone: "error" });
      toast({ message: `Deleted "${item.item_name}"` });
    } else {
      // The purchase time is recorded (or cleared) with it.
      const status: WishlistStatus = kind === "purchase" ? "purchased" : "active";
      const { error } = await db.update("wishlist_items", item.id, { status });
      setBusy(false);
      if (error) return toast({ message: STORAGE_ERROR, tone: "error" });
      toast(
        kind === "purchase"
          ? { message: `Moved "${item.item_name}" to Purchased`, action: { label: "View", onClick: () => switchTab("purchased") } }
          : { message: `"${item.item_name}" is back on your wishlist` },
      );
    }
    setConfirm(null);
  };

  const confirmText = confirm && {
    purchase: {
      title: "Have you purchased this item?",
      description: `"${confirm.item.item_name}" moves to Purchased, and today is saved as its purchase date.`,
      action: "Mark as purchased",
    },
    restore: {
      title: "Move back to your wishlist?",
      description: `The purchase date for "${confirm.item.item_name}" is cleared. Its time on your wishlist counts from when you first added it.`,
      action: "Move back to wishlist",
    },
    delete: {
      title: `Delete "${confirm.item.item_name}"?`,
      description: "This permanently removes it from your wishlist. You can't undo this.",
      action: "Delete item",
    },
  }[confirm.kind];

  const addButton = (
    <Button variant="primary" size="sm" onClick={() => setEditing(null)}>
      <Plus className="size-4" aria-hidden />
      Add to Wishlist
    </Button>
  );

  return (
    <div>
      <PageHeader title="Wishlist" actions={!setupNeeded && !loading && addButton} />

      {loading ? (
        <div aria-busy="true" aria-label="Loading your wishlist" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 4 }, (_, i) => (
            <WishlistCardSkeleton key={i} />
          ))}
        </div>
      ) : setupNeeded ? (
        <p role="alert" className="text-body text-text-secondary">
          The wishlist needs a one-time database update. In Supabase, run{" "}
          <code className="text-text">supabase/migrations/0012_wishlist.sql</code> in the SQL Editor, then refresh.
        </p>
      ) : (
        <>
          <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Total items" value={items.length} />
            <Stat label="On wishlist" value={active.length} />
            <Stat label="Purchased" value={purchased.length} />
            <Stat
              label="Avg. days before purchase"
              value={avgDays === null ? "–" : Number.isInteger(avgDays) ? avgDays : avgDays.toFixed(1)}
            />
          </dl>

          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div role="tablist" aria-label="Wishlist sections" className="inline-flex w-full rounded-md bg-surface p-0.5 max-md:rounded-full md:w-fit">
              {(
                [
                  ["active", "Active wishlist", active.length],
                  ["purchased", "Purchased", purchased.length],
                ] as const
              ).map(([t, label, n]) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => switchTab(t)}
                  className={cn(
                    "relative tap h-9 flex-1 rounded-sm px-3 text-secondary font-medium max-md:h-10 max-md:rounded-full md:flex-none",
                    tab === t ? "bg-bg text-text shadow-popover" : "text-text-secondary hover:text-text",
                  )}
                >
                  {label} <span className="tabular-nums text-text-secondary">{n}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <SearchInput
                value={query}
                onValueChange={setQuery}
                label="Search wishlist"
                placeholder="Search items"
                className="w-full min-w-52 flex-1 md:w-64"
              />
              <label htmlFor={sortId} className="sr-only">
                Sort by
              </label>
              <select
                id={sortId}
                value={SORTS[tab].includes(sort) ? sort : SORTS[tab][0]}
                onChange={(e) => setSort(e.target.value as WishlistSort)}
                className="h-10 shrink-0 max-sm:flex-1 rounded-md border border-border bg-bg px-2 text-secondary hover:border-border-strong focus:border-primary focus:outline-none"
              >
                {SORTS[tab].map((s) => (
                  <option key={s} value={s}>
                    {SORT_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {shown.length === 0 ? (
            query.trim() ? (
              <EmptyState
                title="No matching items"
                description={`Nothing in ${tab === "active" ? "your wishlist" : "Purchased"} matches “${query.trim()}”.`}
                action={<Button onClick={() => setQuery("")}>Clear search</Button>}
              />
            ) : tab === "active" ? (
              <EmptyState
                icon={<Gift className="size-8" />}
                title="Your wishlist is empty"
                description="Save things you'd like to buy. Each item shows how long it's been on your wishlist."
                action={
                  <Button variant="primary" onClick={() => setEditing(null)}>
                    Add your first item
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<ShoppingBag className="size-8" />}
                title="Nothing purchased yet"
                description="When you buy something from your wishlist, mark it as purchased to see how long you waited."
                action={<Button onClick={() => switchTab("active")}>Go to your wishlist</Button>}
              />
            )
          ) : (
            <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
              {shown.map((item) => (
                <li key={item.id} className="flex min-w-0">
                  <div className="min-w-0 flex-1">
                    <WishlistCard
                      item={item}
                      days={days(item)}
                      timeZone={profile.timezone}
                      onEdit={() => setEditing(item)}
                      onDelete={() => setConfirm({ kind: "delete", item })}
                      onTogglePurchased={() =>
                        setConfirm({ kind: item.status === "active" ? "purchase" : "restore", item })
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {formMounted && (
        <WishlistFormDialog
          open={editing !== undefined}
          item={editing ?? null}
          onClose={() => setEditing(undefined)}
          onSave={save}
        />
      )}

      <Dialog
        open={confirm !== null}
        onClose={() => !busy && setConfirm(null)}
        title={confirmText?.title ?? ""}
        description={confirmText?.description}
        footer={
          <>
            <Button onClick={() => setConfirm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant={confirm?.kind === "delete" ? "danger" : "primary"}
              loading={busy}
              onClick={() => void runConfirm()}
            >
              {confirmText?.action}
            </Button>
          </>
        }
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2.5">
      <dt className="text-label text-text-secondary">{label}</dt>
      <dd className="mt-0.5 text-heading tabular-nums">{value}</dd>
    </div>
  );
}
