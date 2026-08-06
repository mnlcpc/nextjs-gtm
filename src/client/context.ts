"use client";

import { createContext } from "react";
import type { ConsentDecision, ConsentGrants, ConsentPolicy } from "../core/types";

export interface ConsentContextValue extends ConsentDecision {
  policy: ConsentPolicy;
  /** Grant everything. */
  acceptAll: () => void;
  /** Grant nothing beyond what is strictly necessary. */
  rejectAll: () => void;
  /** Set some categories, leaving the rest as they are. */
  update: (grants: Partial<ConsentGrants>) => void;
  /** Show the banner again — for a "cookie settings" link in the footer. */
  reopen: () => void;
}

export const ConsentContext = createContext<ConsentContextValue | null>(null);
