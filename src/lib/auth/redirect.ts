import { roleHome, type AccessRole } from "./access";

const DEFAULT_ANALYST_PATH = "/analyst";
const MAX_REDIRECT_LENGTH = 200;

export const USER_REDIRECT_PREFIXES = [
  "/me",
  "/report",
  "/precheck",
  "/alerts",
  "/lookup",
  "/security-report",
] as const;

export interface SanitizeRedirectOptions {
  allowedPrefixes?: readonly string[];
  defaultPath?: string;
}

/**
 * Chuẩn hóa đường dẫn chuyển hướng sau đăng nhập.
 * Mặc định chỉ chấp nhận "/analyst" (giữ tương thích ngược).
 * Chặn open redirect, protocol-relative URL, backslash, scheme, ký tự điều khiển, và "..".
 */
export function sanitizeRedirectPath(
  input: string | null | undefined,
  options?: SanitizeRedirectOptions
): string {
  const allowedPrefixes = options?.allowedPrefixes ?? [DEFAULT_ANALYST_PATH];
  const defaultPath = options?.defaultPath ?? allowedPrefixes[0] ?? DEFAULT_ANALYST_PATH;

  if (!input || typeof input !== "string") {
    return defaultPath;
  }

  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_REDIRECT_LENGTH) {
    return defaultPath;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return defaultPath;
  }

  if (/[\x00-\x1f\x7f]/.test(trimmed) || /[\x00-\x1f\x7f]/.test(decoded)) {
    return defaultPath;
  }

  if (
    trimmed.includes("\\") ||
    decoded.includes("\\") ||
    decoded.startsWith("//") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded) ||
    decoded.includes("..")
  ) {
    return defaultPath;
  }

  for (const prefix of allowedPrefixes) {
    if (
      trimmed === prefix ||
      trimmed.startsWith(`${prefix}/`) ||
      trimmed.startsWith(`${prefix}?`)
    ) {
      return trimmed;
    }
  }

  return defaultPath;
}

/** Chỉ giữ đường dẫn quay lại nằm trong không gian của vai trò đã xác thực. */
export function redirectForRole(role: Exclude<AccessRole, "anonymous">, from?: string | null): string {
  const home = roleHome(role);
  const prefixes = role === "analyst" ? ["/analyst", "/practice"] : [home];
  const redirect = sanitizeRedirectPath(from, { allowedPrefixes: prefixes, defaultPath: home });
  return redirect.split("?")[0].replace(/\/$/, "") === "/analyst/login" ? home : redirect;
}
