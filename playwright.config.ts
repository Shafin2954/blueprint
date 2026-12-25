import { defineConfig } from "@playwright/test";

/** Browser tests, run against the built site in ./out (npm run build first). */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  use: { baseURL: "http://localhost:4319", viewport: { width: 1360, height: 850 } },
  webServer: { command: "node e2e/serve.mjs", url: "http://localhost:4319", reuseExistingServer: !process.env.CI },
});
