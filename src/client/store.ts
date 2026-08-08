"use client";

import { decide } from "../core/decide";
import { ALL_GRANTS, NO_GRANTS, toGoogleConsent } from "../core/google";
import { nextRecord, parseRecord, readRecord, serializeRecord } from "../core/record";
import { readSeed } from "../core/seed";
import type {
  ConsentDecision,
  ConsentGrants,
  ConsentMethod,
  ConsentPolicy,
} from "../core/types";
import {
  clearLegacyCookie,
  pushConsentUpdate,
  pushDataLayerEvent,
  readCookie,
  writeRecord,
} from "./dom";

/**
 * The consent decision, outside React.
 *
 * This exists for the consumers React cannot reach: an analytics, error-tracking
 * or chat SDK initialised at module scope, which runs before anything mounts and
 * cannot read a context. Those are exactly the things that must obey consent,
 * and leaving them to re-parse the cookie themselves does not work — the cookie
 * does not contain the region, which arrives on request headers and is resolved
 * on the server.
 *
 * `ConsentProvider` is a view over this. There is no second copy of the state:
 * if the banner's save did not reach these subscribers, the two would drift, and
 * that drift is the whole class of bug this package keeps fixing.
 */
export interface ConsentStoreClient {
  /** The current decision. Never throws — on the server it returns the fail-safe. */
  get(): ConsentDecision;
  /** Called on every change. Returns an unsubscribe function. */
  subscribe(listener: (decision: ConsentDecision) => void): () => void;
  /** Grant everything. */
  acceptAll(): void;
  /** Grant nothing beyond what is strictly necessary. */
  rejectAll(): void;
  /** Set some categories, merged into the current grants. */
  update(grants: Partial<ConsentGrants>): void;
  /** Show the banner again without touching the stored record. */
  reopen(): void;
  /** Adopt a server-resolved decision, if none has been planted yet. */
  seed(decision: ConsentDecision): void;
}

interface Store extends ConsentStoreClient {
  readonly policy: ConsentPolicy;
}

/**
 * One store per cookie name. Two stores over one cookie would be two copies of
 * the state, which is the thing this is here to prevent.
 */
const stores = new Map<string, Store>();

export function getConsentStore(policy: ConsentPolicy): ConsentStoreClient {
  const existing = stores.get(policy.cookie.name);
  if (existing) return existing;
  const store = createStore(policy);
  stores.set(policy.cookie.name, store);
  return store;
}

/** Reset the registry. Tests only. */
export function __resetConsentStores(): void {
  stores.clear();
}

function createStore(policy: ConsentPolicy): Store {
  const listeners = new Set<(decision: ConsentDecision) => void>();
  let seeded = false;
  let current = initialDecision(policy);
  if (current.geo.source === "header") seeded = true;

  function emit(): void {
    for (const listener of listeners) listener(current);
  }

  function commit(grants: ConsentGrants, method: ConsentMethod): void {
    const previous = parseRecord(readCookie(policy.cookie.name));
    const record = nextRecord(previous, grants, method, policy);

    writeRecord(policy, serializeRecord(record));
    clearLegacyCookie(policy);

    // Tags first, on the page where the change happened: an update that lands
    // during unload may be cancelled, and it never un-fires what already ran.
    pushConsentUpdate(policy, toGoogleConsent(grants));

    // Then the named event, so a tag whose trigger already passed while consent
    // was denied gets its one chance. Only on a save, never on a replay.
    if (policy.google.consentUpdatedEvent) {
      pushDataLayerEvent(policy.google.dataLayerName, {
        event: policy.google.consentUpdatedEvent,
        grants: { ...grants },
        method,
      });
    }

    current = {
      ...current,
      grants,
      source: "user",
      status: "recorded",
      promptRequired: false,
    };
    emit();
  }

  return {
    policy,
    get: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    acceptAll: () => commit({ ...ALL_GRANTS }, "accept-all"),
    rejectAll: () => commit({ ...NO_GRANTS }, "reject-all"),
    update: (grants) => commit({ ...current.grants, ...grants }, "custom"),
    reopen() {
      if (current.promptRequired) return;
      current = { ...current, promptRequired: true };
      emit();
    },
    seed(decision) {
      if (seeded) return;
      seeded = true;
      current = decision;
      emit();
    },
  };
}

/**
 * What the store knows before anything else happens.
 *
 * With `<ConsentSeed>` rendered, this is the server's own answer, available
 * synchronously — a module-scope SDK gets the real decision on its first read,
 * with no provisional window to correct.
 *
 * Without it, the client cannot know the region, so this falls back to the same
 * fail-safe `decide()` applies to a request with no geo signal: prompt posture,
 * nothing granted. That is safe but it is not right — a visitor in a region
 * where consent is not required reads as denied until `ConsentProvider` mounts
 * and seeds. Render `<ConsentSeed>` and the window does not exist.
 */
function initialDecision(policy: ConsentPolicy): ConsentDecision {
  const planted = readSeed(policy.cookie.name);
  if (planted) return planted;

  const record = readRecord(
    readCookie(policy.cookie.name),
    policy.legacyCookieName ? readCookie(policy.legacyCookieName) : undefined,
  );

  const gpc =
    typeof navigator !== "undefined" &&
    (navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl === true;

  const decision = decide(record, { regionCode: null, gpc }, policy);
  return {
    ...decision,
    warnings: [
      ...decision.warnings,
      "No <ConsentSeed> found: this decision was resolved without a region and " +
        "denies everything until <ConsentProvider> mounts. Render <ConsentSeed> " +
        "in <head> so module-scope code reads the real decision on its first read.",
    ],
  };
}
