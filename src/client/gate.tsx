"use client";

import type { ConsentCategory } from "../core/types";
import { useConsent } from "./use-consent";

export interface ConsentGateProps {
  category: ConsentCategory;
  /**
   * What to do before the visitor has decided anything — no default on
   * purpose. Reading an undecided state as `false` is exactly the failure this
   * package exists to fix, so the choice has to be made here, in the open.
   */
  whenUnset: "render" | "hide";
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

/**
 * Render children only if this category is granted.
 *
 * For things the GTM container does not control: a third-party embed, a chat
 * widget, a pixel component.
 *
 * Tags inside the container are gated there instead. Google tags read the
 * consent state through their own built-in checks; third-party tags need
 * "Require additional consent for tag to fire" set in the GTM UI, because a
 * consent type gtm.js never had set reads as granted, not denied.
 */
export function ConsentGate({
  category,
  whenUnset,
  children,
  fallback = null,
}: ConsentGateProps) {
  const { grants, status } = useConsent();
  if (status === "unset" && whenUnset === "hide") return <>{fallback}</>;
  return grants[category] ? <>{children}</> : <>{fallback}</>;
}
