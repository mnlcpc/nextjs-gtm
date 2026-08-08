import { jsonForScript } from "./json";
import type { ConsentDecision } from "./types";

/**
 * Where the server-resolved decision is handed to the client store.
 *
 * A global rather than a prop, because the consumers this exists for are not
 * React: an analytics or error-tracking SDK initialised at module scope runs
 * before anything mounts, and needs the real answer then — not a fail-safe it
 * has to correct later. Keyed by cookie name so two policies on one page cannot
 * overwrite each other.
 */
export const SEED_GLOBAL = "__ourfiresConsent";

export interface SeedRegistry {
  [cookieName: string]: ConsentDecision;
}

/** The inline script that plants one decision. Carries request data by design. */
export function buildSeedScript(cookieName: string, decision: ConsentDecision): string {
  return (
    `window.${SEED_GLOBAL}=window.${SEED_GLOBAL}||{};` +
    `window.${SEED_GLOBAL}[${jsonForScript(cookieName)}]=${jsonForScript(decision)};`
  );
}

/** Read a planted decision. Returns null on the server, or when none was planted. */
export function readSeed(cookieName: string): ConsentDecision | null {
  if (typeof window === "undefined") return null;
  const registry = (window as unknown as Record<string, SeedRegistry | undefined>)[
    SEED_GLOBAL
  ];
  return registry?.[cookieName] ?? null;
}
