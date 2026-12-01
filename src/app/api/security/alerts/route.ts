import { NextRequest, NextResponse } from "next/server";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { listSecurityAlerts } from "@/lib/db/queries/securityAlerts";
import {
  SECURITY_ALERT_SEVERITIES,
  SECURITY_ALERT_STATUSES,
  type SecurityAlertSeverity,
  type SecurityAlertStatus,
} from "@/lib/db/schema";

export async function GET(req: NextRequest) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status");
  const severityParam = searchParams.get("severity");

  const status =
    statusParam && (SECURITY_ALERT_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as SecurityAlertStatus)
      : undefined;
  const severity =
    severityParam &&
    (SECURITY_ALERT_SEVERITIES as readonly string[]).includes(severityParam)
      ? (severityParam as SecurityAlertSeverity)
      : undefined;

  const res = await listSecurityAlerts({ status, severity });
  if (!res.ok) {
    return createErrorResponse(
      "db_unavailable",
      "Bảng cảnh báo bảo mật chưa sẵn sàng."
    );
  }

  return NextResponse.json({
    items: res.items,
    openCount: res.openCount,
  });
}
