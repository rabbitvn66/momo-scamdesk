const DEFAULT_ANALYST_PATH = "/analyst";
const MAX_REDIRECT_LENGTH = 200;

/**
 * Chuẩn hóa đường dẫn chuyển hướng sau đăng nhập analyst.
 * Chỉ chấp nhận đường dẫn nội bộ bắt đầu bằng "/analyst" (hoặc "/analyst/..."),
 * chặn open redirect, protocol-relative URL, backslash, scheme, ký tự điều khiển, và "..".
 */
export function sanitizeRedirectPath(input: string | null | undefined): string {
  if (!input || typeof input !== "string") {
    return DEFAULT_ANALYST_PATH;
  }

  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_REDIRECT_LENGTH) {
    return DEFAULT_ANALYST_PATH;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return DEFAULT_ANALYST_PATH;
  }

  // Kiểm tra ký tự điều khiển / xuống dòng trên cả bản gốc và bản decode
  if (/[\x00-\x1f\x7f]/.test(trimmed) || /[\x00-\x1f\x7f]/.test(decoded)) {
    return DEFAULT_ANALYST_PATH;
  }

  // Chặn backslash, scheme, protocol-relative //, và path traversal ..
  if (
    trimmed.includes("\\") ||
    decoded.includes("\\") ||
    decoded.startsWith("//") ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded) ||
    decoded.includes("..")
  ) {
    return DEFAULT_ANALYST_PATH;
  }

  // Chỉ chấp nhận đúng "/analyst" hoặc "/analyst/..." hoặc "/analyst?..."
  if (
    trimmed === "/analyst" ||
    trimmed.startsWith("/analyst/") ||
    trimmed.startsWith("/analyst?")
  ) {
    return trimmed;
  }

  return DEFAULT_ANALYST_PATH;
}
