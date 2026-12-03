import { BODY_LIMITS, readJsonBodyOrError } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { requireAnalyst } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { extractClientIp } from "@/lib/http/ip";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { recordSecurityEvent } from "@/lib/security/events";
import { detectInjectionSignals } from "@/lib/security/injection";
import {
  detectSecretLikeContent,
  SecurityReportInputSchema,
} from "@/lib/security/report-input";
import {
  countNewSecurityReports,
  countNewSecurityReportsBySubject,
  createSecurityReport,
  listSecurityReports,
} from "@/lib/db/queries/securityReports";
import {
  SECURITY_REPORT_CATEGORIES,
  SECURITY_REPORT_STATUSES,
  type SecurityReportCategory,
  type SecurityReportStatus,
} from "@/lib/db/schema";

const SECURITY_REPORT_RATE_LIMIT_PER_HOUR = 3;
const MAX_GLOBAL_NEW_REPORTS = 300;
const MAX_SUBJECT_NEW_REPORTS = 5;

export async function POST(req: NextRequest) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const clientIp = extractClientIp(req.headers, "unknown");
  const ipHash = hashIp(clientIp);
  const ip12 = ipHash.slice(0, 12);

  const rateLimit = await checkRateLimit(
    `sec_report:${ipHash}`,
    SECURITY_REPORT_RATE_LIMIT_PER_HOUR
  );
  if (!rateLimit.allowed) {
    await recordSecurityEvent({
      code: "sec_rate_limited",
      ipHash,
      meta: { scope: "security_report" },
    });
    const retryAfter = Math.max(
      1,
      Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
    );
    return createRateLimitResponse(retryAfter);
  }

  const bodyRead = await readJsonBodyOrError(req, BODY_LIMITS.securityReport, { invalid: "Dữ liệu JSON không hợp lệ." });
  if (!bodyRead.ok) return bodyRead.response;
  const body: unknown = bodyRead.body;

  const parsed = SecurityReportInputSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  // Honeypot: nếu điền thì trả 200 giả thành công nhưng KHÔNG lưu
  if (parsed.data.website.trim().length > 0) {
    console.warn("[SecurityReport Honeypot Triggered]");
    return NextResponse.json({
      success: true,
      reference: "00000000",
      message: "Đã ghi nhận; không có phản hồi tự động hay cam kết xử lý.",
    });
  }

  const secretMatches = detectSecretLikeContent(parsed.data.description);
  if (secretMatches.length > 0) {
    return NextResponse.json(
      {
        error: {
          code: "invalid_input",
          message: "Có vẻ nội dung chứa thông tin bí mật; hãy xóa trước khi gửi.",
        },
      },
      { status: 422 }
    );
  }

  const [globalNew, subjectNew] = await Promise.all([
    countNewSecurityReports(),
    countNewSecurityReportsBySubject(ip12),
  ]);

  if (!globalNew.ok || !subjectNew.ok) {
    return createErrorResponse("db_unavailable", "Tạm thời chưa nhận báo cáo.");
  }

  if (
    globalNew.count >= MAX_GLOBAL_NEW_REPORTS ||
    subjectNew.count >= MAX_SUBJECT_NEW_REPORTS
  ) {
    return createErrorResponse(
      "degraded",
      "Tạm thời không nhận thêm báo cáo. Vui lòng thử lại sau."
    );
  }

  const created = await createSecurityReport({
    category: parsed.data.category,
    area: parsed.data.area,
    reporter_severity: parsed.data.reporter_severity,
    description: parsed.data.description,
    subject_key: ip12,
  });

  if (!created.ok || !created.id) {
    return createErrorResponse("db_unavailable", "Tạm thời chưa nhận báo cáo.");
  }

  if (detectInjectionSignals(parsed.data.description).length > 0) {
    await recordSecurityEvent({
      code: "sec_injection_suspected",
      ipHash,
      meta: { scope: "security_report" },
    });
  }

  try {
    await audit({
      actor: "reporter",
      action: "security_report_submitted",
      targetType: "security_report",
      targetId: created.id,
      detail: {
        report_id: created.id,
        category: parsed.data.category,
        area: parsed.data.area,
        ip: ip12,
      },
    });
  } catch {
    console.error("[SecurityReport Audit Error]");
  }

  return NextResponse.json(
    {
      success: true,
      reference: created.id.slice(0, 8),
      message: "Đã ghi nhận; không có phản hồi tự động hay cam kết xử lý.",
    },
    { status: 201 }
  );
}

export async function GET(req: NextRequest) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status");
  const categoryParam = searchParams.get("category");
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") ?? 50)));
  const offset = Math.max(0, Number(searchParams.get("offset") ?? 0));

  const status =
    statusParam && (SECURITY_REPORT_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as SecurityReportStatus)
      : undefined;
  const category =
    categoryParam &&
    (SECURITY_REPORT_CATEGORIES as readonly string[]).includes(categoryParam)
      ? (categoryParam as SecurityReportCategory)
      : undefined;

  const res = await listSecurityReports({ status, category, limit, offset });
  if (!res.ok) {
    return createErrorResponse(
      "db_unavailable",
      "Bảng báo cáo sự cố bảo mật chưa sẵn sàng."
    );
  }

  return NextResponse.json({
    items: res.items,
    newCount: res.newCount,
  });
}
