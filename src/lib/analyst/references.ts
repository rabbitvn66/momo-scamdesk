/** Short references are display/search aids, not unique primary keys. */
export function shortReference(prefix: string, id: string): string {
  return prefix + "-" + id.replace(/-/g, "").slice(-8).toUpperCase();
}
export function caseReference(id: string): string { return shortReference("HS", id); }
export function parseShortReference(value: string): { prefix: string; suffix: string } | null {
  const match = /^([A-Z]{2})-([0-9A-F]{4,8})$/i.exec(value.trim());
  return match ? { prefix: match[1].toUpperCase(), suffix: match[2].toLowerCase() } : null;
}
export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export const auditTargetPrefixes: Record<string, string> = { case: "HS", owner_action_package: "GD", case_link: "LK", advisory: "BT", security_alert: "CB", security_report: "SC" };
export function auditTargetReference(type: string, id: string): string {
  return shortReference(auditTargetPrefixes[type] ?? "DT", id);
}
