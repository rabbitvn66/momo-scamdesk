import { defineConfig } from "@playwright/test";
import base from "../playwright.config";
import { assertDefenseTestDatabase } from "./defense-lab-isolation";
import { register } from "tsx/cjs/api";

// Existing referral regression dynamically imports application TypeScript from Node.
// Reuse the installed tsx loader so nested CommonJS requires resolve @/* as well.
register();

if (process.env.E2E_WITH_DB === "1") assertDefenseTestDatabase();
if (process.env.BASE_URL) throw new Error("Defense Lab test local không chấp nhận BASE_URL.");
// Keep this local regression suite hermetic even if a developer has a Gemini key.
// Production AI success is covered separately; these DB tests assert genuine fallback.
process.env.GEMINI_API_KEY = "";
process.env.GEMINI_MODEL = "";
export default defineConfig({
  ...base, testDir: ".", testMatch: "*.spec.ts", reporter: "list", tsconfig: "../tsconfig.json",
  use: { ...base.use, baseURL: "http://localhost:3036", trace: "off" },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3036",
    url: "http://localhost:3036", reuseExistingServer: false,
    env: { SESSION_SECRET: process.env.SESSION_SECRET!, GEMINI_API_KEY: "", GEMINI_MODEL: "" }, timeout: 120000,
  },
});
