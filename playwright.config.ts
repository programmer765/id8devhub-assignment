import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:15000";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: "retain-on-failure",
    reducedMotion: "reduce",
  },
  webServer: {
    command: "node server/dist/index.js",
    env: { PORT: "15000", NODE_ENV: "production" },
    url: baseURL + "/health",
  },
});
