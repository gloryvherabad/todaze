/**
 * The pages todaze has shown in this tab, in order. The browser's own history can
 * hold pages from outside the app (Google sign-in, the login page), so the phone
 * back button only goes back when this list shows an earlier todaze page.
 */
const KEY = "todaze:pages";
const MAX = 50;

export type PageStore = { get(): string[]; set(pages: string[]): void };

/** The real store: the tab's session storage. */
function sessionStore(): PageStore {
  return {
    get() {
      try {
        const value: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? "[]");
        return Array.isArray(value) ? value.filter((p): p is string => typeof p === "string") : [];
      } catch {
        return [];
      }
    },
    set(pages) {
      try {
        window.sessionStorage.setItem(KEY, JSON.stringify(pages));
      } catch {
        // Storage can be full or blocked. Back then uses the section's parent page.
      }
    },
  };
}

/** Notes that the page at `path` is now showing. Going back to the page before removes the last entry. */
export function recordPage(path: string, store: PageStore = sessionStore()): void {
  const pages = store.get();
  if (pages[pages.length - 1] === path) return;
  if (pages.length > 1 && pages[pages.length - 2] === path) store.set(pages.slice(0, -1));
  else store.set([...pages, path].slice(-MAX));
}

/** True when an earlier todaze page is waiting to be returned to. */
export function canGoBack(store: PageStore = sessionStore()): boolean {
  return store.get().length > 1;
}

/** Forget the list, for example when the page was opened fresh from a link. */
export function clearPages(store: PageStore = sessionStore()): void {
  store.set([]);
}
