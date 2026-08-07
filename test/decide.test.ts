import assert from "node:assert/strict";
import { test } from "node:test";
import { decide } from "../src/core/decide";
import { defineConsentPolicy } from "../src/core/policy";
import type { ConsentRecord } from "../src/core/types";

const policy = defineConsentPolicy();

const recorded = (grants: Partial<ConsentRecord["grants"]>, v = 1): ConsentRecord => ({
  v,
  grants: { analytics: false, marketing: false, preferences: false, ...grants },
  firstAt: 1,
  updatedAt: 1,
  method: "custom",
});

test("the bug this rewrite exists for: a US visitor with no record is granted", () => {
  const d = decide(null, { regionCode: "US", gpc: false }, policy);
  assert.equal(d.grants.marketing, true, "a Meta tag gated on marketing must fire in the US");
  assert.equal(d.grants.analytics, true);
  assert.equal(d.source, "policy-default");
  assert.equal(d.status, "unset");
  assert.equal(d.promptRequired, false);
});

test("the grant is derived, not sticky: the same browser in Italy is denied again", () => {
  const us = decide(null, { regionCode: "US", gpc: false }, policy);
  const it = decide(null, { regionCode: "IT", gpc: false }, policy);
  assert.equal(us.grants.marketing, true);
  assert.equal(it.grants.marketing, false);
  assert.equal(it.promptRequired, true, "and the banner comes back");
});

test("no geo signal fails safe to a prompt region, and says so", () => {
  const d = decide(null, { regionCode: null, gpc: false }, policy);
  assert.deepEqual(d.grants, { analytics: false, marketing: false, preferences: false });
  assert.equal(d.promptRequired, true);
  assert.equal(d.geo.source, "unknown");
  assert.equal(d.warnings.length, 1);
});

test("Norway, Iceland and Liechtenstein are EEA — v1 shipped without them", () => {
  for (const code of ["NO", "IS", "LI"]) {
    const d = decide(null, { regionCode: code, gpc: false }, policy);
    assert.equal(d.grants.analytics, false, `${code} must be denied by default`);
    assert.equal(d.promptRequired, true, `${code} must prompt`);
  }
});

test("a country entry covers its subdivisions, a subdivision entry does not cover the country", () => {
  assert.equal(decide(null, { regionCode: "IT-25", gpc: false }, policy).grants.analytics, false);
  // CA-QC is opt-in; federal Canada is not. Knowing only "CA" must not deny.
  assert.equal(decide(null, { regionCode: "CA-QC", gpc: false }, policy).grants.marketing, false);
  assert.equal(decide(null, { regionCode: "CA", gpc: false }, policy).grants.marketing, true);
});

test("split regimes: Switzerland and Brazil get analytics but not ads", () => {
  for (const code of ["CH", "BR"]) {
    const d = decide(null, { regionCode: code, gpc: false }, policy);
    assert.equal(d.grants.analytics, true, `${code} analytics rides legitimate interest`);
    assert.equal(d.grants.marketing, false, `${code} ads need opt-in`);
    assert.equal(d.promptRequired, true, "and they still need a banner for the ads half");
  }
});

test("GPC denies marketing but not analytics, and only where there is no record", () => {
  const d = decide(null, { regionCode: "US-CA", gpc: true }, policy);
  assert.equal(d.grants.marketing, false);
  assert.equal(d.grants.analytics, true, "these are sale/sharing statutes, not analytics ones");
  assert.equal(d.source, "gpc");

  const withRecord = decide(recorded({ marketing: true }), { regionCode: "US-CA", gpc: true }, policy);
  assert.equal(withRecord.grants.marketing, true, "an explicit later choice on this site wins");
  assert.equal(withRecord.source, "user");
});

test("opt-out US states are not denied by default — no banner is the statutory ask there", () => {
  const d = decide(null, { regionCode: "US-CA", gpc: false }, policy);
  assert.equal(d.grants.marketing, true);
  assert.equal(d.promptRequired, false, "no banner is the statutory ask there");
});

test("a record from an older policy version is not honoured, and re-prompts", () => {
  const bumped = defineConsentPolicy({ version: 2 });
  const d = decide(recorded({ analytics: true, marketing: true }), { regionCode: "IT", gpc: false }, bumped);
  assert.equal(d.grants.analytics, false);
  assert.equal(d.status, "unset");
  assert.equal(d.promptRequired, true);
  assert.match(d.warnings.join(" "), /re-prompting/);
});

test("a stored reject-all is honoured and never re-prompts", () => {
  const d = decide(recorded({}), { regionCode: "IT", gpc: false }, policy);
  assert.deepEqual(d.grants, { analytics: false, marketing: false, preferences: false });
  assert.equal(d.source, "user");
  assert.equal(d.promptRequired, false);
});
