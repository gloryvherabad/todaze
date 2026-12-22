"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "./IconButton";

/** Fields that take typing or a choice. The first one gets focus when the dialog opens. */
const FIELD = "input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea, select";

/**
 * Modal dialog built on the native <dialog> element, which handles focus
 * trapping, Escape to close, and focus return. A click on the backdrop closes
 * it only when the press started there too, so selecting text that ends outside
 * the box doesn't lose what was typed.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // showModal() focuses the close button; a form should start in its first field.
      el.querySelector<HTMLElement>(FIELD)?.focus();
    }
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (pressedBackdrop.current && e.target === ref.current) onClose();
        pressedBackdrop.current = false;
      }}
      aria-labelledby={titleId}
      className="ui-dialog m-auto w-[calc(100%-2rem)] max-w-md rounded-lg bg-bg p-0 text-text shadow-popover"
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-subheading">{title}</h2>
          <IconButton label="Close" size="sm" icon={<X className="size-4" />} onClick={onClose} />
        </div>
        {description && <p className="mt-1 text-secondary text-text-secondary">{description}</p>}
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-5 flex flex-wrap justify-end gap-2">{footer}</div>}
      </div>
    </dialog>
  );
}
