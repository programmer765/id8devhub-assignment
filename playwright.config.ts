import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:14173";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    trace: "retain-on-failure",
    reducedMotion: "reduce",
  },
  webServer: [
    {
      command: "node server/dist/index.js",
      env: { PORT: "15000" },
      url: "http://127.0.0.1:15000/health",
    },
    {
      command:
        "node client/node_modules/vite/bin/vite.js preview client --mode e2e --host 127.0.0.1 --port 14173 --strictPort",
      url: baseURL,
    },
  ],
});
