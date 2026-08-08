import { ALL_GRANTS } from "./google";
import { matchesRegion } from "./region";
import { DEFAULT_DENY_ADS_IN, DEFAULT_DENY_IN } from "./regions";
import type { ConsentCategory, ConsentGrants, ConsentPolicy } from "./types";

/** Everything optional. Whatever you leave out gets the shipped default. */
export interface ConsentPolicyInput {
  version?: number;
  cookie?: Partial<ConsentPolicy["cookie"]>;
  denyIn?: readonly string[];
  denyAdsIn?: readonly string[];
  promptIn?: readonly string[];
  otherwise?: Partial<ConsentGrants>;
  honorGPC?: readonly ConsentCategory[];
  google?: Partial<ConsentPolicy["google"]>;
  legacyCookieName?: string | null;
}

/**
 * Build the policy once, export it, and pass the same object to the proxy, the
 * head script, the provider and the banner. Everything downstream reads its
 * rules from here, so there is exactly one place to change them.
 */
export function defineConsentPolicy(input: ConsentPolicyInput = {}): ConsentPolicy {
  const denyIn = input.denyIn ?? DEFAULT_DENY_IN;
  const denyAdsIn = input.denyAdsIn ?? DEFAULT_DENY_ADS_IN;

  // Derived, not defaulted. A deny region that does not prompt is denied with no
  // way to change it — "a permanently broken tag, not a compliance posture", as
  // regions.ts puts it. Widening denyIn has to widen promptIn with it, and if
  // that only happened when the reader remembered, it would not happen.
  const promptIn = input.promptIn ?? [...denyIn, ...denyAdsIn];

  if (input.promptIn) warnUncoveredDenyRegions(denyIn, denyAdsIn, input.promptIn);

  return {
    version: input.version ?? 1,
    cookie: {
      name: input.cookie?.name ?? "consent",
      maxAgeDays: input.cookie?.maxAgeDays ?? 365,
      sameSite: input.cookie?.sameSite ?? "lax",
      secure: input.cookie?.secure ?? true,
      domain: input.cookie?.domain,
      partitioned: input.cookie?.partitioned,
    },
    denyIn,
    denyAdsIn,
    promptIn,
    otherwise: { ...ALL_GRANTS, ...input.otherwise },
    // Marketing only. These are "sale"/"sharing" and targeted-advertising
    // statutes; denying first-party analytics on a GPC signal is a common
    // over-correction that no US state actually asks for.
    honorGPC: input.honorGPC ?? ["marketing"],
    google: {
      dataLayerName: input.google?.dataLayerName ?? "dataLayer",
      adsDataRedaction: input.google?.adsDataRedaction ?? true,
      urlPassthrough: input.google?.urlPassthrough ?? true,
      // Off by default on purpose: the stored choice is replayed synchronously
      // in the same inline script, so there is nothing to wait for. Setting it
      // would mark every consent type "quiet" and hold consent-aware tags for
      // the full duration on every visit that has no stored choice.
      waitForUpdate: input.google?.waitForUpdate,
      consentUpdatedEvent:
        input.google?.consentUpdatedEvent === undefined
          ? "consent_updated"
          : input.google.consentUpdatedEvent,
    },
    legacyCookieName:
      input.legacyCookieName === undefined ? "user_consent" : input.legacyCookieName,
  };
}

/**
 * An explicit `promptIn` is never silently widened — it is the caller's stated
 * intent. It is checked instead, and only in development.
 *
 * Coverage is `matchesRegion`, not set membership: `denyIn: ["US-WA"]` IS
 * covered by `promptIn: ["US"]`, and a textual comparison would call that a
 * violation. The asymmetry runs the right way too — a country-level deny is NOT
 * covered by a subdivision-level prompt, because it is not.
 */
function warnUncoveredDenyRegions(
  denyIn: readonly string[],
  denyAdsIn: readonly string[],
  promptIn: readonly string[],
): void {
  if (typeof process !== "undefined" && process.env.NODE_ENV === "production") return;

  const uncovered = [...denyIn, ...denyAdsIn].filter(
    (code) => !matchesRegion(code, promptIn),
  );
  if (uncovered.length === 0) return;

  console.warn(
    `[@ourfires/nextjs-gtm] ${uncovered.length} region(s) are denied by default but ` +
      `absent from promptIn: ${uncovered.join(", ")}. Visitors there get every category ` +
      `denied and no banner, so they can never change it. Add them to promptIn, or omit ` +
      `promptIn entirely to have it derived from denyIn and denyAdsIn.`,
  );
}
