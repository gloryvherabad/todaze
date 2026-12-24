"use client";

import { useState } from "react";
import { Check, Clock, Ellipsis, ExternalLink, Gift, Pencil, RotateCcw, ShoppingBag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Menu } from "@/components/ui/Menu";
import { cn } from "@/lib/cn";
import type { WishlistItem } from "@/lib/types";
import { useImageUrl } from "@/lib/use-image-url";
import { activeLabel, formatPrice, purchasedLabel } from "@/lib/wishlist";

/** One wishlist item: image, name, price, dates, time on the wishlist and actions. */
export function WishlistCard({
  item,
  days,
  timeZone,
  onEdit,
  onDelete,
  onTogglePurchased,
}: {
  item: WishlistItem;
  /** Days on the wishlist (up to today, or up to the purchase). */
  days: number;
  timeZone: string;
  onEdit: () => void;
  onDelete: () => void;
  onTogglePurchased: () => void;
}) {
  const image = useImageUrl(item.image_url);
  // The link that didn't load, so a new one gets its own try.
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const purchased = item.status === "purchased";
  const price = formatPrice(item.price, item.currency);
  const date = (iso: string) =>
    new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone }).format(new Date(iso));
  const host = item.product_url ? hostOf(item.product_url) : null;

  return (
    <article className="flex flex-row overflow-hidden rounded-xl border border-border bg-bg sm:flex-col sm:rounded-lg">
      <div className="relative aspect-square w-28 shrink-0 bg-surface sm:aspect-[4/3] sm:w-auto">
        {image && failedImage !== image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailedImage(image)}
            className={cn("size-full object-cover", purchased && "opacity-80")}
          />
        ) : (
          <div className="flex size-full items-center justify-center text-text-disabled" aria-hidden>
            <Gift className="size-10" strokeWidth={1.5} />
          </div>
        )}
        <span
          className={cn(
            "absolute top-2 left-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-label max-sm:hidden",
            purchased ? "bg-success text-white" : "bg-bg/90 text-text-secondary",
          )}
        >
          {purchased ? <Check className="size-3" aria-hidden /> : null}
          {purchased ? "Purchased" : "Not purchased"}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3 max-sm:gap-1.5 max-sm:py-3 max-sm:pr-3 max-sm:pl-3">
        <div className="flex items-start gap-2">
          <h3 className="min-w-0 flex-1 text-subheading break-words line-clamp-2">{item.item_name}</h3>
          <Menu
            items={[
              { label: "Edit", icon: <Pencil className="size-4" />, onSelect: onEdit },
              { label: "Delete", icon: <Trash2 className="size-4" />, onSelect: onDelete, destructive: true },
            ]}
            trigger={(p) => (
              <button
                {...p}
                type="button"
                aria-label={`Actions for "${item.item_name}"`}
                className="relative -mt-0.5 -mr-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-text-secondary after:absolute after:-inset-2 after:content-[''] hover:bg-hover hover:text-text"
              >
                <Ellipsis className="size-4" aria-hidden />
              </button>
            )}
          />
        </div>

        {price && <p className="text-body font-medium tabular-nums">{price}</p>}

        <p
          className={cn(
            "inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-label",
            purchased ? "bg-primary-light text-success" : "bg-surface text-text-secondary",
          )}
        >
          {purchased ? <ShoppingBag className="size-3" aria-hidden /> : <Clock className="size-3" aria-hidden />}
          {purchased ? purchasedLabel(days) : activeLabel(days)}
        </p>

        <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-secondary text-text-secondary">
          <dt>Added</dt>
          <dd className="text-text">{date(item.created_at)}</dd>
          {purchased && item.purchased_at && (
            <>
              <dt>Purchased</dt>
              <dd className="text-text">{date(item.purchased_at)}</dd>
            </>
          )}
          <dt>On wishlist</dt>
          <dd className="text-text">
            {days} {days === 1 ? "day" : "days"}
          </dd>
        </dl>

        {item.notes && <p className="text-secondary text-text-secondary whitespace-pre-line line-clamp-3 max-sm:hidden">{item.notes}</p>}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 max-sm:pt-1">
          {item.product_url ? (
            <a
              href={item.product_url}
              target="_blank"
              rel="noopener noreferrer"
              className="relative tap inline-flex min-w-0 items-center gap-1 text-secondary font-medium text-text underline-offset-2 hover:underline"
            >
              <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{host ? `View on ${host}` : "View product"}</span>
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            <span />
          )}
          <Button size="sm" variant={purchased ? "secondary" : "primary"} onClick={onTogglePurchased}>
            {purchased ? <RotateCcw className="size-4" aria-hidden /> : <Check className="size-4" aria-hidden />}
            {purchased ? "Move back to wishlist" : "Mark as purchased"}
          </Button>
        </div>
      </div>
    </article>
  );
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function WishlistCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="aspect-[16/9] animate-pulse bg-hover sm:aspect-[4/3]" />
      <div className="flex flex-col gap-2 p-3">
        <span className="h-5 w-3/4 animate-pulse rounded-sm bg-hover" />
        <span className="h-4 w-1/3 animate-pulse rounded-sm bg-hover" />
        <span className="h-4 w-1/2 animate-pulse rounded-sm bg-hover" />
      </div>
    </div>
  );
}
