import { composeRegionCode } from "../core/region";

/** Headers `consentProxy()` writes for the app to read. */
export const REGION_HEADER = "x-oc-region";
export const GPC_HEADER = "x-oc-gpc";

/**
 * Country codes that mean "we don't know". Cloudflare returns XX when it cannot
 * geolocate and T1 for Tor exit nodes; treating either as a real country would
 * silently grant or deny on a guess.
 */
const UNKNOWN = new Set(["", "XX", "T1", "ZZ"]);

/**
 * Read the visitor's region straight off the CDN's headers.
 *
 * Vercel: `x-vercel-ip-country` / `x-vercel-ip-country-region`.
 * Cloudflare: `cf-ipcountry` / `cf-region-code`.
 *
 * Reading these directly is why `consentProxy()` is optional on both platforms:
 * Server Components see the incoming request headers already. The proxy exists
 * for everywhere else, and for overriding the source.
 */
export function readRequestRegion(headers: Headers): string | null {
  const explicit = headers.get(REGION_HEADER);
  if (explicit) return explicit;

  const country =
    headers.get("x-vercel-ip-country") ?? headers.get("cf-ipcountry") ?? null;
  if (!country || UNKNOWN.has(country.trim().toUpperCase())) return null;

  const subdivision =
    headers.get("x-vercel-ip-country-region") ?? headers.get("cf-region-code") ?? null;

  return composeRegionCode(country, subdivision);
}

/** Global Privacy Control, as sent by the browser or forwarded by the proxy. */
export function readRequestGPC(headers: Headers): boolean {
  return headers.get(GPC_HEADER) === "1" || headers.get("sec-gpc") === "1";
}
