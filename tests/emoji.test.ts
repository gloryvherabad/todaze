import assert from "node:assert/strict";
import { test } from "node:test";
import { lastCharacter } from "../src/lib/emoji.ts";

test("icon: nothing typed means no icon", () => {
  assert.equal(lastCharacter(""), null);
});

test("icon: a new emoji replaces the old one", () => {
  assert.equal(lastCharacter("🐶"), "🐶");
  assert.equal(lastCharacter("🐶🐱"), "🐱");
});

test("icon: a letter typed after an emoji wins", () => {
  assert.equal(lastCharacter("🐶a"), "a");
});

test("icon: skin tones and families stay whole", () => {
  assert.equal(lastCharacter("👍🏽"), "👍🏽");
  assert.equal(lastCharacter("👨‍👩‍👧‍👦"), "👨‍👩‍👧‍👦");
});

test("icon: something too long to store is refused", () => {
  assert.equal(lastCharacter("a" + "\u0301".repeat(16)), null); // one character, 17 code units long
});
