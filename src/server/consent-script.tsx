import { buildConsentScript } from "../core/script";
import type { ConsentPolicy } from "../core/types";

export interface ConsentScriptProps {
  /** Container ID. Omit to set consent up without loading a container. */
  gtmId?: string;
  policy: ConsentPolicy;
  /** GTM environment auth parameter. */
  auth?: string;
  /** GTM environment preview parameter. */
  preview?: string;
  /** CSP nonce. Read it from the `x-nonce` header your proxy sets. */
  nonce?: string;
}

/**
 * The entire Google-side setup, as one synchronous inline script.
 *
 * Put it as the first thing in `<head>`. It is a Server Component that reads no
 * request data, so its output is byte-identical for every visitor: it stays
 * static, prerenders, and caches. The visitor's stored choice is replayed by
 * the script itself, in the browser, before the container loads.
 *
 * ```tsx
 * // app/layout.tsx
 * import { ConsentScript } from "@ourfires/nextjs-gtm/server";
 * import { policy } from "@/lib/consent";
 *
 * export default function RootLayout({ children }) {
 *   return (
 *     <html lang="en">
 *       <head>
 *         <ConsentScript gtmId="GTM-XXXXXX" policy={policy} />
 *       </head>
 *       <body>{children}</body>
 *     </html>
 *   );
 * }
 * ```
 */
export function ConsentScript({ gtmId, policy, auth, preview, nonce }: ConsentScriptProps) {
  return (
    <script
      nonce={nonce}
      dangerouslySetInnerHTML={{ __html: buildConsentScript({ gtmId, policy, auth, preview }) }}
    />
  );
}
