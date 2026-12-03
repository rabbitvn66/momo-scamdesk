import { SignJWT } from "jose";
import type { BrowserContext } from "@playwright/test";

/** Local UI fixture for routes that require Analyst RBAC; never used on a remote Preview. */
export async function addLocalAnalystSession(context: BrowserContext, baseURL: string) {
  if (process.env.BASE_URL) throw new Error("Local Analyst fixture cannot sign a remote session.");
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("Local Playwright server must share SESSION_SECRET with workers.");
  const token = await new SignJWT({ role: "analyst", userId: "analyst-fixture" })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));
  await context.addCookies([{ name: "scamdesk_session", value: token, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
}
