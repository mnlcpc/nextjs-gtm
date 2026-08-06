import assert from "node:assert/strict";
import { test } from "node:test";
import { pushGtag } from "../src/client/dom";

test("pushGtag queues a real arguments object, not an array", () => {
  const g = globalThis as unknown as Record<string, unknown>;
  g.window = g;
  (g as { dataLayer?: unknown[] }).dataLayer = [];

  pushGtag("dataLayer", "consent", "update", { ad_storage: "granted" });

  const layer = (g as { dataLayer: unknown[] }).dataLayer;
  assert.equal(layer.length, 1);
  const item = layer[0];
  assert.equal(
    Object.prototype.toString.call(item),
    "[object Arguments]",
    "gtm.js discards anything that is not [object Arguments]",
  );
  assert.deepEqual(Array.from(item as ArrayLike<unknown>), [
    "consent",
    "update",
    { ad_storage: "granted" },
  ]);
});
