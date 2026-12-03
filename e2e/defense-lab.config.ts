import { defineConfig } from "@playwright/test";
import base from "../playwright.config";
import { assertDefenseTestDatabase } from "./defense-lab-isolation";

if (process.env.E2E_WITH_DB === "1") assertDefenseTestDatabase();
if (process.env.BASE_URL) throw new Error("Defense Lab test local không chấp nhận BASE_URL.");
export default defineConfig({
  ...base, testDir: ".", testMatch: "*.spec.ts", reporter: "list",
  use: { ...base.use, baseURL: "http://localhost:3036", trace: "off" },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3036",
    url: "http://localhost:3036", reuseExistingServer: false,
    env: { SESSION_SECRET: process.env.SESSION_SECRET! }, timeout: 120000,
  },
});
