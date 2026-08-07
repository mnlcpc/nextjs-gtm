# @ourfires/nextjs-gtm

Google Tag Manager for Next.js with **real** Google Consent Mode v2.

Region-scoped consent defaults resolved by Google from the visitor's IP, a consent decision resolved on your server before paint, and grants that are *derived* — never a stored consent nobody gave.

- Next.js 16 / React 19, App Router
- No runtime dependencies. ~5.6 KB gzipped for the client entry, 0.35 KB for core
- One inline script, no ordering race, no post-hydration branch
- Ships with an EEA/UK list that is actually complete, and a US posture that does not deny 40% of your traffic for no reason

---

## Install

```bash
npm install @ourfires/nextjs-gtm
```

## Setup

### 1. Define the policy

```ts
// lib/consent.ts
import { defineConsentPolicy } from "@ourfires/nextjs-gtm/core";

// Everything is optional — this is the shipped default posture.
export const policy = defineConsentPolicy();
```

Import from `/core`, not the root: `/core` has no `"use client"` and no React, so a Server Component reading the policy does not drag the client tree into its module graph.

### 2. Render it

```tsx
// app/layout.tsx
import { Suspense } from "react";
import { ConsentScript, resolveConsent } from "@ourfires/nextjs-gtm/server";
import { ConsentProvider, ConsentBanner } from "@ourfires/nextjs-gtm";
import { policy } from "@/lib/consent";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* First thing in <head>. Reads no request data, so it stays static. */}
        <ConsentScript gtmId="GTM-XXXXXX" policy={policy} />
      </head>
      <body>
        {children}
        <Suspense fallback={null}>
          <ConsentUI />
        </Suspense>
      </body>
    </html>
  );
}

async function ConsentUI() {
  const decision = await resolveConsent(policy);
  return (
    <ConsentProvider policy={policy} decision={decision}>
      <ConsentBanner config={{ privacyPolicyUrl: "/privacy", theme: "dark" }} />
    </ConsentProvider>
  );
}
```

`resolveConsent()` reads `cookies()` and `headers()`, which makes its component render dynamically. Keeping it behind its own `<Suspense>` is what lets the rest of the route still prerender.

### 3. Request interception — optional

On **Vercel and Cloudflare you do not need this**: `resolveConsent()` reads their geo headers directly. Add it anywhere else, or to resolve the region your own way.

```ts
// proxy.ts  (Next.js 16 — use middleware.ts on 15, or if you need the edge runtime)
import { consentProxy } from "@ourfires/nextjs-gtm/server";

export const proxy = consentProxy();
export const config = { matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"] };
```

### 4. Tick the consent checks in your GTM container — required

Not optional, and not something this package can do for you. Until you do it,
everything above is wired up correctly and **your tags still fire regardless of
consent**.

For every tag in the container that must respect a category, open it in the GTM
UI and set **Advanced Settings → Consent Settings → "Require additional
consent for tag to fire"**, listing the consent types it needs:

| category | consent types to require |
|---|---|
| marketing | `ad_storage`, `ad_user_data`, `ad_personalization` |
| analytics | `analytics_storage` |
| preferences | `functionality_storage`, `personalization_storage` |

The reason it is mandatory: a consent type gtm.js never had set **reads as
granted**, not denied. `isConsentGranted` returns true when a type is
`'granted'` *or not set at all*. A tag with no consent check has nothing to
block it, whatever this package emits — and the React-side `ConsentGate` only
covers what is outside the container.

---

## Reading consent in your app

```tsx
"use client";
import { useConsent, ConsentGate } from "@ourfires/nextjs-gtm";

function Example() {
  const { grants, source, status, promptRequired, reopen } = useConsent();

  return (
    <>
      <ConsentGate category="marketing" whenUnset="hide">
        <MetaPixel />
      </ConsentGate>
      <button onClick={reopen}>Cookie settings</button>
    </>
  );
}
```

`source` is the part worth reading before you treat `grants` as a decision:

| `source` | means |
|---|---|
| `user` | a human chose, on this site |
| `policy-default` | the site decided for them, because their region does not require asking |
| `gpc` | their browser sent Global Privacy Control |

All three can produce `marketing: true`. They are not the same thing, and only the first is consent.

`ConsentGate` has no default for `whenUnset` on purpose. Reading an undecided state as `false` is the exact failure this package was rewritten to fix.

---

## What actually gates your tags

Two independent authorities, ANDed, so a wrong answer from either one fails safe:

1. **Google's geo.** `<ConsentScript>` emits region-scoped `gtag('consent','default')` commands. Google resolves the visitor's region from their IP, with no input from you. This is what gates tags inside the container.
2. **Your geo.** `resolveConsent()` reads the CDN's headers. This decides whether the banner appears and what `useConsent()` reports.

Mis-locate an Italian visitor as American and the banner is skipped — but Google still matches them by IP and `ad_storage` stays denied. Mis-locate an American as Italian and they get a banner they did not need. Both directions are survivable; a single authority is not.

### The third authority, which lives in the GTM UI

Neither of the above can enforce anything on its own. Enforcement is per-tag, in the container — see [step 4](#4-tick-the-consent-checks-in-your-gtm-container--required). Nothing here can set those checks, test them, or version them.

Container-scoped defaults set in the GTM UI also take precedence over the on-page defaults this package emits, for `ad_storage`, `analytics_storage`, `ad_user_data` and `ad_personalization`. If your defaults look ignored, check there first.

---

## Regions

The shipped defaults, all overridable:

| list | what it is | default |
|---|---|---|
| `denyIn` | everything denied, region-scoped | EEA + UK (31) + EU territories with their own ISO code (7) + Crown Dependencies and Gibraltar (4) + KR, TH, TR, CA-QC |
| `denyAdsIn` | ads denied, analytics granted | CH, BR, SA |
| `promptIn` | show the banner | `denyIn` ∪ `denyAdsIn` |
| `honorGPC` | categories a GPC signal switches off | `["marketing"]` |
| `otherwise` | everyone else | all granted |

```ts
import { defineConsentPolicy } from "@ourfires/nextjs-gtm/core";
import { DEFAULT_DENY_IN, US_HEALTH_OPT_IN } from "@ourfires/nextjs-gtm/core";

export const policy = defineConsentPolicy({
  denyIn: [...DEFAULT_DENY_IN, ...US_HEALTH_OPT_IN], // health/wellness sites
  otherwise: { marketing: false },                    // cautious elsewhere
});
```

Some deliberate choices, because the opposite is common and wrong:

- **US states are not denied by default.** They are opt-out regimes — a banner is not the statutory ask. Denying there would cost roughly 40% of US traffic for no legal benefit. What they require is honouring GPC, which `honorGPC` does. The live enforcement risk is *ignoring the signal*, not the missing banner.
- **GPC denies marketing, not analytics.** These are sale/sharing statutes. Denying first-party measurement on a GPC signal is a common over-correction nobody asked for.
- **Federal Canada is not denied; Quebec is.** PIPEDA accepts implied consent for non-sensitive data. Law 25 s.8.1 requires profiling technology to be off by default. So the entry is `CA-QC`, not `CA`.
- **Switzerland and Brazil are split, not flattened.** Both regulators accept an interest-balancing basis for audience measurement and require opt-in for personalised advertising.
- **`"EU"`, `"EEA"` and `"UK"` are not region codes.** gtm.js compares against exactly two strings, the country and the subdivision. Groups match nothing. Use `"GB"`.

`src/core/regions.ts` carries the reasoning and flags what is contested. Read it before editing it — several entries are deliberate omissions, not oversights.

---

## Advanced mode, and what it costs

This package implements Google's **advanced** consent mode: the container loads on every page, and tags run in cookieless mode until consent arrives.

That is a decision with a real edge. In advanced mode gtm.js loads and GA4 pings leave an EEA browser before the visitor touches the banner. The EDPB's Art. 5(3) technical-scope guidance and the ICO's reading of PECR reg. 6 both bring that in scope, and Google explicitly leaves the assessment to you. Basic mode — not loading the container until consent — avoids it and forfeits GA4 behavioural modelling entirely, dropping Ads conversion modelling to the general model. Note also that Ads conversion modelling needs roughly 700 ad clicks per 7 days per country and domain before it does anything at all; below that, advanced mode buys you the exposure and none of the recovery.

Other limits worth stating plainly:

- Revoking consent cannot unload gtm.js, cannot delete cookies already written, and cannot un-fire tags that already ran. The first pageview is already gone.
- The consent cookie is readable by JavaScript, because the head script reads it in the browser to replay the choice before the container loads — which is what keeps that script free of request data, and therefore static and cacheable. Anything already running on the page could forge it. What forging it achieves is making the visitor's own browser assert a consent they did not give; it grants access to nothing.
- No TC string. Programmatic display and ad exchanges expecting IAB TCF signalling need a certified CMP; this is not one.
- The `<noscript>` container iframe is deliberately not rendered. It carries no consent signalling of any kind.

---

## Migrating from v1

Every export changed. There is no compatibility layer.

| v1 | v2 |
|---|---|
| `new ConsentManager()` | `defineConsentPolicy()` from `/core` |
| `<GDPRGoogleTagManager>`, `<GTMWithConsent>` | `<ConsentScript>` in `<head>` + `<ConsentProvider>` |
| `useConsent(consentManager)` | `useConsent()` — reads context, throws outside the provider |
| `consent.analytics`, `hasAnalyticsConsent()` | `grants.analytics` |
| `checkGeoConsent()`, the `geo-needs-consent` cookie | gone — geo is a request header now |
| `geoAware`, `waitForConsent` props | gone — one decision is resolved upstream |
| `{event:'consent_default'}` dataLayer pushes | real `['consent','default',{…}]` commands |

**Your visitors are not re-prompted.** The v1 `user_consent` cookie is read and honoured verbatim, including a stored reject-all, for as long as `policy.version` stays at 1. Bump the version to invalidate every stored record and ask again.

If your GTM container has triggers or variables built on the `consent_default` / `consent_update` custom events, delete them. They never drove Consent Mode — that is the bug this version fixes — but they will stop arriving.

Two things v1 got wrong that are worth knowing about, because they may have been masking each other:

- The documented middleware used `request.geo`, removed in Next 15. On Next 15/16 it was always `undefined`, so `isRegulatedRegion()` hit its fail-safe and returned `true` for everyone. Geo-aware mode treated the whole world as regulated.
- Outside a regulated region, nothing ever raised consent above the denied default, so anything gated on marketing never fired — in the US or anywhere else.

The first bug hid the second. Fixing only the middleware would have exposed it.

---

## Entry points

| import | contains | environment |
|---|---|---|
| `@ourfires/nextjs-gtm` | `ConsentProvider`, `useConsent`, `ConsentGate`, `ConsentBanner` | client (`"use client"`) |
| `@ourfires/nextjs-gtm/server` | `ConsentScript`, `resolveConsent`, `consentProxy` | server |
| `@ourfires/nextjs-gtm/core` | `defineConsentPolicy`, `decide`, region lists, types | anywhere |

## License

MIT
