// Runs with `npm test` (node --test, which strips the types itself).
import assert from "node:assert/strict";
import { test } from "node:test";

import { TtlCache } from "./ttl-cache.ts";

function setup(max = 10) {
  const clock = { now: 0 };
  let loads = 0;
  const cache = new TtlCache<number>(1000, max, () => clock.now);
  return { clock, cache, load: async () => ++loads };
}

test("keeps a value until it expires", async () => {
  const { clock, cache, load } = setup();
  assert.equal(await cache.get("a", load), 1);
  clock.now = 999;
  assert.equal(await cache.get("a", load), 1);
  clock.now = 1000;
  assert.equal(await cache.get("a", load), 2);
});

test("concurrent callers share one load", async () => {
  const { cache, load } = setup();
  assert.deepEqual(await Promise.all([cache.get("a", load), cache.get("a", load)]), [1, 1]);
});

test("does not keep a failure", async () => {
  const { cache, load } = setup();
  await assert.rejects(cache.get("a", () => Promise.reject(new Error("down"))));
  assert.equal(await cache.get("a", load), 1);
});

test("clear drops everything, loads under way included", async () => {
  const { cache, load } = setup();
  let finish = (_: number) => {};
  const pending = cache.get("a", () => new Promise<number>((resolve) => (finish = resolve)));
  cache.clear();
  finish(42);
  assert.equal(await pending, 42);
  assert.equal(await cache.get("a", load), 1);
});

test("drops the least recently used entry past the maximum", async () => {
  const { cache, load } = setup(2);
  await cache.get("a", load);
  await cache.get("b", load);
  await cache.get("a", load);
  await cache.get("c", load);
  assert.equal(await cache.get("a", load), 1);
  assert.equal(await cache.get("b", load), 4);
});
