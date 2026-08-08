import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { buildSeedScript } from "../src/core/seed";
import { defineConsentPolicy } from "../src/core/policy";
import { decide } from "../src/core/decide";
import { __resetConsentStores, getConsentStore } from "../src/client/store";
import type { ConsentDecision } from "../src/core/types";

const policy = defineConsentPolicy();

/**
 * Just enough browser for the store to run in.
 *
 * `document.cookie` is a real accessor over a jar, not a plain string: a browser
 * updates one cookie per assignment and honours `Max-Age=0` as a delete. A
 * string would let the last write erase every earlier one, which would have hid
 * whether the record was actually stored.
 */
function browser(initial = ""): Record<string, unknown> {
  const g = globalThis as unknown as Record<string, unknown>;
  const jar = new Map<string, string>();
  for (const pair of initial ? initial.split("; ") : []) {
    const eq = pair.indexOf("=");
    jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  g.window = g;
  // navigator is left alone: Node defines it as a getter, and its
  // globalPrivacyControl is undefined, which is the state these tests want.
  g.document = {
    get cookie() {
      return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    },
    set cookie(value: string) {
      const [pair, ...attributes] = value.split(";").map((part) => part.trim());
      const eq = pair.indexOf("=");
      const name = pair.slice(0, eq);
      const maxAge = attributes.find((a) => /^Max-Age=/i.test(a));
      if (maxAge && Number(maxAge.slice("Max-Age=".length)) === 0) jar.delete(name);
      else jar.set(name, pair.slice(eq + 1));
    },
  };
  (g as { dataLayer?: unknown[] }).dataLayer = [];
  delete (g as Record<string, unknown>).__ourfiresConsent;
  return g;
}

function plant(decision: ConsentDecision): void {
  // Exactly what <ConsentSeed> emits, run the way a browser would run it.
  new Function(buildSeedScript(policy.cookie.name, decision))();
}

const serverDecision = (region: string): ConsentDecision =>
  decide(null, { regionCode: region, gpc: false }, policy);

beforeEach(() => {
  __resetConsentStores();
  browser();
});

test("with <ConsentSeed> the first read is already the server's answer", () => {
  plant(serverDecision("US"));
  const store = getConsentStore(policy);

  // This is the module-scope SDK case: one synchronous read, no subscription.
  const d = store.get();
  assert.equal(d.grants.analytics, true, "a US visitor must not read as denied");
  assert.equal(d.geo.code, "US");
  assert.deepEqual(d.warnings, [], "nothing provisional to warn about");
});

test("without it the store fails safe, says so, and is corrected on seed", () => {
  const store = getConsentStore(policy);

  const first = store.get();
  assert.deepEqual(first.grants, { analytics: false, marketing: false, preferences: false });
  assert.equal(first.geo.source, "unknown");
  assert.match(first.warnings.join(" "), /No <ConsentSeed> found/);

  const seen: ConsentDecision[] = [];
  store.subscribe((d) => seen.push(d));

  store.seed(serverDecision("US"));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].grants.analytics, true);
  assert.equal(store.get().grants.analytics, true);

  // Idempotent: a second seed does not re-notify or overwrite a live decision.
  store.seed(serverDecision("IT"));
  assert.equal(seen.length, 1);
  assert.equal(store.get().grants.analytics, true);
});

test("the correction only ever moves denied -> granted, never the reverse", () => {
  const store = getConsentStore(policy);
  const before = store.get();
  store.seed(serverDecision("IT"));
  const after = store.get();
  for (const key of ["analytics", "marketing", "preferences"] as const) {
    assert.ok(
      !(before.grants[key] === true && after.grants[key] === false),
      `${key} went from granted to denied, which a consumer cannot undo`,
    );
  }
});

test("one store per cookie name, so the state cannot fork", () => {
  assert.equal(getConsentStore(policy), getConsentStore(policy));
  assert.equal(getConsentStore(defineConsentPolicy()), getConsentStore(policy));
  const other = getConsentStore(defineConsentPolicy({ cookie: { name: "other" } }));
  assert.notEqual(other, getConsentStore(policy));
});

test("get() on the server returns the fail-safe instead of throwing", () => {
  const g = globalThis as unknown as Record<string, unknown>;
  delete g.window;
  delete g.document;
  __resetConsentStores();

  const store = getConsentStore(policy);
  const d = store.get();
  assert.deepEqual(d.grants, { analytics: false, marketing: false, preferences: false });
  assert.equal(d.promptRequired, true);
});

test("a save notifies the store — one state, not two", () => {
  plant(serverDecision("IT"));
  const store = getConsentStore(policy);
  const seen: ConsentDecision[] = [];
  store.subscribe((d) => seen.push(d));

  store.acceptAll();

  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].grants, { analytics: true, marketing: true, preferences: true });
  assert.equal(seen[0].source, "user");
  assert.equal(seen[0].status, "recorded");
  assert.equal(seen[0].promptRequired, false);
  assert.equal(store.get(), seen[0]);
  const jar = (globalThis as unknown as { document: { cookie: string } }).document.cookie;
  assert.match(jar, /consent=/, "the record must actually be stored");
  assert.doesNotMatch(jar, /user_consent=/, "and the v1 cookie cleared");
});

test("consent_updated is a plain object event, not a gtag command", () => {
  plant(serverDecision("IT"));
  const store = getConsentStore(policy);
  store.acceptAll();

  const layer = (globalThis as unknown as { dataLayer: unknown[] }).dataLayer;
  const events = layer.filter(
    (i) => typeof i === "object" && i !== null && "event" in (i as object),
  ) as Record<string, unknown>[];

  assert.equal(events.length, 1);
  assert.equal(events[0].event, "consent_updated");
  assert.deepEqual(events[0].grants, { analytics: true, marketing: true, preferences: true });
  assert.equal(events[0].method, "accept-all");
  assert.notEqual(
    Object.prototype.toString.call(events[0]),
    "[object Arguments]",
    "an arguments object would be read as a gtag command, not an event",
  );

  // And the real consent update went out too, in the arguments form.
  const commands = layer.filter(
    (i) => Object.prototype.toString.call(i) === "[object Arguments]",
  );
  assert.equal(commands.length, 1);
  assert.deepEqual(Array.from(commands[0] as ArrayLike<unknown>).slice(0, 2), [
    "consent",
    "update",
  ]);
});

test("nothing is pushed when there is no save — seeding and reopening are not choices", () => {
  const store = getConsentStore(policy);
  store.seed(serverDecision("IT"));
  store.reopen();
  assert.deepEqual((globalThis as unknown as { dataLayer: unknown[] }).dataLayer, []);
});

test("consentUpdatedEvent can be turned off, and renamed", () => {
  const off = defineConsentPolicy({ cookie: { name: "off" }, google: { consentUpdatedEvent: false } });
  getConsentStore(off).acceptAll();
  const layer = () => (globalThis as unknown as { dataLayer: unknown[] }).dataLayer;
  assert.equal(
    layer().filter((i) => typeof i === "object" && i !== null && "event" in (i as object)).length,
    0,
  );

  const named = defineConsentPolicy({ cookie: { name: "named" }, google: { consentUpdatedEvent: "oc_consent" } });
  getConsentStore(named).rejectAll();
  const events = layer().filter(
    (i) => typeof i === "object" && i !== null && "event" in (i as object),
  ) as Record<string, unknown>[];
  assert.equal(events.length, 1);
  assert.equal(events[0].event, "oc_consent");
  assert.equal(events[0].method, "reject-all");
});

test("reopen() shows the banner again without touching the record", () => {
  plant(serverDecision("US"));
  const store = getConsentStore(policy);
  assert.equal(store.get().promptRequired, false);

  const seen: ConsentDecision[] = [];
  store.subscribe((d) => seen.push(d));
  store.reopen();

  assert.equal(seen.length, 1);
  assert.equal(seen[0].promptRequired, true);
  assert.equal(seen[0].status, "unset", "the stored record is untouched");
  store.reopen();
  assert.equal(seen.length, 1, "already open, nothing to notify");
});

test("unsubscribe stops delivery", () => {
  plant(serverDecision("IT"));
  const store = getConsentStore(policy);
  let calls = 0;
  const off = store.subscribe(() => calls++);
  store.acceptAll();
  off();
  store.rejectAll();
  assert.equal(calls, 1);
});
