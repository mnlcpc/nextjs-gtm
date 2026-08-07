import assert from "node:assert/strict";
import { test } from "node:test";
import { decide } from "../src/core/decide";
import { defineConsentPolicy } from "../src/core/policy";
import {
  ADS_OPT_IN_ONLY,
  DEFAULT_DENY_ADS_IN,
  DEFAULT_DENY_IN,
  US_HEALTH_OPT_IN,
} from "../src/core/regions";

/**
 * The invariant: a region we deny by default must also be a region we ask in.
 * Denied with no banner is denied with no way out — worse than either choice
 * made deliberately. The README used to tell people to break this.
 */

function capture(run: () => void): string[] {
  const lines: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => void lines.push(args.join(" "));
  try {
    run();
  } finally {
    console.warn = original;
  }
  return lines;
}

test("every deny region prompts, with the shipped lists", () => {
  const policy = defineConsentPolicy();
  for (const code of [...DEFAULT_DENY_IN, ...DEFAULT_DENY_ADS_IN]) {
    const d = decide(null, { regionCode: code, gpc: false }, policy);
    assert.equal(d.promptRequired, true, `${code} is denied by default and never asks`);
  }
});

test("widening denyIn widens promptIn, without the caller having to know", () => {
  const policy = defineConsentPolicy({
    denyIn: [...DEFAULT_DENY_IN, ...US_HEALTH_OPT_IN],
    otherwise: { marketing: false },
  });
  for (const code of US_HEALTH_OPT_IN) {
    const d = decide(null, { regionCode: code, gpc: false }, policy);
    assert.deepEqual(d.grants, { analytics: false, marketing: false, preferences: false });
    assert.equal(d.promptRequired, true, `${code} was denied with no banner`);
  }
  // And the derivation did not quietly drop the split-regime regions.
  for (const code of ADS_OPT_IN_ONLY) {
    assert.equal(decide(null, { regionCode: code, gpc: false }, policy).promptRequired, true);
  }
});

test("an explicit promptIn is respected, not silently widened", () => {
  let policy!: ReturnType<typeof defineConsentPolicy>;
  capture(() => {
    policy = defineConsentPolicy({ denyIn: ["IT", "FR"], denyAdsIn: [], promptIn: ["IT"] });
  });
  assert.deepEqual([...policy.promptIn], ["IT"]);
});

test("...but the gap is reported at construction, in dev", () => {
  const warnings = capture(() =>
    defineConsentPolicy({ denyIn: ["IT", "FR"], denyAdsIn: ["CH"], promptIn: ["IT"] }),
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /FR/);
  assert.match(warnings[0], /CH/);
  assert.doesNotMatch(warnings[0], /IT,|, IT|: IT\b/);
});

test("coverage uses region matching, not string membership", () => {
  // "US" covers "US-WA": a country-level prompt reaches its subdivisions.
  const covered = capture(() =>
    defineConsentPolicy({ denyIn: ["US-WA"], denyAdsIn: [], promptIn: ["US"] }),
  );
  assert.deepEqual(covered, [], 'promptIn ["US"] does cover denyIn ["US-WA"]');

  // The reverse does not hold, and should not: knowing only "US" does not put
  // the visitor in California.
  const notCovered = capture(() =>
    defineConsentPolicy({ denyIn: ["US"], denyAdsIn: [], promptIn: ["US-CA"] }),
  );
  assert.equal(notCovered.length, 1);
  assert.match(notCovered[0], /US/);
});

test("a visitor who lands in an uncovered deny region says so in warnings", () => {
  let policy!: ReturnType<typeof defineConsentPolicy>;
  capture(() => {
    policy = defineConsentPolicy({ denyIn: ["IT", "FR"], denyAdsIn: [], promptIn: ["IT"] });
  });

  const broken = decide(null, { regionCode: "FR", gpc: false }, policy);
  assert.equal(broken.promptRequired, false);
  assert.equal(broken.grants.analytics, false);
  assert.match(broken.warnings.join(" "), /FR is denied by default but is not in promptIn/);

  // The covered region stays quiet.
  assert.deepEqual(decide(null, { regionCode: "IT", gpc: false }, policy).warnings, []);
  // And so does a plain unregulated visitor: granted by policy, no banner, fine.
  const us = decide(null, { regionCode: "US", gpc: false }, policy);
  assert.equal(us.promptRequired, false);
  assert.deepEqual(us.warnings, []);
});
