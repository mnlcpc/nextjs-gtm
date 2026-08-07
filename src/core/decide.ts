import { matchesRegion } from "./region";
import type {
  ConsentDecision,
  ConsentGrants,
  ConsentPolicy,
  ConsentRecord,
} from "./types";

/** Nothing granted. Where a visitor in a deny region starts. */
const NONE: ConsentGrants = {
  analytics: false,
  marketing: false,
  preferences: false,
};

/** Everything we know about the request, other than the stored record. */
export interface ConsentContext {
  /** ISO 3166-2 code from request headers, or null when no signal arrived. */
  regionCode: string | null;
  /** The visitor sent Sec-GPC: 1. */
  gpc: boolean;
}

/**
 * What policy grants a visitor in this region who has decided nothing.
 *
 * Deliberately mirrors the three `consent default` commands the head script
 * emits, in the same order of restrictiveness, so the answer React gets and the
 * answer Google's tags get cannot drift apart.
 */
export function policyDefaultGrants(
  regionCode: string | null,
  policy: ConsentPolicy,
): ConsentGrants {
  // No geo signal: assume the strictest posture.
  if (regionCode === null) return { ...NONE };
  if (matchesRegion(regionCode, policy.denyIn)) return { ...NONE };
  if (matchesRegion(regionCode, policy.denyAdsIn)) {
    return { ...policy.otherwise, marketing: false };
  }
  return { ...policy.otherwise };
}

/**
 * The one place consent is resolved. Pure: same inputs, same answer, on the
 * server and in the browser. Server and client can therefore disagree about
 * inputs, but never about rules.
 *
 * The grants of a visitor outside every deny region are DERIVED here on every
 * read. They are never written to a cookie, so a visitor who later appears in a
 * regulated region simply stops being granted and gets the banner — there is no
 * stored consent nobody ever gave.
 */
export function decide(
  record: ConsentRecord | null,
  ctx: ConsentContext,
  policy: ConsentPolicy,
): ConsentDecision {
  const warnings: string[] = [];

  const geoResolved = ctx.regionCode !== null;
  if (!geoResolved) {
    warnings.push(
      "No geo signal on this request: treating the visitor as being in a prompt " +
        "region. Install consentProxy() so the banner is not shown to everyone.",
    );
  }

  // Fail safe: an unknown location prompts.
  const inPromptRegion = geoResolved
    ? matchesRegion(ctx.regionCode as string, policy.promptIn)
    : true;

  const geo = {
    code: ctx.regionCode,
    source: geoResolved ? ("header" as const) : ("unknown" as const),
  };

  // An explicit decision under the current policy wins over everything else,
  // including GPC: it is the visitor's own, later, choice on this site.
  if (record && record.v === policy.version) {
    return {
      grants: record.grants,
      source: "user",
      status: "recorded",
      promptRequired: false,
      geo,
      warnings,
    };
  }

  if (record) {
    warnings.push(
      `Stored record is policy v${record.v}, current policy is v${policy.version}: re-prompting.`,
    );
  }

  const base = policyDefaultGrants(ctx.regionCode, policy);

  // The visitor is somewhere we deny by default and never ask. They cannot
  // change it, and nothing else in the system will say so. Reported per-visitor
  // rather than per-policy, so it names the region actually reached rather than
  // every region that might be.
  if (
    ctx.regionCode !== null &&
    !inPromptRegion &&
    (matchesRegion(ctx.regionCode, policy.denyIn) ||
      matchesRegion(ctx.regionCode, policy.denyAdsIn))
  ) {
    warnings.push(
      `Region ${ctx.regionCode} is denied by default but is not in promptIn: this ` +
        `visitor gets no banner and no way to grant anything. Add it to promptIn, or ` +
        `omit promptIn so it is derived from denyIn and denyAdsIn.`,
    );
  }

  if (ctx.gpc && policy.honorGPC.length > 0) {
    const grants: ConsentGrants = { ...base };
    for (const category of policy.honorGPC) grants[category] = false;
    return {
      grants,
      source: "gpc",
      status: "unset",
      promptRequired: inPromptRegion,
      geo,
      warnings,
    };
  }

  return {
    grants: base,
    source: "policy-default",
    status: "unset",
    promptRequired: inPromptRegion,
    geo,
    warnings,
  };
}
