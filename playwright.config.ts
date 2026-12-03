import { defineConfig, devices } from "@playwright/test";
import { loadEnvConfig } from "@next/env";
import { randomBytes } from "node:crypto";

// Ứng dụng/test tự nạp cấu hình; không đọc hoặc in nội dung .env*.
loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
// Next dev redirects through localhost; keep browser cookies on that origin.
const port = process.env.PLAYWRIGHT_PORT || "3000";
const baseURL = process.env.BASE_URL || `http://localhost:${port}`;
// Chỉ tiến trình test local: ký phiên W14 khi chưa có cấu hình. Không ghi file,
// không giả lập DB/Gemini và không làm smoke P0 được đánh dấu đủ cấu hình.
const localSessionSecret = process.env.SESSION_SECRET || randomBytes(32).toString("hex");
// Local role tests sign cookies with the same ephemeral key as the test server.
// Never substitute a key for a remote deployment.
if (!process.env.BASE_URL) process.env.SESSION_SECRET = localSessionSecret;

export default defineConfig({
  testDir: "./e2e",
  // Smoke dùng chung DB/quota AI: chạy tuần tự để tránh tranh chấp và cold start.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: "html",
  // Luồng thật có truy vấn Supabase tuần tự và cold start của Next dev.
  expect: { timeout: 30000 },
  use: {
    baseURL,
    // Luồng đăng nhập điền bí mật: không lưu chúng trong trace.
    trace: "off",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
          ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } }
          : {}),
        ...(process.platform === "win32" ? { channel: "msedge" } : {}),
      },
    },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
        url: baseURL,
        reuseExistingServer:
          !process.env.CI && process.env.E2E_WITH_DB !== "1" && Boolean(process.env.SESSION_SECRET),
        env: { SESSION_SECRET: localSessionSecret },
        timeout: 120000,
      },
});
