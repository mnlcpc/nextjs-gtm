import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { GPC_HEADER, REGION_HEADER, readRequestGPC, readRequestRegion } from "./geo";

export interface ConsentProxyOptions {
  /**
   * Supply the region yourself when your CDN is not Vercel or Cloudflare, or
   * when Google tag gateway / a proxy has made the client IP unreliable.
   * Return an ISO 3166-2 code ("IT", "US-CA") or null for "unknown".
   */
  resolveRegion?: (request: NextRequest) => string | null;
}

/**
 * Request interception that forwards the visitor's region and GPC signal to the
 * app as request headers.
 *
 * OPTIONAL on Vercel and Cloudflare — `resolveConsent()` reads their geo
 * headers directly. Install this when you are on another host, or when you want
 * to resolve the region some other way.
 *
 * Next.js 16 names this file `proxy.ts` and runs it on the Node runtime.
 * `middleware.ts` still works and is the escape hatch if you need the edge
 * runtime; the exported function is `middleware` there.
 *
 * ```ts
 * // proxy.ts
 * import { consentProxy } from "@ourfires/nextjs-gtm/server";
 * export const proxy = consentProxy();
 * export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"] };
 * ```
 */
export function consentProxy(options: ConsentProxyOptions = {}) {
  return function proxy(request: NextRequest) {
    const region = options.resolveRegion
      ? options.resolveRegion(request)
      : readRequestRegion(request.headers);

    const headers = new Headers(request.headers);
    if (region) headers.set(REGION_HEADER, region);
    else headers.delete(REGION_HEADER);
    headers.set(GPC_HEADER, readRequestGPC(request.headers) ? "1" : "0");

    // `request: { headers }` sends these UPSTREAM to the Server Components.
    // A bare `{ headers }` would send them to the browser instead.
    return NextResponse.next({ request: { headers } });
  };
}
