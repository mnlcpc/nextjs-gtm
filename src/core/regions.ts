/**
 * Region lists, as ISO 3166-2 codes.
 *
 * These are shipped defaults, not law. They are a reading of the position in
 * mid-2026 and they will rot. Every list below says what it is for and flags
 * what is contested, so the next person to touch it knows what they are
 * changing. Override any of them via `defineConsentPolicy()`.
 *
 * Google matches a region code against exactly two values baked into the
 * container config — the visitor's country ("US") and their subdivision
 * ("US-OH") — uppercased on both sides. There is no continent or group
 * concept: "EU", "EEA" and "UK" match nothing at all. Enumerate members.
 */

/**
 * EU 27 + the three EEA EFTA states + the UK. 31 codes.
 *
 * IS, LI and NO are not optional: GDPR was incorporated into the EEA Agreement
 * by Joint Committee Decision 154/2018 and has applied there since 20 July
 * 2018, as has the ePrivacy Directive that actually governs cookies. v1 of this
 * package shipped 28 codes and omitted all three.
 *
 * GB is UK GDPR + PECR. The Data (Use and Access) Act 2025 added a narrow
 * analytics exception to PECR reg. 6 but it is NOT yet commenced — do not code
 * against it.
 */
export const EEA_UK = [
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
  "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  "IS", "LI", "NO",
  "GB",
] as const;

/**
 * EU territory codes that geo lookups return separately from their member
 * state, and where EU law nevertheless applies in full (TFEU Art. 349).
 *
 * Verify against your own geo provider before trusting this: correctness here
 * depends entirely on whether it resolves Réunion as RE or as FR. The Canaries,
 * Azores and Madeira have no separate code and resolve as ES / PT.
 *
 * Deliberately excluded — Overseas Countries and Territories, where EU law does
 * NOT apply: BL, PM, GL, NC, PF, WF, TF, AW, CW, SX, BQ, and FO.
 */
export const EU_TERRITORIES = [
  "AX", // Åland — part of Finland
  "GF", // French Guiana
  "GP", // Guadeloupe
  "MQ", // Martinique
  "RE", // Réunion
  "YT", // Mayotte
  "MF", // Saint-Martin (FR)
] as const;

/**
 * Crown Dependencies and Gibraltar. Each runs its own GDPR-equivalent law with
 * its own regulator, each holds an EU adequacy decision, and none of them is
 * covered by GB — geo lookups return them as distinct codes, so leaving them
 * out silently defaults them to granted.
 */
export const UK_ADJACENT = [
  "GI", // Gibraltar GDPR + Data Protection Act 2004
  "JE", // Data Protection (Jersey) Law 2018
  "GG", // Data Protection (Bailiwick of Guernsey) Law 2017 — incl. Alderney, Sark
  "IM", // Isle of Man GDPR (Applied GDPR Order 2018)
] as const;

/**
 * Non-European jurisdictions with a genuine prior-opt-in rule for analytics and
 * advertising trackers.
 *
 * KR — PIPA has no legitimate-interest basis; consent must be specific and
 *      obtained before the cookie is set. PIPC fined Google ~KRW 69.2bn and
 *      Meta ~KRW 30.8bn in 2022 over exactly this.
 * TH — PDPC Cookie Guidelines follow the EU model closely.
 * TR — KVKK Guide on Cookie Practices; Board Decision 2022/1358.
 * CA-QC — Law 25 s.8.1: technology that identifies, locates or profiles must be
 *      deactivated by default. Scoped as a subdivision on purpose: federal
 *      PIPEDA accepts implied consent, so denying all of CA is wrong.
 */
export const OPT_IN_ELSEWHERE = ["KR", "TH", "TR", "CA-QC"] as const;

/**
 * Jurisdictions where personalised advertising needs opt-in but plain audience
 * measurement can ride an interest-balancing basis. Ads denied, analytics
 * granted — most libraries flatten these to full deny and lose analytics in two
 * markets for nothing.
 *
 * CH — FDPIC guidelines (rev. Oct 2025): cross-site and personalised profiling
 *      is "high-risk" under FADP Art. 31(2)(c) and needs explicit opt-in;
 *      first-party audience measurement does not.
 * BR — ANPD Guia Orientativo (Oct 2022) expressly allows legítimo interesse for
 *      analytics, and names consent as the basis for advertising and profiling.
 * SA — the 2023 PDPL amendment added legitimate interest (Art. 6). CONTESTED:
 *      CMP vendors generally claim full opt-in. Analytics is arguable.
 */
export const ADS_OPT_IN_ONLY = ["CH", "BR", "SA"] as const;

/**
 * US states where a Global Privacy Control signal is legally binding.
 *
 * These are opt-out regimes. They do NOT belong in a deny-by-default list — a
 * banner is not the statutory ask, and denying here would suppress measurement
 * across a large share of US traffic for no legal benefit. What they require is
 * honouring GPC at runtime, which `honorGPC` does.
 *
 * The live enforcement risk is silently ignoring the signal: CA, CO and CT have
 * run coordinated sweeps. California additionally expects visible confirmation
 * that the signal was honoured.
 *
 * Not yet in force, add on the date: US-LA and US-VT (both GPC-binding).
 */
export const GPC_STATES = [
  "US-CA", "US-CO", "US-CT", "US-DE", "US-MD", "US-MN",
  "US-MT", "US-NE", "US-NH", "US-NJ", "US-OR", "US-TX",
] as const;

/**
 * Consumer-health-data statutes with a genuine opt-in rule and — in
 * Washington's case — a private right of action, which is what the current wave
 * of pixel class actions is filed under.
 *
 * NOT in the shipped defaults: on a generic site MHMDA is unlikely to bite. If
 * the site touches health, wellness, fertility, mental health, biometrics, or
 * precise location near a health facility, add these to `denyIn` yourself.
 */
export const US_HEALTH_OPT_IN = ["US-WA", "US-NV"] as const;

/**
 * Deliberately NOT denied by default, with the reason, so nobody "fixes" this
 * by adding them back:
 *
 * CA (federal) — PIPEDA accepts implied consent for non-sensitive data. Only
 *   Quebec is opt-in, and it is in OPT_IN_ELSEWHERE as CA-QC.
 * ZA — POPIA has no cookie provision and legitimate interest is available under
 *   s.11(1)(f). The opt-in rule in s.69 is about electronic direct marketing,
 *   not analytics. CONTESTED: CMP vendors say otherwise.
 * JP — the Telecommunications Business Act external-transmission rule is
 *   satisfied by notice. FLAG: an APPI amendment bill before the Diet since
 *   April 2026 would bring cookie and device IDs into scope. Watch it.
 * AU, SG, NZ — notice/transparency models, no cookie-consent rule.
 * IN — DPDPA is a pure consent statute, but the DPDP Rules 2025 phase Data
 *   Fiduciary obligations in only from 13 May 2027. Nothing to comply with yet.
 * AE — federal PDPL Executive Regulations still appear unissued; sources
 *   conflict. Verify before relying either way.
 * CN, RU — genuinely opt-in, and both raise problems beyond consent (Google is
 *   blocked in mainland China; 152-FZ localisation makes sending Russian
 *   personal data to Google a separate issue). Add them if you serve them.
 */
export const NOT_DENIED_BY_DEFAULT = [
  "CA", "ZA", "JP", "AU", "SG", "NZ", "IN", "AE", "CN", "RU",
] as const;

/** Everything denied outright by default: 46 codes. */
export const DEFAULT_DENY_IN = [
  ...EEA_UK,
  ...EU_TERRITORIES,
  ...UK_ADJACENT,
  ...OPT_IN_ELSEWHERE,
] as const;

/** Ads denied, analytics granted by default. */
export const DEFAULT_DENY_ADS_IN = [...ADS_OPT_IN_ONLY] as const;

/**
 * Where to show a banner. Everything denied must also prompt — a denied default
 * with no way to change it is a permanently broken tag, not a compliance
 * posture — plus the split-regime regions, which need a banner for the ads half.
 */
export const DEFAULT_PROMPT_IN = [
  ...DEFAULT_DENY_IN,
  ...DEFAULT_DENY_ADS_IN,
] as const;
