import { BODY_LIMITS, readJsonBodyOrError } from "@/lib/http/body";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { AdvisoryContentSchema } from "@/lib/advisories/content";
import { editorialIssue } from "@/lib/advisories/editorial";
import { lintAdvisoryContent, lintAdvisoryTitle } from "@/lib/advisories/lint";
import { createAdvisory, listAdvisories } from "@/lib/db/queries/advisories";
import {
  ADVISORY_AUDIENCES,
  ADVISORY_CATEGORIES,
  ADVISORY_STATUSES,
  type AdvisoryAudience,
  type AdvisoryCategory,
  type AdvisoryStatus,
} from "@/lib/db/schema";

const CreateManualAdvisorySchema = z.object({
  title: z.string().trim().min(5).max(160),
  audience: z.enum(ADVISORY_AUDIENCES).default("public"),
  category: z.enum(ADVISORY_CATEGORIES).default("fraud"),
  scenario_family: z.string().max(64).nullable().default(null),
  content: AdvisoryContentSchema,
});

export async function GET(req: NextRequest) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const { searchParams } = new URL(req.url);
  const statusParam = searchParams.get("status");
  const audienceParam = searchParams.get("audience");
  const categoryParam = searchParams.get("category");
  const page = z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  }).safeParse({ limit: searchParams.get("limit") ?? undefined, offset: searchParams.get("offset") ?? undefined });
  if (!page.success) return createErrorResponse("invalid_input", "Tham số phân trang không hợp lệ.");

  const status =
    statusParam && (ADVISORY_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as AdvisoryStatus)
      : undefined;
  const audience =
    audienceParam && (ADVISORY_AUDIENCES as readonly string[]).includes(audienceParam)
      ? (audienceParam as AdvisoryAudience)
      : undefined;
  const category =
    categoryParam && (ADVISORY_CATEGORIES as readonly string[]).includes(categoryParam)
      ? (categoryParam as AdvisoryCategory)
      : undefined;

  const res = await listAdvisories({ status, audience, category, ...page.data });
  if (!res.ok) {
    return createErrorResponse("db_unavailable", "Bảng advisories chưa sẵn sàng.");
  }

  return NextResponse.json({ items: res.items });
}

export async function POST(req: NextRequest) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const bodyRead = await readJsonBodyOrError(req, BODY_LIMITS.contentEdit, { invalid: "Dữ liệu JSON không hợp lệ." });
  if (!bodyRead.ok) return bodyRead.response;
  const body: unknown = bodyRead.body;

  const parsed = CreateManualAdvisorySchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  const editorial = editorialIssue("manual", parsed.data.content, null);
  if (editorial) return createErrorResponse("invalid_input", editorial);
  const lintIssues = [...lintAdvisoryContent(parsed.data.content), ...lintAdvisoryTitle(parsed.data.title)];
  if (lintIssues.length > 0) {
    return createErrorResponse(
      "invalid_input",
      `Nội dung vi phạm quy tắc an toàn: ${lintIssues[0]?.message_vi}`
    );
  }

  const dedupeKey = `manual:${crypto.randomUUID()}`;
  const created = await createAdvisory({
    dedupe_key: dedupeKey,
    status: "draft",
    audience: parsed.data.audience,
    category: parsed.data.category,
    origin: "manual",
    scenario_family: parsed.data.scenario_family,
    title: parsed.data.title,
    content: parsed.data.content as unknown as Record<string, unknown>,
    created_by: session.userId ?? "analyst",
  }, { event: { action: "advisory_drafted", analystId: session.userId ?? "analyst" } });

  if (!created.ok || !created.item) {
    return createErrorResponse("db_unavailable", "Không thể tạo bản nháp cảnh báo.");
  }

  return NextResponse.json({ success: true, item: created.item }, { status: 201 });
}
