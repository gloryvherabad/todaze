"use client";

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type MenuItem = {
  label: string;
  icon?: ReactNode;
  /** Left out for headings, which cannot be picked. */
  onSelect?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** A line above this item. */
  divider?: boolean;
  /** A small label that is not clickable: it names the items below it. */
  heading?: boolean;
};

/**
 * Small dropdown menu. Opens from a trigger, supports arrow keys, Enter, Escape,
 * and returns focus to the trigger on close.
 */
export function Menu({
  trigger,
  items,
  align = "end",
  side = "bottom",
  panelClassName,
}: {
  trigger: (props: {
    ref: React.Ref<HTMLButtonElement>;
    onClick: () => void;
    "aria-haspopup": "menu";
    "aria-expanded": boolean;
    "aria-controls": string;
  }) => ReactNode;
  items: MenuItem[];
  align?: "start" | "end";
  /** Open below the trigger (default) or above it, for menus at the bottom of the screen. */
  side?: "top" | "bottom";
  /** Extra classes for the panel, such as a width. */
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  // Opens upwards when there's no room below, e.g. for the last task on a phone.
  const [above, setAbove] = useState(side === "top");
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = (restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const button = triggerRef.current?.getBoundingClientRect();
    if (!open || side === "top" || !menu || !button) return;
    const nav = document.querySelector("[data-bottom-nav]")?.getBoundingClientRect();
    const floor = nav && nav.height > 0 ? nav.top : window.innerHeight;
    const height = menu.offsetHeight + 4;
    setAbove(button.bottom + height > floor && button.top - height > 0);
  }, [open, side]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)")?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !triggerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const buttons = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not(:disabled)") ?? [],
    );
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      buttons[(i + 1) % buttons.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      buttons[(i - 1 + buttons.length) % buttons.length]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      close(false);
    }
  };

  return (
    <div className="relative inline-flex max-w-full">
      {trigger({
        ref: triggerRef,
        onClick: () => setOpen((o) => !o),
        "aria-haspopup": "menu",
        "aria-expanded": open,
        "aria-controls": id,
      })}
      {open && (
        <div
          ref={menuRef}
          id={id}
          role="menu"
          onKeyDown={onKeyDown}
          className={cn(
            "ui-enter absolute z-40 min-w-44 rounded-lg bg-bg p-1 shadow-[0_4px_16px_rgb(0_0_0/0.12)]",
            above ? "bottom-full mb-1" : "top-full mt-1",
            align === "end" ? "right-0" : "left-0",
            panelClassName,
          )}
        >
          {items.map((item, i) =>
            item.heading ? (
              <div key={`${i}-${item.label}`} role="presentation" className="px-2 pt-2 pb-1 text-label text-text-secondary">
                {item.label}
              </div>
            ) : (
              <Fragment key={`${i}-${item.label}`}>
                {item.divider && <div role="separator" className="my-1 border-t border-border" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    close();
                    item.onSelect?.();
                  }}
                  className={cn(
                    "flex min-h-9 pointer-coarse:min-h-touch w-full items-center gap-2 rounded-sm px-2 text-left text-body",
                    "hover:bg-hover focus-visible:bg-hover focus-visible:outline-none",
                    "disabled:cursor-not-allowed disabled:text-text-disabled",
                    item.destructive ? "text-error" : "text-text",
                  )}
                >
                  {item.icon && <span aria-hidden className="inline-flex size-4 items-center justify-center">{item.icon}</span>}
                  {item.label}
                </button>
              </Fragment>
            ),
          )}
        </div>
      )}
    </div>
  );
}
