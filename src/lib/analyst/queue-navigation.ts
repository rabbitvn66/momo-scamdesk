// Store only recognized queue parameters, never accept an arbitrary return URL.
const FILTER_KEYS = ["q", "status", "family", "source", "owner", "sort", "page"] as const;
export function queueReturnQuery(query: string, page?: number): string {
  const input = new URLSearchParams(query);
  const output = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = input.get(key);
    if (value && value.length <= (key === "q" ? 120 : 80)) output.set(key,value);
  }
  if (page !== undefined && Number.isSafeInteger(page) && page >= 1) output.set("page",String(page));
  return output.toString();
}
export function queueCaseHref(id: string, query: string, page?: number): string {
  const filters = queueReturnQuery(query,page);
  return "/analyst/cases/" + encodeURIComponent(id) + (filters ? "?" + new URLSearchParams({queue:filters}).toString() : "");
}
export function queueReturnHref(query: string | null): string {
  const safe = queueReturnQuery(query ?? "");
  return safe ? "/analyst?" + safe : "/analyst";
}
