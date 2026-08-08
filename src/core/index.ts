/**
 * @ourfires/nextjs-gtm/core
 *
 * Pure logic and data. No React, no `window`, no "use client" — import this
 * from anywhere: a shared `lib/consent.ts`, a Server Component, the proxy, a
 * test. This is where you build the policy that everything else reads.
 */

export { defineConsentPolicy, type ConsentPolicyInput } from "./policy";
export { decide, policyDefaultGrants, type ConsentContext } from "./decide";
export {
  readRecord,
  parseRecord,
  parseLegacyRecord,
  serializeRecord,
  nextRecord,
} from "./record";
export { toGoogleConsent, ALL_GRANTS, NO_GRANTS } from "./google";
export { buildConsentScript, type ConsentScriptOptions } from "./script";
export { buildSeedScript, readSeed, SEED_GLOBAL, type SeedRegistry } from "./seed";
export { composeRegionCode, matchesRegion, normalizeRegionCode } from "./region";
export {
  EEA_UK,
  EU_TERRITORIES,
  UK_ADJACENT,
  OPT_IN_ELSEWHERE,
  ADS_OPT_IN_ONLY,
  GPC_STATES,
  US_HEALTH_OPT_IN,
  NOT_DENIED_BY_DEFAULT,
  DEFAULT_DENY_IN,
  DEFAULT_DENY_ADS_IN,
  DEFAULT_PROMPT_IN,
} from "./regions";
export type {
  ConsentCategory,
  ConsentGrants,
  ConsentMethod,
  ConsentRecord,
  ConsentSource,
  ConsentStatus,
  ConsentGeo,
  ConsentDecision,
  ConsentCookieOptions,
  GoogleOptions,
  ConsentPolicy,
  GoogleConsentParams,
} from "./types";
