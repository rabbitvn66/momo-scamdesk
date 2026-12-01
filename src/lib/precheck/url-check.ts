export interface UrlFinding {
  host: string;
  signals: string[];
}

export const DEFAULT_URL_SHORTENERS: ReadonlySet<string> = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "goo.gl",
  "ow.ly",
  "is.gd",
  "buff.ly",
  "rebrand.ly",
  "shorturl.at",
]);

const URL_TOKEN_REGEX = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const TRAILING_PUNCT_REGEX = /[.,;:!?)"'\]]+$/;
const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;

export function extractUrls(memo: string): string[] {
  if (!memo || typeof memo !== "string") return [];
  const matches = memo.match(URL_TOKEN_REGEX) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const rawMatch of matches) {
    const cleaned = rawMatch.replace(TRAILING_PUNCT_REGEX, "").trim();
    if (!cleaned || cleaned.length > 500) continue;
    const normalized = cleaned.toLowerCase().startsWith("www.")
      ? `https://${cleaned}`
      : cleaned;
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
      if (result.length >= 3) break;
    }
  }

  return result;
}

export function analyzeUrl(
  raw: string,
  opts?: {
    assumeHostIfNoScheme?: boolean;
    shorteners?: ReadonlySet<string>;
  }
): UrlFinding | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const assumedScheme = Boolean(opts?.assumeHostIfNoScheme && !hasScheme);
  const toParse = assumedScheme ? `https://${trimmed}` : trimmed;

  let parsed: URL;
  try {
    parsed = new URL(toParse);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (!host) return null;

  const signals: string[] = [];
  const labels = host.split(".").filter(Boolean);
  const firstLabel = labels[0] ?? "";
  const shorteners = opts?.shorteners ?? DEFAULT_URL_SHORTENERS;

  if (IPV4_REGEX.test(host) || host.startsWith("[") || host.includes(":")) {
    signals.push("url_ip_host");
  }
  if (labels.some((label) => label.startsWith("xn--"))) {
    signals.push("url_punycode");
  }
  if (parsed.username !== "" || parsed.password !== "") {
    signals.push("url_userinfo");
  }
  if ((firstLabel.match(/-/g)?.length ?? 0) >= 3) {
    signals.push("url_many_hyphens");
  }
  if (labels.length >= 5) {
    signals.push("url_deep_subdomain");
  }
  if (shorteners.has(host)) {
    signals.push("url_shortener");
  }
  if (!assumedScheme && parsed.protocol === "http:") {
    signals.push("url_not_https");
  }
  if (parsed.port !== "" && parsed.port !== "80" && parsed.port !== "443") {
    signals.push("url_nonstandard_port");
  }

  return { host, signals };
}

export function confirmedHostCandidates(host: string): string[] {
  const clean = host.toLowerCase().replace(/\.+$/, "");
  const labels = clean.split(".").filter(Boolean);
  const candidates: string[] = [];

  for (let i = 0; i <= labels.length - 2; i += 1) {
    candidates.push(labels.slice(i).join("."));
    if (candidates.length >= 12) break;
  }

  return candidates;
}

export function defang(host: string): string {
  return host.replace(/\./g, "[.]");
}
