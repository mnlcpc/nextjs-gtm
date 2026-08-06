import { defineConfig } from "tsup";

/** The server and core entries. No directive: both must stay server-safe. */
export default defineConfig({
  entry: { server: "src/server.ts", core: "src/core/index.ts" },
  format: ["cjs", "esm"],
  dts: true,
  clean: false,
  sourcemap: true,
  treeshake: true,
  splitting: true,
  external: ["react", "react-dom", "next", "next/headers", "next/server"],
});
