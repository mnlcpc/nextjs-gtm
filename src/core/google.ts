import type { ConsentGrants, GoogleConsentParams } from "./types";

/**
 * Our categories mapped onto Consent Mode v2 parameters.
 *
 * `security_storage` is always granted: it covers authentication and fraud
 * prevention, which is not something a visitor opts into.
 */
export function toGoogleConsent(grants: ConsentGrants): GoogleConsentParams {
  const marketing = grants.marketing ? "granted" : "denied";
  const analytics = grants.analytics ? "granted" : "denied";
  const preferences = grants.preferences ? "granted" : "denied";
  return {
    ad_storage: marketing,
    ad_user_data: marketing,
    ad_personalization: marketing,
    analytics_storage: analytics,
    functionality_storage: preferences,
    personalization_storage: preferences,
    security_storage: "granted",
  };
}

/** Every category off. What a visitor in a prompt region starts with. */
export const NO_GRANTS: ConsentGrants = {
  analytics: false,
  marketing: false,
  preferences: false,
};

/** Every category on. */
export const ALL_GRANTS: ConsentGrants = {
  analytics: true,
  marketing: true,
  preferences: true,
};
