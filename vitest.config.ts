import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "tools/**/*.test.ts",
      "packages/*/src/**/*.test.ts",
      "apps/*/src/**/*.test.ts",
      // Component tests render with jsdom (P08.AC2, AC3); each names its environment.
      "apps/*/src/**/*.test.tsx",
    ],
  },
});
