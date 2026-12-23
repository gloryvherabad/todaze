import assert from "node:assert/strict";
import { test } from "node:test";
import { canGoBack, clearPages, recordPage, type PageStore } from "../src/lib/back-stack.ts";

/** An in-memory store, so the tests do not need a browser. */
function memory(): PageStore & { pages: string[] } {
  const store = {
    pages: [] as string[],
    get: () => [...store.pages],
    set: (pages: string[]) => {
      store.pages = [...pages];
    },
  };
  return store;
}

test("back: nothing earlier in the app means no back", () => {
  const store = memory();
  recordPage("/habits/abc", store);
  assert.equal(canGoBack(store), false);
});

test("back: an earlier app page can be returned to", () => {
  const store = memory();
  recordPage("/habits", store);
  recordPage("/habits/abc", store);
  assert.equal(canGoBack(store), true);
});

test("back: going back drops the page that was left", () => {
  const store = memory();
  recordPage("/habits", store);
  recordPage("/habits/abc", store);
  recordPage("/habits", store);
  assert.deepEqual(store.pages, ["/habits"]);
  assert.equal(canGoBack(store), false);
});

test("back: the same page twice in a row is recorded once", () => {
  const store = memory();
  recordPage("/projects/1", store);
  recordPage("/projects/1", store);
  assert.deepEqual(store.pages, ["/projects/1"]);
});

test("back: clearing the list forgets earlier pages", () => {
  const store = memory();
  recordPage("/today", store);
  recordPage("/settings", store);
  clearPages(store);
  assert.equal(canGoBack(store), false);
});

test("back: the list is kept short", () => {
  const store = memory();
  for (let i = 0; i < 200; i++) recordPage(`/projects/${i}`, store);
  assert.equal(store.pages.length, 50);
  assert.equal(store.pages.at(-1), "/projects/199");
});
