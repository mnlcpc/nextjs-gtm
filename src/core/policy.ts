import { ALL_GRANTS } from "./google";
import {
  DEFAULT_DENY_ADS_IN,
  DEFAULT_DENY_IN,
  DEFAULT_PROMPT_IN,
} from "./regions";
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
    denyIn: input.denyIn ?? DEFAULT_DENY_IN,
    denyAdsIn: input.denyAdsIn ?? DEFAULT_DENY_ADS_IN,
    promptIn: input.promptIn ?? DEFAULT_PROMPT_IN,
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
    },
    legacyCookieName:
      input.legacyCookieName === undefined ? "user_consent" : input.legacyCookieName,
  };
}
