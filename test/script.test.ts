import assert from "node:assert/strict";
import { test } from "node:test";
import vm from "node:vm";
import { defineConsentPolicy } from "../src/core/policy";
import { buildConsentScript } from "../src/core/script";

/**
 * Runs the generated script in a sandbox with just enough DOM to survive, and
 * returns what it queued. Asserting on the queue rather than on the string is
 * the point: the queue is what gtm.js actually reads.
 */
function run(src: string, opts: { cookie?: string; gpc?: boolean } = {}) {
  const scriptEl: Record<string, unknown> = {};
  const inserted: Record<string, unknown>[] = [];
  const sandbox: Record<string, unknown> = {};
  sandbox.window = sandbox;
  sandbox.navigator =
    opts.gpc === undefined ? {} : { globalPrivacyControl: opts.gpc };
  sandbox.document = {
    cookie: opts.cookie ?? "",
    getElementsByTagName: () => [
      { parentNode: { insertBefore: (j: Record<string, unknown>) => inserted.push(j) } },
    ],
    createElement: () => scriptEl,
    querySelector: () => null,
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  const layer = (sandbox as { dataLayer: unknown[] }).dataLayer;
  return { layer, inserted, scriptEl };
}

/** Pull out the gtag commands, which arrive as `arguments` objects. */
function commands(layer: unknown[]) {
  return layer
    .filter((item) => Object.prototype.toString.call(item) === "[object Arguments]")
    .map((item) => Array.from(item as ArrayLike<unknown>));
}

function consentCommands(layer: unknown[], kind: "default" | "update") {
  return commands(layer)
    .filter((c) => c[0] === "consent" && c[1] === kind)
    .map((c) => c[2] as Record<string, unknown>);
}

const policy = defineConsentPolicy();
const cookieFor = (grants: Record<string, boolean>, v = 1) =>
  `consent=${encodeURIComponent(JSON.stringify({ v, grants, firstAt: 1, updatedAt: 1, method: "custom" }))}`;

test("the shim pushes an arguments object, which is the only thing gtm.js accepts", () => {
  const { layer } = run(buildConsentScript({ gtmId: "GTM-ABC123", policy }));
  const gtagItems = layer.filter(
    (i) => Object.prototype.toString.call(i) === "[object Arguments]",
  );
  assert.ok(gtagItems.length > 0, "no gtag commands reached the layer at all");
  for (const item of gtagItems) {
    assert.notEqual(Array.isArray(item), true, "an Array would be silently discarded");
  }
});

test("the restrictive region default comes first, so a no-geo container fails closed", () => {
  const { layer } = run(buildConsentScript({ gtmId: "GTM-ABC123", policy }));
  const defaults = consentCommands(layer, "default");
  assert.equal(defaults.length, 3);
  assert.equal(defaults[0].ad_storage, "denied");
  assert.equal(defaults[0].analytics_storage, "denied");
  assert.ok((defaults[0].region as string[]).includes("IT"));
  assert.ok((defaults[0].region as string[]).includes("NO"));
  assert.equal(defaults[1].ad_storage, "denied");
  assert.equal(defaults[1].analytics_storage, "granted", "the CH/BR split");
  assert.equal(defaults[2].region, undefined, "the unscoped fallback carries no region");
  assert.equal(defaults[2].ad_storage, "granted");
});

test("no region code is a group name — 'EU', 'EEA' and 'UK' match nothing in gtm.js", () => {
  const { layer } = run(buildConsentScript({ gtmId: "GTM-ABC123", policy }));
  for (const d of consentCommands(layer, "default")) {
    for (const r of (d.region as string[] | undefined) ?? []) {
      assert.ok(!["EU", "EEA", "UK"].includes(r), `${r} matches nothing`);
    }
  }
});

test("with no cookie, nothing is updated — the defaults stand", () => {
  const { layer } = run(buildConsentScript({ gtmId: "GTM-ABC123", policy }));
  assert.equal(consentCommands(layer, "update").length, 0);
});

test("a stored choice is replayed before the container loads", () => {
  const src = buildConsentScript({ gtmId: "GTM-ABC123", policy });
  const { layer } = run(src, {
    cookie: cookieFor({ analytics: true, marketing: true, preferences: false }),
  });
  const updates = consentCommands(layer, "update");
  assert.equal(updates.length, 1);
  assert.equal(updates[0].ad_storage, "granted");
  assert.equal(updates[0].analytics_storage, "granted");
  assert.equal(updates[0].functionality_storage, "denied");

  // Ordering is the whole reason this lives in one inline script.
  const all = commands(layer);
  const lastUpdate = all.findLastIndex((c) => c[1] === "update");
  const gtmStart = layer.findIndex(
    (i) => typeof i === "object" && i !== null && "gtm.start" in (i as object),
  );
  assert.ok(lastUpdate >= 0 && gtmStart >= 0);
  assert.ok(lastUpdate < gtmStart, "the update must be queued before the gtm.js event");
});

test("a v1 cookie is migrated verbatim, so nobody who already decided is re-asked", () => {
  const legacy = `user_consent=${encodeURIComponent(
    JSON.stringify({ necessary: true, analytics: false, marketing: false, preferences: false, timestamp: 1 }),
  )}`;
  const { layer } = run(buildConsentScript({ gtmId: "GTM-ABC123", policy }), { cookie: legacy });
  const updates = consentCommands(layer, "update");
  assert.equal(updates.length, 1, "a v1 reject-all must still be honoured");
  assert.equal(updates[0].analytics_storage, "denied");
  assert.equal(updates[0].ad_storage, "denied");
});

test("bumping the policy version stops replaying both cookie shapes", () => {
  const bumped = defineConsentPolicy({ version: 2 });
  const src = buildConsentScript({ gtmId: "GTM-ABC123", policy: bumped });
  assert.ok(!src.includes("user_consent"), "the v1 lookup is not even emitted past v1");
  const { layer } = run(src, {
    cookie: cookieFor({ analytics: true, marketing: true, preferences: true }, 1),
  });
  assert.equal(consentCommands(layer, "update").length, 0);
});

test("GPC denies ads when there is no stored choice, and defers to one when there is", () => {
  const src = buildConsentScript({ gtmId: "GTM-ABC123", policy });
  const withoutRecord = run(src, { gpc: true });
  const u = consentCommands(withoutRecord.layer, "update");
  assert.equal(u.length, 1);
  assert.equal(u[0].ad_storage, "denied");
  assert.equal(u[0].analytics_storage, undefined, "GPC is about sale, not measurement");

  const withRecord = run(src, {
    gpc: true,
    cookie: cookieFor({ analytics: true, marketing: true, preferences: true }),
  });
  assert.equal(consentCommands(withRecord.layer, "update")[0].ad_storage, "granted");
});

test("a corrupt cookie is ignored rather than throwing and taking the container with it", () => {
  const { layer, inserted } = run(buildConsentScript({ gtmId: "GTM-ABC123", policy }), {
    cookie: "consent=%7Bnot-json",
  });
  assert.equal(consentCommands(layer, "update").length, 0);
  assert.equal(inserted.length, 1, "the container still loads");
});

test("the container gets gtm.start, async, and &l= only when the layer is renamed", () => {
  const plain = run(buildConsentScript({ gtmId: "GTM-ABC123", policy }));
  assert.equal(plain.scriptEl.async, true);
  assert.equal(plain.scriptEl.src, "https://www.googletagmanager.com/gtm.js?id=GTM-ABC123");
  assert.ok(
    plain.layer.some((i) => typeof i === "object" && i !== null && "gtm.start" in (i as object)),
    "without the gtm.js event the default All Pages trigger never fires",
  );

  const renamed = defineConsentPolicy({ google: { dataLayerName: "myLayer" } });
  const r = run(buildConsentScript({ gtmId: "GTM-ABC123", policy: renamed }));
  assert.equal(r.scriptEl.src, "https://www.googletagmanager.com/gtm.js?id=GTM-ABC123&l=myLayer");
});

test("GTM environment parameters land on the container URL", () => {
  const { scriptEl } = run(
    buildConsentScript({ gtmId: "GTM-ABC123", policy, auth: "abc123", preview: "env-4" }),
  );
  assert.equal(
    scriptEl.src,
    "https://www.googletagmanager.com/gtm.js?id=GTM-ABC123&gtm_auth=abc123&gtm_preview=env-4&gtm_cookies_win=x",
  );
});

test("injected values are validated rather than interpolated blindly", () => {
  assert.throws(() => buildConsentScript({ gtmId: "GTM-A'};alert(1);//", policy }));
  assert.throws(() =>
    buildConsentScript({ policy: defineConsentPolicy({ google: { dataLayerName: "a;alert(1)" } }) }),
  );
  assert.throws(() =>
    buildConsentScript({ policy: defineConsentPolicy({ cookie: { name: "a=b; x" } }) }),
  );
});

test("omitting gtmId emits the consent setup with no container", () => {
  const { layer, inserted } = run(buildConsentScript({ policy }));
  assert.equal(consentCommands(layer, "default").length, 3);
  assert.equal(inserted.length, 0);
});
