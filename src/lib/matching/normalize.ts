/**
 * @file normalize.ts
 * @description Chuẩn hóa định danh (số tài khoản, số điện thoại, domain/url) bằng hàm thuần xác định (W7).
 */

export function normalizeAccount(account: string): string {
  return account.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}

export function normalizePhone(phone: string): string {
  let cleaned = phone.replace(/\D/g, "");
  if (cleaned.startsWith("84")) {
    cleaned = "0" + cleaned.slice(2);
  }
  return cleaned;
}

export function normalizeDomain(urlOrDomain: string): string {
  try {
    let parsed = urlOrDomain.trim().toLowerCase();
    if (!parsed.startsWith("http://") && !parsed.startsWith("https://")) {
      parsed = "https://" + parsed;
    }
    const host = new URL(parsed).hostname;
    return host.replace(/^www\./, "");
  } catch {
    return urlOrDomain.trim().toLowerCase();
  }
}

export function maskIdentifier(val: string): string {
  if (val.length <= 4) return "****";
  const start = val.slice(0, Math.min(4, Math.floor(val.length / 3)));
  const end = val.slice(-Math.min(4, Math.floor(val.length / 3)));
  return `${start}***${end}`;
}
