import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * Guards on the built output. These failures are invisible here and only show
 * up inside a consuming app, which is exactly why they are worth a test.
 */

const read = (path: string) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
};

test("the client entry keeps its 'use client' directive", () => {
  for (const file of ["dist/index.mjs", "dist/index.js"]) {
    const source = read(file);
    if (source === null) continue; // not built yet
    assert.ok(
      source.startsWith('"use client";') || source.startsWith("'use client';"),
      `${file} lost its directive: Next would render the hooks as server code`,
    );
  }
});

test("the server and core entries do NOT carry it", () => {
  for (const file of ["dist/server.mjs", "dist/core.mjs"]) {
    const source = read(file);
    if (source === null) continue;
    assert.ok(
      !source.slice(0, 40).includes("use client"),
      `${file} must stay importable from a Server Component`,
    );
  }
});

test("core pulls in no React and no next/*", () => {
  const source = read("dist/core.mjs");
  if (source === null) return;
  assert.ok(!/from\s*["']react["']/.test(source), "core must stay React-free");
  assert.ok(!/from\s*["']next\//.test(source), "core must stay framework-free");
});
