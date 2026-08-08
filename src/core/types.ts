/**
 * Core types. No React, no `window`, no "use client" — this module is safe to
 * import from middleware, Server Components, Client Components and tests alike.
 */

/** The categories a visitor can grant. `necessary` is not a category: it is never optional. */
export type ConsentCategory = "analytics" | "marketing" | "preferences";

/** What the visitor has granted, or what policy grants on their behalf. */
export type ConsentGrants = Record<ConsentCategory, boolean>;

/** How a stored decision was made. */
export type ConsentMethod = "accept-all" | "reject-all" | "custom";

/**
 * What we persist, in a first-party cookie.
 *
 * Written from the browser, and readable there — deliberately, because the head
 * script reads it to replay the choice before the container loads, which is
 * what keeps that script free of request data and therefore static. It follows
 * that the cookie is forgeable by anything already running on the page; see
 * `writeRecord()` for why that trade is acceptable. Treat a record as a claim
 * about what the visitor chose, not as a credential.
 */
export interface ConsentRecord {
  /** Policy version this record was captured under. Mismatch re-prompts. */
  v: number;
  grants: ConsentGrants;
  /** First time this visitor decided anything. Never rewritten. */
  firstAt: number;
  /** Last time they changed it. */
  updatedAt: number;
  method: ConsentMethod;
}

/**
 * Where the grants in a decision came from. `user` is the only one that means
 * a human chose; the others are the site deciding on their behalf.
 */
export type ConsentSource = "user" | "policy-default" | "gpc";

/** Whether a record exists for this visitor under the current policy version. */
export type ConsentStatus = "recorded" | "unset";

/** The visitor's location as far as we can tell, from request headers only. */
export interface ConsentGeo {
  /** ISO 3166-2 form: "IT", "US-CA". Null when no signal reached us. */
  code: string | null;
  source: "header" | "unknown";
}

/**
 * The single answer to "what may we do for this visitor". Computed by
 * `decide()`, identically on the server and in the browser.
 */
export interface ConsentDecision {
  grants: ConsentGrants;
  source: ConsentSource;
  status: ConsentStatus;
  /** Show the banner. False outside prompt regions and once a record exists. */
  promptRequired: boolean;
  geo: ConsentGeo;
  /** Non-fatal problems worth surfacing in dev: missing geo, stale record. */
  warnings: string[];
}

/** Cookie attributes for the consent record. */
export interface ConsentCookieOptions {
  name: string;
  maxAgeDays: number;
  sameSite: "lax" | "strict" | "none";
  secure: boolean;
  domain?: string;
  partitioned?: boolean;
}

/** Google-specific knobs. */
export interface GoogleOptions {
  /** Custom dataLayer name. Defaults to "dataLayer". */
  dataLayerName: string;
  /** Redact ad click identifiers while ad_storage is denied. */
  adsDataRedaction: boolean;
  /** Pass click/session ids through URL params while storage is denied. */
  urlPassthrough: boolean;
  /**
   * Milliseconds to hold tags waiting for a `consent update`. Only meaningful
   * when the update is emitted asynchronously — with a server-rendered update
   * the state is already final, so this is pure added latency. Off by default.
   */
  waitForUpdate?: number;
  /**
   * Data layer event pushed when the visitor records a choice, so container tags
   * can fire at that moment. `false` to push nothing.
   *
   * It exists because a tag gated on "Require additional consent" is evaluated
   * when its trigger fires and never again: on a first session an All Pages tag
   * is blocked before the banner is touched, and granting afterwards does not
   * bring it back. This event is the trigger for that second chance. It fires
   * only on an actual save — never on the replay of a stored record — so a
   * returning visitor cannot double-fire anything.
   */
  consentUpdatedEvent: string | false;
}

/**
 * The whole configuration, built once by `defineConsentPolicy()` and shared by
 * middleware, the head script, the provider and the banner.
 */
export interface ConsentPolicy {
  /** Bump to invalidate every stored record and re-prompt. */
  version: number;
  cookie: ConsentCookieOptions;
  /**
   * Regions where Google's consent defaults are denied, as ISO 3166-2 codes.
   * This is what actually gates tags — Google resolves the visitor's region
   * from their IP, independently of anything we detect.
   */
  denyIn: readonly string[];
  /**
   * Regions where advertising is denied by default but analytics is granted.
   * Split regimes: the regulator accepts an interest-balancing basis for
   * audience measurement but requires opt-in for personalised advertising.
   */
  denyAdsIn: readonly string[];
  /**
   * Regions where we show the banner. Everything in `denyIn` and `denyAdsIn`
   * must be here too. Opt-out regimes belong in neither: no banner is required,
   * only that a GPC signal is honoured.
   */
  promptIn: readonly string[];
  /** What visitors outside `promptIn` get when they have no record. */
  otherwise: ConsentGrants;
  /** Categories a Global Privacy Control signal switches off. */
  honorGPC: readonly ConsentCategory[];
  google: GoogleOptions;
  /** v1 cookie to migrate from on first read, or null to ignore it. */
  legacyCookieName: string | null;
}

/** Consent Mode v2 parameter names, as Google spells them. */
export type GoogleConsentParams = Record<
  | "ad_storage"
  | "ad_user_data"
  | "ad_personalization"
  | "analytics_storage"
  | "functionality_storage"
  | "personalization_storage"
  | "security_storage",
  "granted" | "denied"
>;
