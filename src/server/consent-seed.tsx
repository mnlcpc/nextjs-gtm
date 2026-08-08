import { buildSeedScript } from "../core/seed";
import type { ConsentDecision, ConsentPolicy } from "../core/types";

export interface ConsentSeedProps {
  policy: ConsentPolicy;
  /** The server's answer, from `resolveConsent(policy)`. */
  decision: ConsentDecision;
  /** CSP nonce. */
  nonce?: string;
}

/**
 * Hands the server-resolved decision to the client store, synchronously, before
 * any of your own JavaScript runs.
 *
 * Render it in `<head>`, after `<ConsentScript>`. Anything reading consent at
 * module scope — an analytics or error-tracking SDK, a chat widget — then gets
 * the real answer on its first read, with no provisional value to correct.
 * Without it those consumers see the fail-safe (nothing granted) until
 * `<ConsentProvider>` mounts, which for an SDK that only reads once means never.
 *
 * Unlike `<ConsentScript>` this carries request data, so it is per-visitor. That
 * is why the two are separate tags: the consent script stays byte-identical and
 * cacheable, and this one does not have to be.
 *
 * ```tsx
 * const decision = await resolveConsent(policy);
 * // ...
 * <head>
 *   <ConsentScript gtmId="GTM-XXXXXX" policy={policy} />
 *   <ConsentSeed policy={policy} decision={decision} />
 * </head>
 * ```
 */
export function ConsentSeed({ policy, decision, nonce }: ConsentSeedProps) {
  return (
    <script
      nonce={nonce}
      dangerouslySetInnerHTML={{
        __html: buildSeedScript(policy.cookie.name, decision),
      }}
    />
  );
}
