import { isValidISODate, type ISODate } from "@/lib/dates";

/** Phone-sized screens, the same breakpoint as the mobile header. */
export function isPhoneWidth(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
}

let pending: HTMLInputElement | null = null;

/**
 * Opens the system date picker (the iOS calendar on phones) straight away, without a
 * dialog. Calls `onPick` with the chosen date. Returns false when the browser cannot
 * open a date picker by itself, so the caller can show a dialog instead.
 * Must be called from a tap or click handler.
 */
export function openDatePicker(value: ISODate, onPick: (date: ISODate) => void): boolean {
  const input = document.createElement("input");
  if (typeof input.showPicker !== "function") return false;

  pending?.remove();
  input.type = "date";
  input.value = value;
  // Off screen but rendered, which the picker needs to open.
  input.style.position = "fixed";
  input.style.bottom = "0";
  input.style.left = "0";
  input.style.width = "1px";
  input.style.height = "1px";
  input.style.opacity = "0";
  input.setAttribute("aria-hidden", "true");
  input.tabIndex = -1;
  input.addEventListener("change", () => {
    if (isValidISODate(input.value)) onPick(input.value);
    input.remove();
    if (pending === input) pending = null;
  });
  document.body.appendChild(input);
  pending = input;

  try {
    input.showPicker();
  } catch {
    // Not allowed here (for example, no tap just happened). Fall back to the dialog.
    input.remove();
    if (pending === input) pending = null;
    return false;
  }
  return true;
}
