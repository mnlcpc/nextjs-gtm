/**
 * Put "use client" back on the client entry.
 *
 * esbuild drops directives during bundling, and tsup's own `banner` option does
 * not survive this config. Without the directive Next.js treats ConsentProvider
 * and the banner as Server Components and every hook inside them throws at
 * render time — a failure that only shows up in a consuming app, never here.
 * So it is done explicitly, and asserted by test/dist.test.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";

const DIRECTIVE = '"use client";';
const targets = ["dist/index.mjs", "dist/index.js"];

for (const file of targets) {
  const source = readFileSync(file, "utf8");
  if (source.startsWith(DIRECTIVE) || source.startsWith("'use client';")) continue;
  // The CJS output opens with its own "use strict" directive; both may coexist,
  // but "use client" has to come first to be seen by the bundler.
  writeFileSync(file, `${DIRECTIVE}\n${source}`);
  console.log(`use-client: ${file}`);
}
