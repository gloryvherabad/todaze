/** Phones: narrower than the md breakpoint (768px), where the app shows its phone layout. */
export function isPhone(): boolean {
  return window.matchMedia("(max-width: 767px)").matches;
}
