"use client";

import { useEffect, useMemo, useState } from "react";
import type { ConsentDecision, ConsentPolicy } from "../core/types";
import { ConsentContext, type ConsentContextValue } from "./context";
import { getConsentStore } from "./store";

export interface ConsentProviderProps {
  policy: ConsentPolicy;
  /** The server's answer, from `resolveConsent(policy)`. */
  decision: ConsentDecision;
  children: React.ReactNode;
}

/**
 * Makes the consent decision available to the client tree.
 *
 * A view over `getConsentStore(policy)`, not a second copy of the state: every
 * write goes through the store, so React and any module-scope subscriber always
 * see the same thing. The store is what non-React consumers read.
 *
 * The first render uses the server's decision directly rather than the store's
 * snapshot. That is deliberate — it is right on the first paint, so a visitor
 * who already decided never sees the banner flicker into view, and it holds even
 * when `<ConsentSeed>` is not rendered.
 */
export function ConsentProvider({ policy, decision, children }: ConsentProviderProps) {
  const store = useMemo(() => getConsentStore(policy), [policy]);
  const [current, setCurrent] = useState<ConsentDecision>(decision);

  useEffect(() => {
    // A no-op when <ConsentSeed> already planted it. When it did not, this is
    // what corrects the store's fail-safe — late, which is why the seed exists.
    store.seed(decision);
    setCurrent(store.get());
    return store.subscribe(setCurrent);
  }, [store, decision]);

  const value = useMemo<ConsentContextValue>(
    () => ({
      ...current,
      policy,
      acceptAll: store.acceptAll,
      rejectAll: store.rejectAll,
      update: store.update,
      reopen: store.reopen,
    }),
    [current, policy, store],
  );

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
}
