import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * Unit tests for the pure layer only — lib/ is almost entirely functions over a
 * Bead[], so they need no DOM, no server and no mocking. Component and route
 * tests are deliberately out of scope here; playwright is already a devDep if
 * end-to-end coverage is ever wanted.
 */
export default defineConfig({
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node",
  },
  resolve: {
    // Mirrors the "@/*" path alias in tsconfig.json; vitest does not read it.
    alias: { "@": path.resolve(import.meta.dirname, ".") },
  },
});
