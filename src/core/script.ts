import type { ConsentGrants, ConsentPolicy, GoogleConsentParams } from "./types";

/**
 * Builds the single inline script that carries the whole Google-side setup:
 * data layer, gtag shim, redaction flags, region-scoped consent defaults,
 * replay of the visitor's stored choice, and the container bootstrap.
 *
 * ONE script, deliberately. Splitting it into two tags would put the consent
 * defaults in a race with the container, and React 19 only guarantees document
 * order for inline scripts — `src` + `async` scripts get hoisted and deduped.
 * Everything here is synchronous and ordered, so the race cannot happen.
 *
 * It also contains NO request data. The visitor's stored choice is read from
 * the cookie by the script itself, in the browser, before the container loads.
 * That keeps the markup byte-identical for every visitor: cacheable, safe to
 * prerender, and stable enough for a hash-based CSP.
 */

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const GTM_ID = /^GTM-[A-Z0-9]+$/i;
const COOKIE_NAME = /^[A-Za-z0-9!#$%&'*+\-.^_`|~]+$/;
const GTM_PARAM = /^[A-Za-z0-9_-]+$/;

/**
 * JSON safe to sit inside a <script> element. `</script>` inside a string
 * literal would close the element, and U+2028/U+2029 are line terminators in
 * JavaScript but legal inside JSON strings.
 */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`[@ourfires/nextjs-gtm] ${message}`);
}

const DENIED: GoogleConsentParams = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  analytics_storage: "denied",
  functionality_storage: "denied",
  personalization_storage: "denied",
  security_storage: "granted",
};

function paramsFor(grants: ConsentGrants): GoogleConsentParams {
  const marketing = grants.marketing ? "granted" : "denied";
  const analytics = grants.analytics ? "granted" : "denied";
  const preferences = grants.preferences ? "granted" : "denied";
  return {
    ad_storage: marketing,
    ad_user_data: marketing,
    ad_personalization: marketing,
    analytics_storage: analytics,
    functionality_storage: preferences,
    personalization_storage: preferences,
    security_storage: "granted",
  };
}

/** Ads denied, everything else per policy. The CH / BR split regime. */
function adsDeniedParams(grants: ConsentGrants): GoogleConsentParams {
  return paramsFor({ ...grants, marketing: false });
}

export interface ConsentScriptOptions {
  /** Container ID. Omit to emit the consent setup without loading a container. */
  gtmId?: string;
  policy: ConsentPolicy;
  /** GTM environment parameters. */
  auth?: string;
  preview?: string;
}

export function buildConsentScript({
  gtmId,
  policy,
  auth,
  preview,
}: ConsentScriptOptions): string {
  const layer = policy.google.dataLayerName;
  assert(
    IDENTIFIER.test(layer),
    `dataLayerName ${JSON.stringify(layer)} is not a valid JavaScript identifier.`,
  );
  assert(
    COOKIE_NAME.test(policy.cookie.name),
    `cookie.name ${JSON.stringify(policy.cookie.name)} is not a valid cookie name.`,
  );
  if (gtmId !== undefined) {
    assert(GTM_ID.test(gtmId), `gtmId ${JSON.stringify(gtmId)} is not a GTM container ID.`);
  }
  if (auth !== undefined) assert(GTM_PARAM.test(auth), "auth contains invalid characters.");
  if (preview !== undefined) {
    assert(GTM_PARAM.test(preview), "preview contains invalid characters.");
  }

  const lines: string[] = [];

  // 1. The data layer, under its own name, before anything touches it. Never
  //    reassigned afterwards: gtm.js wraps this exact array's push, and
  //    replacing it detaches the container from everything pushed later.
  lines.push(`window.${layer}=window.${layer}||[];`);

  // 2. The shim. It must push the `arguments` object itself — gtm.js only
  //    treats a queued item as a gtag command when it is `[object Arguments]`
  //    or has an own `callee`. A rest-parameter version pushes a real Array,
  //    which fails that test and makes every consent command vanish silently.
  lines.push(`function gtag(){window.${layer}.push(arguments)}`);

  // 3. Redaction flags, before the defaults — the order Google's own reference
  //    consent template uses.
  if (policy.google.adsDataRedaction) lines.push(`gtag('set','ads_data_redaction',true);`);
  if (policy.google.urlPassthrough) lines.push(`gtag('set','url_passthrough',true);`);

  const wait =
    policy.google.waitForUpdate !== undefined
      ? { wait_for_update: policy.google.waitForUpdate }
      : {};

  // 4. Deny-everything regions FIRST. Specificity normally decides which
  //    default wins regardless of source order, but when the container response
  //    carries no geo, gtm.js refuses to overwrite an already-stored denied
  //    default. First-denied-wins is the only case where order is observable,
  //    and putting the restrictive command first is what makes it fail closed.
  if (policy.denyIn.length > 0) {
    lines.push(
      `gtag('consent','default',${jsonForScript({ ...DENIED, ...wait, region: [...policy.denyIn] })});`,
    );
  }

  // 5. Ads-denied regions: analytics rides an interest-balancing basis there,
  //    advertising does not.
  if (policy.denyAdsIn.length > 0) {
    lines.push(
      `gtag('consent','default',${jsonForScript({
        ...adsDeniedParams(policy.otherwise),
        ...wait,
        region: [...policy.denyAdsIn],
      })});`,
    );
  }

  // 6. Unscoped fallback. NOT an override: gtm.js stores an unscoped default
  //    only where no region-scoped one already matched this visitor, whatever
  //    the source order. This is the value for everyone matched by neither.
  lines.push(`gtag('consent','default',${jsonForScript(paramsFor(policy.otherwise))});`);

  // 7. Replay the stored choice, synchronously, before the container. The queue
  //    is FIFO, so default -> update -> gtm.js all resolve before any tag runs,
  //    and an update beats a default unconditionally. This is why
  //    `wait_for_update` is off: there is nothing arriving late to wait for.
  lines.push(buildReplay(policy));

  // 8. The container, last. The gtm.start / gtm.js push is not boilerplate:
  //    gtm.js synthesises gtm.init_consent, gtm.init, gtm.dom and gtm.load but
  //    never gtm.js, and the default All Pages trigger fires on gtm.js.
  if (gtmId) lines.push(buildContainer(gtmId, layer, auth, preview));

  return lines.join("\n");
}

function buildReplay(policy: ConsentPolicy): string {
  const cookiePattern = `/(?:^|;\\s*)${policy.cookie.name}=([^;]*)/`;
  // A v1 cookie records a decision taken under policy v1, so it is only
  // honoured while the policy is still v1. Bumping the version re-prompts,
  // which is the whole point of bumping it — so past v1 we do not even emit
  // the lookup.
  const legacyPattern =
    policy.legacyCookieName && policy.version === 1
      ? `/(?:^|;\\s*)${policy.legacyCookieName}=([^;]*)/`
      : null;

  const gpcParams: Partial<GoogleConsentParams> = {};
  for (const category of policy.honorGPC) {
    if (category === "marketing") {
      gpcParams.ad_storage = "denied";
      gpcParams.ad_user_data = "denied";
      gpcParams.ad_personalization = "denied";
    } else if (category === "analytics") {
      gpcParams.analytics_storage = "denied";
    } else {
      gpcParams.functionality_storage = "denied";
      gpcParams.personalization_storage = "denied";
    }
  }

  const parts: string[] = [];
  parts.push(`(function(){try{`);
  parts.push(`var G=function(b){return b?'granted':'denied'};`);
  parts.push(`var m=document.cookie.match(${cookiePattern});`);
  parts.push(`var r=m?JSON.parse(decodeURIComponent(m[1])):null;`);
  parts.push(`var g=r&&r.v===${policy.version}&&r.grants?r.grants:null;`);
  if (legacyPattern) {
    parts.push(`if(!g){`);
    parts.push(`var lm=document.cookie.match(${legacyPattern});`);
    parts.push(`var lr=lm?JSON.parse(decodeURIComponent(lm[1])):null;`);
    parts.push(
      `if(lr&&typeof lr.analytics==='boolean')g={analytics:lr.analytics,marketing:!!lr.marketing,preferences:!!lr.preferences};`,
    );
    parts.push(`}`);
  }
  parts.push(`if(g){gtag('consent','update',{`);
  parts.push(
    `ad_storage:G(g.marketing),ad_user_data:G(g.marketing),ad_personalization:G(g.marketing),` +
      `analytics_storage:G(g.analytics),functionality_storage:G(g.preferences),` +
      `personalization_storage:G(g.preferences),security_storage:'granted'});return}`,
  );
  if (Object.keys(gpcParams).length > 0) {
    // No stored choice and the browser is asking not to be sold: honour it
    // before the container loads, not after.
    parts.push(
      `if(navigator.globalPrivacyControl===true){gtag('consent','update',${jsonForScript(gpcParams)})}`,
    );
  }
  parts.push(`}catch(e){}})();`);
  return parts.join("");
}

function buildContainer(
  gtmId: string,
  layer: string,
  auth?: string,
  preview?: string,
): string {
  // GTM environments. gtm_cookies_win=x is what Google's environment snippet
  // sets alongside auth/preview.
  const env =
    auth && preview
      ? `+'&gtm_auth=${auth}&gtm_preview=${preview}&gtm_cookies_win=x'`
      : "";
  return (
    `(function(w,d,s,l,i){w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});` +
    `var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';` +
    `j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl${env};` +
    // Propagate our nonce so GTM can nonce the scripts it injects in turn.
    `var n=d.querySelector('script[nonce]');` +
    `n&&j.setAttribute('nonce',n.nonce||n.getAttribute('nonce'));` +
    `f.parentNode.insertBefore(j,f);})(window,document,'script',${jsonForScript(layer)},${jsonForScript(gtmId)});`
  );
}
