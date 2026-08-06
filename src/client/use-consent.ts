"use client";

import { useContext } from "react";
import { ConsentContext, type ConsentContextValue } from "./context";

/**
 * Read and change the visitor's consent.
 *
 * Look at `source` before treating `grants` as a decision: `"user"` means a
 * human chose, `"policy-default"` means the site decided on their behalf
 * because their region does not require asking, `"gpc"` means their browser
 * asked not to be sold to. All three can produce `marketing: true`, and they
 * are not the same thing.
 */
export function useConsent(): ConsentContextValue {
  const value = useContext(ConsentContext);
  if (!value) {
    throw new Error(
      "[@ourfires/nextjs-gtm] useConsent() was called outside <ConsentProvider>. " +
        "Render the provider in your root layout, seeded with resolveConsent(policy).",
    );
  }
  return value;
}
