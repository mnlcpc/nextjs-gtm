import { defineConfig } from "tsup";

/**
 * The client entry, built on its own.
 *
 * Two things here are deliberate and both are easy to undo by accident.
 *
 * It must be a single config object, never one element of an array export:
 * tsup runs array configs in worker threads and drops `banner`, `treeshake`,
 * `esbuildOptions` and others on the way there — silently, with no warning.
 *
 * And `treeshake` must stay off. esbuild flattens the per-module "use client"
 * directives away when it bundles, so Next needs the banner below on the
 * resulting file or it renders the hooks as server code. Turning treeshake on
 * sends the output through a second Rollup pass that strips exactly that kind
 * of module-level directive. It is worth 97 bytes gzipped, which is not worth
 * re-adding the directive from a post-build script that can fail unnoticed.
 *
 * Splitting stays off so the directive cannot land on the wrong side of a
 * shared chunk. test/dist.test.ts is the guard on all of it.
 */
export default defineConfig({
  entry: { index: "src/index.ts" },
  format: ["cjs", "esm"],
  dts: true,
  clean: true,
  sourcemap: true,
  treeshake: false,
  splitting: false,
  banner: { js: '"use client";' },
  external: ["react", "react-dom", "next", "next/headers", "next/server"],
});
