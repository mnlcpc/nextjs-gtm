"use client";

import type { ConsentPolicy, ConsentRecord, GoogleConsentParams } from "../core/types";

/**
 * Push a gtag command onto the data layer.
 *
 * The odd shape is load-bearing. gtm.js only treats a queued item as a gtag
 * command when it is an `arguments` object — a rest-parameter version pushes a
 * real Array, which fails that test, and the command is discarded with no error
 * anywhere. So: a plain function, and `arguments` untouched.
 */
export function pushGtag(layerName: string, ...args: unknown[]): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as Record<string, unknown[]>;
  w[layerName] = w[layerName] || [];
  const layer = w[layerName];
  (function () {
    // eslint-disable-next-line prefer-rest-params
    layer.push(arguments);
  }).apply(null, args as []);
}

export function pushConsentUpdate(policy: ConsentPolicy, params: GoogleConsentParams): void {
  pushGtag(policy.google.dataLayerName, "consent", "update", params);
}

export function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}=([^;]*)`),
  );
  return match ? match[1] : undefined;
}

/**
 * Write the record. Not httpOnly on purpose: the head script reads it in the
 * browser to replay the choice before the container loads, which is what keeps
 * that script free of request data and therefore static and cacheable.
 *
 * The trade is real — a JS-readable cookie can be forged by anything already
 * running on the page. What forging it achieves is making the visitor's own
 * browser assert a consent they did not give; it grants no access to anything.
 */
export function writeRecord(policy: ConsentPolicy, value: string): void {
  if (typeof document === "undefined") return;
  const parts = [
    `${policy.cookie.name}=${value}`,
    `Path=/`,
    `Max-Age=${policy.cookie.maxAgeDays * 24 * 60 * 60}`,
    `SameSite=${policy.cookie.sameSite}`,
  ];
  if (policy.cookie.secure) parts.push("Secure");
  if (policy.cookie.domain) parts.push(`Domain=${policy.cookie.domain}`);
  if (policy.cookie.partitioned) parts.push("Partitioned");
  document.cookie = parts.join("; ");
}

/** Clear the v1 cookie once its decision has been carried into a v2 record. */
export function clearLegacyCookie(policy: ConsentPolicy): void {
  if (typeof document === "undefined" || !policy.legacyCookieName) return;
  const parts = [`${policy.legacyCookieName}=`, "Path=/", "Max-Age=0"];
  if (policy.cookie.domain) parts.push(`Domain=${policy.cookie.domain}`);
  document.cookie = parts.join("; ");
}

export function readCurrentRecord(policy: ConsentPolicy): string | undefined {
  return readCookie(policy.cookie.name);
}

export type { ConsentRecord };

/**
 * Push a plain object event onto the data layer.
 *
 * Deliberately NOT the `arguments` form: this is a data layer event for
 * container triggers, not a gtag command, and gtm.js reads the two differently.
 */
export function pushDataLayerEvent(
  layerName: string,
  payload: Record<string, unknown>,
): void {
  if (typeof window === "undefined") return;
  const w = window as unknown as Record<string, unknown[]>;
  w[layerName] = w[layerName] || [];
  w[layerName].push(payload);
}
