/**
 * @ourfires/nextjs-gtm/server
 *
 * Server-only: the head script, the request-time resolver, and the proxy.
 * Safe to import from Server Components, `proxy.ts` and `middleware.ts`.
 */

export { ConsentScript, type ConsentScriptProps } from "./server/consent-script";
export { ConsentSeed, type ConsentSeedProps } from "./server/consent-seed";
export { resolveConsent } from "./server/resolve";
export { consentProxy, type ConsentProxyOptions } from "./server/proxy";
export {
  readRequestRegion,
  readRequestGPC,
  REGION_HEADER,
  GPC_HEADER,
} from "./server/geo";

export { defineConsentPolicy, type ConsentPolicyInput } from "./core/policy";
export { decide, policyDefaultGrants } from "./core/decide";
export { buildConsentScript } from "./core/script";
export type {
  ConsentCategory,
  ConsentDecision,
  ConsentGrants,
  ConsentPolicy,
  ConsentRecord,
} from "./core/types";
