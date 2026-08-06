import type { ConsentGrants, ConsentPolicy, ConsentRecord } from "./types";

/** Longest cookie value we will even attempt to parse. */
const MAX_VALUE_BYTES = 2048;

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readGrants(value: unknown): ConsentGrants | null {
  if (typeof value !== "object" || value === null) return null;
  const g = value as Record<string, unknown>;
  if (!isBoolean(g.analytics)) return null;
  if (!isBoolean(g.marketing)) return null;
  if (!isBoolean(g.preferences)) return null;
  return {
    analytics: g.analytics,
    marketing: g.marketing,
    preferences: g.preferences,
  };
}

function parseJson(value: string): unknown {
  if (value.length > MAX_VALUE_BYTES) return null;
  try {
    return JSON.parse(decodeURIComponent(value));
  } catch {
    return null;
  }
}

/**
 * Parse a v2 record. Validated field by field rather than cast: the cookie is
 * attacker-reachable on the static-export path, and a malformed record must
 * read as "no record" rather than crash the render.
 */
export function parseRecord(value: string | undefined | null): ConsentRecord | null {
  if (!value) return null;
  const raw = parseJson(value);
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;

  const grants = readGrants(r.grants);
  if (!grants) return null;
  if (!isFiniteNumber(r.v)) return null;
  if (!isFiniteNumber(r.firstAt)) return null;
  if (!isFiniteNumber(r.updatedAt)) return null;

  const method =
    r.method === "accept-all" || r.method === "reject-all" || r.method === "custom"
      ? r.method
      : "custom";

  return {
    v: r.v,
    grants,
    firstAt: r.firstAt,
    updatedAt: r.updatedAt,
    method,
  };
}

/**
 * Parse a v1 `{necessary, analytics, marketing, preferences, timestamp}` cookie.
 *
 * Mapped to policy version 1, NOT to the current version: a v1 record is by
 * definition a decision made under the first policy. So it is honoured as-is
 * while the policy is still v1, and re-prompted the moment the version is
 * bumped — which is what bumping the version is for. The visitor's actual
 * choice, including a reject-all, is carried across verbatim.
 */
export function parseLegacyRecord(value: string | undefined | null): ConsentRecord | null {
  if (!value) return null;
  const raw = parseJson(value);
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;

  const grants = readGrants(r);
  if (!grants) return null;

  const timestamp = isFiniteNumber(r.timestamp) ? r.timestamp : Date.now();

  return {
    v: 1,
    grants,
    firstAt: timestamp,
    updatedAt: timestamp,
    method: "custom",
  };
}

/**
 * Read whichever record exists, preferring the current cookie and falling back
 * to the v1 one. Callers pass raw cookie values; this module never touches a
 * cookie store, so it stays usable on the server, in the browser and in tests.
 */
export function readRecord(
  currentValue: string | undefined | null,
  legacyValue: string | undefined | null,
): ConsentRecord | null {
  return parseRecord(currentValue) ?? parseLegacyRecord(legacyValue);
}

/** Serialise for storage. */
export function serializeRecord(record: ConsentRecord): string {
  return encodeURIComponent(JSON.stringify(record));
}

/** Build the record to store for a fresh decision, preserving `firstAt`. */
export function nextRecord(
  previous: ConsentRecord | null,
  grants: ConsentGrants,
  method: ConsentRecord["method"],
  policy: ConsentPolicy,
  now: number = Date.now(),
): ConsentRecord {
  return {
    v: policy.version,
    grants,
    firstAt: previous?.firstAt ?? now,
    updatedAt: now,
    method,
  };
}
