import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { discardUnprocessedCase, getCasesQueue, insertCase, updateCaseStatusDegraded } from "@/lib/db/queries/cases";
import { insertCaseFile } from "@/lib/db/queries/caseFiles";
import { processCase } from "@/lib/cases/process";
import { buildReporterReview } from "@/lib/cases/review";
import { hashIp, checkRateLimit } from "@/lib/ratelimit";
import { extractClientIp } from "@/lib/http/ip";
import { validateImageUpload, createUploadErrorResponse, DEFAULT_MAX_UPLOAD_BYTES } from "@/lib/uploads/validate";
import { readBoundedBytes } from "@/lib/http/body";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { recordSecurityEvent } from "@/lib/security/events";
import { detectInjectionSignals } from "@/lib/security/injection";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
export const maxDuration = 60;

const TEXT_MAX_CHARS = 5000;
const FORM_MAX_BYTES = DEFAULT_MAX_UPLOAD_BYTES + 64 * 1024;

/**
 * @file route.ts (/api/cases)
 * @description
 * - POST: Anonymous tạo ca mới (văn bản và/hoặc ảnh synthetic) -> trả về id + access_token, status, review.
 * - GET: Analyst xem danh sách ca trong hàng đợi sắp theo urgency_score DESC, created_at DESC.
 */

const CasesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(["all", "processing", "needs_confirmation", "ready", "in_progress", "closed", "degraded"]).default("all"),
  family: z.string().trim().max(64).default("all"),
  source: z.enum(["non_sim", "all", "reporter", "seed", "sim"]).default("non_sim"),
  owner: z.string().trim().max(80).default("all"),
  sort: z.enum(["priority", "newest", "oldest", "amount"]).default("priority"),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(req: NextRequest) {
  const analystGuard = await requireAnalyst();
  if (analystGuard instanceof NextResponse) {
    return analystGuard;
  }

  const sp = req.nextUrl.searchParams;
  const parsed = CasesQuerySchema.safeParse({
    q: sp.get("q") ?? undefined,
    status: sp.get("status") ?? undefined,
    family: sp.get("family") ?? undefined,
    source: sp.get("source") ?? undefined,
    owner: sp.get("owner") ?? undefined,
    sort: sp.get("sort") ?? undefined,
    page: sp.get("page") ?? undefined,
    pageSize: sp.get("pageSize") ?? undefined,
  });

  if (!parsed.success) {
    return createErrorResponse("invalid_input", "Tham số lọc hàng đợi không hợp lệ");
  }

  try {
    const result = await getCasesQueue(parsed.data);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return createErrorResponse("db_unavailable", "Chưa tải được hàng đợi ca. Vui lòng thử lại sau.");
  }
}

export async function POST(req: NextRequest) {
  if (req.signal.aborted) return createErrorResponse("invalid_input", "Yêu cầu đã bị hủy. Vui lòng thử lại.");
  // 1. Rate limiting theo IP
  const clientIp = extractClientIp(req.headers, "127.0.0.1");

  const ipHash = hashIp(clientIp);
  const rateLimitResult = await checkRateLimit(`report:${ipHash}`);
  if (!rateLimitResult.allowed) {
    const retryAfter = Math.max(1, Math.ceil((rateLimitResult.resetAt.getTime() - Date.now()) / 1000));
    await recordSecurityEvent({
      code: "sec_rate_limited",
      ipHash,
      meta: { scope: "report" },
    });
    return createRateLimitResponse(retryAfter);
  }

  // 2. Parse form-data
  // Giới hạn byte trước khi parse: ảnh tối đa 2 MB + văn bản tối đa 5000 ký tự + phần đệm multipart.
  const formBounded = await readBoundedBytes(req, FORM_MAX_BYTES);
  if (!formBounded.ok) {
    if (formBounded.code === "too_large") {
      return createErrorResponse("too_large", "Dữ liệu gửi lên vượt quá giới hạn cho phép.");
    }
    return createErrorResponse("invalid_input", "Dữ liệu gửi lên không đúng định dạng multipart/form-data");
  }
  let formData: FormData;
  try {
    formData = await new Response(formBounded.bytes, {
      headers: { "content-type": req.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu gửi lên không đúng định dạng multipart/form-data");
  }

  const textEntry = formData.get("text");
  const imageEntry = formData.get("image");

  const rawText = typeof textEntry === "string" ? textEntry.trim() : "";
  const hasText = rawText.length > 0;
  const hasImage = imageEntry instanceof Blob && imageEntry.size > 0;

  if (!hasText && !hasImage) {
    return createErrorResponse("invalid_input", "Vui lòng cung cấp nội dung báo cáo dạng văn bản hoặc tệp ảnh đính kèm");
  }

  if (hasText && rawText.length > TEXT_MAX_CHARS) {
    return createErrorResponse("invalid_input", `Nội dung văn bản vượt quá giới hạn cho phép (${TEXT_MAX_CHARS} ký tự)`);
  }

  // 3. Xử lý ảnh nếu có
  let imageBuffer: Buffer | null = null;
  let imageMime: string | null = null;
  let imageSize = 0;

  if (hasImage && imageEntry instanceof Blob) {
    const arrayBuffer = await imageEntry.arrayBuffer();
    imageBuffer = Buffer.from(arrayBuffer);
    const declaredMime = imageEntry.type || undefined;

    const validation = validateImageUpload({
      declaredMime,
      bytes: imageBuffer,
    });

    if (!validation.ok) {
      await recordSecurityEvent({
        code: "sec_upload_rejected",
        ipHash,
        meta: { scope: "report" },
      });
      return createUploadErrorResponse(validation);
    }

    imageMime = validation.mimeType;
    imageSize = validation.sizeBytes;
  }

  // 4. Sinh access_token và lưu SHA-256 hash
  const rawAccessToken = crypto.randomBytes(32).toString("base64url");
  const hashedToken = crypto.createHash("sha256").update(rawAccessToken).digest("hex");

  if (hasText && detectInjectionSignals(rawText).length > 0) {
    await recordSecurityEvent({
      code: "sec_injection_suspected",
      ipHash,
      meta: { scope: "report" },
    });
  }

  // 5. Lưu case vào DB
  let newCaseId: string | undefined;
  try {
    newCaseId = await insertCase({
      source: "reporter",
      is_synthetic: true,
      status: "processing",
      raw_text: hasText ? rawText : undefined,
      access_token: hashedToken,
    });

    if (imageBuffer && imageMime) {
      const deleteAfter = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 giờ sau
      await insertCaseFile({
        case_id: newCaseId,
        mime_type: imageMime,
        size_bytes: imageSize,
        data: imageBuffer,
        delete_after: deleteAfter,
      });
    }
  } catch {
    if (newCaseId) await discardUnprocessedCase(newCaseId).catch(() => {});
    console.error("[Create Case DB Error]");
    return createErrorResponse("db_unavailable", "Không thể lưu hồ sơ ca vào cơ sở dữ liệu");
  }

  // 6. Ghi nhật ký audit
  const inputType = hasText && hasImage ? "text+image" : hasImage ? "image" : "text";
  await audit({
    actor: "reporter",
    action: "create_case",
    targetType: "case",
    targetId: newCaseId,
    detail: { inputType },
  });

  // 7. Chạy xử lý trích xuất AI
  try {
    await processCase(newCaseId);
  } catch {
    try {
      await updateCaseStatusDegraded(newCaseId);
    } catch {
      return createErrorResponse("db_unavailable", "Không thể cập nhật hồ sơ ca. Vui lòng thử lại sau.");
    }
  }

  // 8. Tạo review object cho reporter
  let review;
  try {
    review = await buildReporterReview(newCaseId);
  } catch {
    return createErrorResponse("db_unavailable", "Không thể đọc hồ sơ ca. Vui lòng thử lại sau.");
  }

  return NextResponse.json(
    {
      id: newCaseId,
      access_token: rawAccessToken, // Chỉ trả về 1 lần duy nhất lúc tạo
      status: review.status,
      review,
    },
    { status: 201 }
  );
}
