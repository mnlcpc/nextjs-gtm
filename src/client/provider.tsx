"use client";

import { useCallback, useMemo, useState } from "react";
import { ALL_GRANTS, NO_GRANTS, toGoogleConsent } from "../core/google";
import { nextRecord, parseRecord } from "../core/record";
import type { ConsentDecision, ConsentGrants, ConsentMethod, ConsentPolicy } from "../core/types";
import { ConsentContext, type ConsentContextValue } from "./context";
import { clearLegacyCookie, pushConsentUpdate, readCurrentRecord, writeRecord } from "./dom";
import { serializeRecord } from "../core/record";

export interface ConsentProviderProps {
  policy: ConsentPolicy;
  /** The server's answer, from `resolveConsent(policy)`. */
  decision: ConsentDecision;
  children: React.ReactNode;
}

/**
 * Holds the consent decision for the client tree.
 *
 * It is seeded with the server's answer rather than working it out after mount,
 * so the banner is right on the first paint — nothing appears and then vanishes
 * for a visitor who already decided.
 */
export function ConsentProvider({ policy, decision, children }: ConsentProviderProps) {
  const [current, setCurrent] = useState<ConsentDecision>(decision);
  const [reopened, setReopened] = useState(false);

  const commit = useCallback(
    (grants: ConsentGrants, method: ConsentMethod) => {
      const previous = parseRecord(readCurrentRecord(policy));
      const record = nextRecord(previous, grants, method, policy);

      writeRecord(policy, serializeRecord(record));
      clearLegacyCookie(policy);

      // Before anything else re-renders: tags need to hear about this on the
      // page where it happened. An update that lands during unload may be
      // cancelled by the browser, and it never un-fires what already ran.
      pushConsentUpdate(policy, toGoogleConsent(grants));

      setReopened(false);
      setCurrent((previousDecision) => ({
        ...previousDecision,
        grants,
        source: "user",
        status: "recorded",
        promptRequired: false,
      }));
    },
    [policy],
  );

  const value = useMemo<ConsentContextValue>(
    () => ({
      ...current,
      promptRequired: reopened || current.promptRequired,
      policy,
      acceptAll: () => commit({ ...ALL_GRANTS }, "accept-all"),
      rejectAll: () => commit({ ...NO_GRANTS }, "reject-all"),
      update: (grants) => commit({ ...current.grants, ...grants }, "custom"),
      reopen: () => setReopened(true),
    }),
    [current, reopened, policy, commit],
  );

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
}
