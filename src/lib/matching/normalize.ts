/**
 * @file normalize.ts
 * @description Chuẩn hóa định danh (số tài khoản, số điện thoại, domain/url) bằng hàm thuần xác định (W7, TI-01).
 * 
 * Nguyên tắc bất biến:
 * - Hoàn toàn xác định (deterministic) và độc lập với LLM.
 * - Không biến một giá trị không hợp lệ (rác, quá ngắn, quá dài) thành một định danh trông có vẻ hợp lệ.
 * - Giữ giá trị nguyên bản riêng biệt với giá trị chuẩn hóa.
 * - Kiểm tra chặt chẽ đầu vào rỗng, ký tự đặc biệt, biên và định dạng.
 */

export interface NormalizationResult {
  raw: string;
  normalized: string;
  isValid: boolean;
  type: "account" | "phone" | "url" | "domain";
}

/**
 * Chuẩn hóa số điện thoại Việt Nam:
 * - Hỗ trợ các đầu số: 03, 05, 07, 08, 09 (10 chữ số) hoặc số cố định (10-11 chữ số).
 * - Chuyển +84, 84xxxx thành 0xxxx.
 * - Nếu không đủ hoặc thừa chữ số so với quy chuẩn số điện thoại VN -> đánh dấu isValid = false.
 */
export function normalizePhone(phone: string): string {
  if (!phone || typeof phone !== "string") return "";

  // Định danh synthetic (DEMO-PHONE-xxxx): xử lý riêng, không đi qua luồng số thật
  const upper = phone.trim().toUpperCase();
  if (upper.startsWith("DEMO-")) {
    const cleanedDemo = upper.replace(/[^A-Z0-9-]/g, "");
    return cleanedDemo.length >= 5 ? cleanedDemo : "";
  }

  // Loại bỏ khoảng trắng, dấu gạch nối, dấu chấm, ngoặc đơn
  const cleaned = phone.replace(/[\s\-().]/g, "");

  let normalized = cleaned;
  if (normalized.startsWith("+84")) {
    normalized = "0" + normalized.slice(3);
  } else if (normalized.startsWith("84") && normalized.length >= 11) {
    normalized = "0" + normalized.slice(2);
  }

  // Kiểm tra chỉ chứa các chữ số
  if (!/^\d+$/.test(normalized)) {
    return "";
  }

  // Số điện thoại di động Việt Nam chuẩn: 10 chữ số bắt đầu bằng 0[3|5|7|8|9]
  // Số cố định: 10-11 chữ số bắt đầu bằng 02
  const isValidVnPhone =
    /^(03|05|07|08|09)\d{8}$/.test(normalized) ||
    /^02\d{8,9}$/.test(normalized);

  return isValidVnPhone ? normalized : "";
}

/**
 * Chuẩn hóa số tài khoản ngân hàng:
 * - Bỏ khoảng trắng, dấu phân cách ".", "-", viết hoa chữ cái nếu có (như DEMO-ACC-xxxx).
 * - Phải có độ dài hợp lệ (thông thường từ 6 đến 24 ký tự).
 * - Không chấp nhận chuỗi rỗng hoặc chỉ toàn ký tự phân cách.
 */
export function normalizeAccount(account: string): string {
  if (!account || typeof account !== "string") return "";

  const trimmed = account.trim().toUpperCase();
  if (trimmed.length === 0) return "";

  // Nếu là định danh synthetic dạng DEMO-ACC-...
  if (trimmed.startsWith("DEMO-")) {
    const cleanedDemo = trimmed.replace(/[^A-Z0-9-]/g, "");
    return cleanedDemo.length >= 5 ? cleanedDemo : "";
  }

  // Tài khoản ngân hàng thật: loại bỏ dấu chấm, gạch ngang, khoảng trắng
  const cleaned = trimmed.replace(/[\s.-]/g, "");

  // Kiểm tra chỉ chứa số và chữ cái (đa số tài khoản chỉ chứa số hoặc số+chữ)
  if (!/^[A-Z0-9]+$/.test(cleaned)) {
    return "";
  }

  // Độ dài hợp lệ của tài khoản ngân hàng (6 - 24 ký tự)
  if (cleaned.length < 6 || cleaned.length > 24) {
    return "";
  }

  return cleaned;
}

/**
 * Chuẩn hóa Domain và URL:
 * - Tách bỏ giao thức (http://, https://), port, path, query params, trailing slash.
 * - Chuyển về chữ thường, bỏ tiền tố www.
 * - Kiểm tra định dạng hostname hợp lệ (có chứa dấu chấm, không chứa ký tự cấm).
 */
export function normalizeDomain(urlOrDomain: string): string {
  if (!urlOrDomain || typeof urlOrDomain !== "string") return "";

  const trimmed = urlOrDomain.trim().toLowerCase();
  if (trimmed.length === 0) return "";

  try {
    let parsedString = trimmed;
    if (!parsedString.startsWith("http://") && !parsedString.startsWith("https://")) {
      parsedString = "https://" + parsedString;
    }

    const parsed = new URL(parsedString);
    let host = parsed.hostname.toLowerCase();

    // Loại bỏ www.
    if (host.startsWith("www.")) {
      host = host.slice(4);
    }

    // Kiểm tra định dạng host hợp lệ
    // Hostname phải có ít nhất một dấu chấm (ví dụ: example.com, demo.example)
    // hoặc là localhost
    if (!host.includes(".") && host !== "localhost") {
      return "";
    }

    // Kiểm tra ký tự hợp lệ trong domain
    if (!/^[a-z0-9.-]+$/.test(host) || host.startsWith(".") || host.endsWith(".")) {
      return "";
    }

    return host;
  } catch {
    return "";
  }
}

/**
 * Chuẩn hóa thực thể đa năng dựa trên EntityType.
 */
export function normalizeEntityValue(
  type: "account" | "phone" | "url" | "domain",
  raw: string
): { raw: string; normalized: string; isValid: boolean; type: "account" | "phone" | "url" | "domain" } {
  const trimmedRaw = (raw || "").trim();
  let normalized = "";

  switch (type) {
    case "phone":
      normalized = normalizePhone(trimmedRaw);
      break;
    case "account":
      normalized = normalizeAccount(trimmedRaw);
      break;
    case "domain":
    case "url":
      normalized = normalizeDomain(trimmedRaw);
      break;
    default:
      normalized = trimmedRaw;
  }

  const isValid = normalized.length > 0;
  return {
    raw: trimmedRaw,
    normalized: isValid ? normalized : trimmedRaw,
    isValid,
    type,
  };
}

/**
 * Che giấu một phần định danh để hiển thị an toàn (Masking).
 */
export function maskIdentifier(val: string): string {
  if (!val || typeof val !== "string") return "****";
  const trimmed = val.trim();
  if (trimmed.length <= 4) return "****";

  const partLen = Math.min(4, Math.floor(trimmed.length / 3));
  const start = trimmed.slice(0, partLen);
  const end = trimmed.slice(-partLen);
  return `${start}***${end}`;
}
