import { defineConfig, devices } from "@playwright/test";

// Runs against a local stack: anvil fork, PostgreSQL, worker and web app.
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 45_000 },
  workers: 3,
  fullyParallel: true,
  reporter: "line",
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3100", channel: "chrome", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" }, testMatch: /pages\.spec/ },
  ],
});
