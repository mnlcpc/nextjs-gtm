/**
 * Region codes, in ISO 3166-2 form: a country code ("IT") optionally followed
 * by a subdivision ("US-CA"). Same shape Google's `region` parameter accepts,
 * so one list drives both the banner and the consent defaults.
 */

/** Uppercase, trim, tolerate underscores and lowercase from odd proxies. */
export function normalizeRegionCode(code: string): string {
  return code.trim().toUpperCase().replace(/_/g, "-");
}

/**
 * Compose the ISO 3166-2 code from the two parts a CDN gives us.
 * Returns null when there is no country, which is the only part that matters.
 */
export function composeRegionCode(
  country: string | null | undefined,
  subdivision?: string | null,
): string | null {
  if (!country) return null;
  const c = normalizeRegionCode(country);
  if (!c) return null;
  const s = subdivision ? normalizeRegionCode(subdivision) : "";
  return s ? `${c}-${s}` : c;
}

/**
 * Does `code` fall inside `list`?
 *
 * A country-level entry covers its subdivisions ("IT" matches "IT-25"), but a
 * subdivision entry never covers the bare country ("US-CA" does not match a
 * visitor we only know to be in "US"). That asymmetry is deliberate: when we
 * cannot resolve a subdivision we must not claim the visitor is in it.
 */
export function matchesRegion(code: string, list: readonly string[]): boolean {
  const c = normalizeRegionCode(code);
  const country = c.split("-")[0];
  for (const entry of list) {
    const e = normalizeRegionCode(entry);
    if (e === c || e === country) return true;
  }
  return false;
}
