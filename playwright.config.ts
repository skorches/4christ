import { defineConfig } from "@playwright/test";
import { randomBytes } from "node:crypto";

// This secret is generated only for a disposable loopback test server. There is
// no test login endpoint or trusted identity header in the application.
const secret = process.env.CARE_BROWSER_SECRET ?? randomBytes(32).toString("base64url");
process.env.CARE_BROWSER_SECRET = secret;

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  outputDir: ".test-runtime/browser-results",
  use: {
    baseURL: "http://127.0.0.1:3102",
    browserName: "chromium",
    ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3102",
    url: "http://127.0.0.1:3102/signin",
    reuseExistingServer: false,
    env: {
      AUTH_SECRET: secret,
      AUTH_URL: "http://127.0.0.1:3102",
      AUTH_TRUST_HOST: "true",
      AUTH_GOOGLE_ID: "local-browser-test",
      AUTH_GOOGLE_SECRET: "local-browser-test-provider",
      ADMIN_EMAILS: "admin@4christ.test",
      ADVISER_EMAILS: "",
      TURSO_DATABASE_URL: "file:.test-runtime/browser-unused.db",
      TURSO_AUTH_TOKEN: "",
      NEXT_TELEMETRY_DISABLED: "1",
      VERCEL: "",
    },
    timeout: 30000,
  },
});
