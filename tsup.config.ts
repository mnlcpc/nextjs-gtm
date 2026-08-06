import { defineConfig } from "tsup";

const shared = {
  format: ["cjs", "esm"] as const,
  dts: true,
  sourcemap: true,
  treeshake: true,
  external: ["react", "react-dom", "next", "next/headers", "next/server"],
};

export default defineConfig([
  {
    ...shared,
    entry: { index: "src/index.ts" },
    clean: true,
    // Splitting stays off so the "use client" directive that scripts/use-client.mjs
    // adds after the build cannot end up on the wrong side of a shared chunk.
    splitting: false,
  },
  {
    ...shared,
    entry: { server: "src/server.ts", core: "src/core/index.ts" },
    clean: false,
    splitting: true,
  },
]);
