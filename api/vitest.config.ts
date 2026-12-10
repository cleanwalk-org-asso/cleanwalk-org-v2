import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    globalSetup: ["test/global-setup.ts"],
    setupFiles: ["test/setup.ts"],
    // One database for all files: run them one after the other.
    fileParallelism: false,
    hookTimeout: 120_000,
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      // Entry point (only calls buildApp and listens) and type declarations.
      exclude: ["src/index.ts", "src/**/*.d.ts"],
      reporter: ["text", "json-summary"],
      reportOnFailure: true,
      // Floor just under the current coverage: a change that lowers it fails the
      // tests. Raise these numbers as tests are added.
      thresholds: {
        statements: 41,
        branches: 28,
        functions: 39,
        lines: 41,
      },
    },
  },
});
