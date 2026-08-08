/**
 * @ourfires/nextjs-gtm
 *
 * Google Tag Manager for Next.js with real Google Consent Mode v2:
 * region-scoped defaults, a consent decision resolved on the server before
 * paint, and grants that are derived rather than stored where consent is not
 * required.
 *
 * Three entry points, and the split is load-bearing:
 *   .        this one — client components and the hook. Each module below
 *            carries its own "use client"; the bundle gets one from tsup.
 *   /server  ConsentScript, resolveConsent, consentProxy.
 *   /core    the policy, the region lists, the pure resolver. No directive, no
 *            React, no `window` — this is what a shared `lib/consent.ts`
 *            imports, so building a policy never drags the client tree into a
 *            Server Component's module graph.
 */

export { ConsentProvider, type ConsentProviderProps } from "./client/provider";
export { getConsentStore, type ConsentStoreClient } from "./client/store";
export { useConsent } from "./client/use-consent";
export { ConsentGate, type ConsentGateProps } from "./client/gate";
export { type ConsentContextValue } from "./client/context";
export { ConsentBanner, type ConsentBannerProps } from "./banner/consent-banner";
export type { BannerConfig, Translations, ThemeColors } from "./banner/types";

export { defineConsentPolicy, type ConsentPolicyInput } from "./core/policy";
export type {
  ConsentCategory,
  ConsentGrants,
  ConsentDecision,
  ConsentPolicy,
  ConsentRecord,
  ConsentSource,
  ConsentStatus,
} from "./core/types";
