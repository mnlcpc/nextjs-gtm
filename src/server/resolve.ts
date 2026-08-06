import { cookies, headers } from "next/headers";
import { decide } from "../core/decide";
import { readRecord } from "../core/record";
import type { ConsentDecision, ConsentPolicy, ConsentRecord } from "../core/types";
import { readRequestGPC, readRequestRegion } from "./geo";

/**
 * Resolve what this visitor has consented to, on the server, before paint.
 *
 * Reads request data, so the component calling it renders dynamically. In a
 * Cache Components app, keep it behind its own `<Suspense>` boundary so the
 * static shell still prerenders:
 *
 * ```tsx
 * <Suspense fallback={null}>
 *   <ConsentUI />
 * </Suspense>
 * ```
 *
 * Note that `<ConsentScript>` deliberately does NOT need this — it carries no
 * request data at all, so it stays static and cacheable.
 */
export async function resolveConsent(policy: ConsentPolicy): Promise<ConsentDecision> {
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);

  const record = readRecordFrom(cookieStore, policy);

  return decide(
    record,
    {
      regionCode: readRequestRegion(headerList),
      gpc: readRequestGPC(headerList),
    },
    policy,
  );
}

type CookieReader = { get(name: string): { value: string } | undefined };

function readRecordFrom(store: CookieReader, policy: ConsentPolicy): ConsentRecord | null {
  const current = store.get(policy.cookie.name)?.value;
  const legacy = policy.legacyCookieName
    ? store.get(policy.legacyCookieName)?.value
    : undefined;
  return readRecord(current, legacy);
}
