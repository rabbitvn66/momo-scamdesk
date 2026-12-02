import { and, count, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import {
  advisories,
  type AdvisoryAudience,
  type AdvisoryCategory,
  type AdvisoryOrigin,
  type AdvisoryStatus,
} from "@/lib/db/schema";

export type AdvisoryRow = typeof advisories.$inferSelect;

export async function upsertSuggestedAdvisory(input: {
  dedupe_key: string;
  audience: AdvisoryAudience;
  category: AdvisoryCategory;
  origin: AdvisoryOrigin;
  scenario_family: string | null;
  title: string;
  content: Record<string, unknown>;
  evidence: Record<string, unknown>;
}): Promise<{ ok: boolean }> {
  try {
    await db
      .insert(advisories)
      .values({
        dedupe_key: input.dedupe_key,
        status: "suggested",
        audience: input.audience,
        category: input.category,
        origin: input.origin,
        scenario_family: input.scenario_family,
        title: input.title,
        content: input.content,
        evidence: input.evidence,
        created_by: "system",
      })
      .onConflictDoUpdate({
        target: advisories.dedupe_key,
        set: {
          title: sql`excluded.title`,
          evidence: sql`excluded.evidence`,
          updated_at: new Date(),
        },
        // Không ghi đè bản mà staff đã soạn/duyệt/từ chối/lưu trữ
        setWhere: eq(advisories.status, "suggested"),
      });

    return { ok: true };
  } catch {
    console.error("[Advisories Upsert Error]");
    return { ok: false };
  }
}

export async function countPendingAdvisories(): Promise<{
  ok: boolean;
  count: number;
}> {
  try {
    const rows = await db
      .select({ value: count() })
      .from(advisories)
      .where(inArray(advisories.status, ["suggested", "draft"]));
    return { ok: true, count: Number(rows[0]?.value ?? 0) };
  } catch {
    console.error("[Advisories CountPending Error]");
    return { ok: false, count: 0 };
  }
}

export async function listAdvisories(filters?: {
  status?: AdvisoryStatus;
  audience?: AdvisoryAudience;
  category?: AdvisoryCategory;
  limit?: number;
  offset?: number;
}): Promise<{ ok: boolean; items: AdvisoryRow[] }> {
  try {
    const conditions = [];
    if (filters?.status) conditions.push(eq(advisories.status, filters.status));
    if (filters?.audience) conditions.push(eq(advisories.audience, filters.audience));
    if (filters?.category) conditions.push(eq(advisories.category, filters.category));

    const items = await db
      .select()
      .from(advisories)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(advisories.updated_at))
      .limit(filters?.limit ?? 50)
      .offset(filters?.offset ?? 0);

    return { ok: true, items };
  } catch {
    console.error("[Advisories List Error]");
    return { ok: false, items: [] };
  }
}

export async function getAdvisoryById(
  id: string
): Promise<{ ok: boolean; item: AdvisoryRow | null }> {
  try {
    const rows = await db
      .select()
      .from(advisories)
      .where(eq(advisories.id, id))
      .limit(1);
    return { ok: true, item: rows[0] ?? null };
  } catch {
    console.error("[Advisories GetById Error]");
    return { ok: false, item: null };
  }
}

export async function createAdvisory(input: {
  dedupe_key: string;
  status: AdvisoryStatus;
  audience: AdvisoryAudience;
  category: AdvisoryCategory;
  origin: AdvisoryOrigin;
  scenario_family: string | null;
  title: string;
  content: Record<string, unknown>;
  evidence?: Record<string, unknown> | null;
  sources?: unknown[] | null;
  created_by: string;
  published_by?: string | null;
  published_at?: Date | null;
  expires_at?: Date | null;
}, options?: { skipDuplicate?: boolean }): Promise<{ ok: boolean; item: AdvisoryRow | null }> {
  try {
    const insert = db
      .insert(advisories)
      .values({
        dedupe_key: input.dedupe_key,
        status: input.status,
        audience: input.audience,
        category: input.category,
        origin: input.origin,
        scenario_family: input.scenario_family,
        title: input.title,
        content: input.content,
        evidence: input.evidence ?? null,
        sources: input.sources ?? null,
        created_by: input.created_by,
        published_by: input.published_by ?? null,
        published_at: input.published_at ?? null,
        expires_at: input.expires_at ?? null,
      });
    const rows = await (options?.skipDuplicate ? insert.onConflictDoNothing({ target: advisories.dedupe_key }) : insert).returning();
    return { ok: true, item: rows[0] ?? null };
  } catch {
    console.error("[Advisories Create Error]");
    return { ok: false, item: null };
  }
}

export async function updateAdvisory(
  id: string,
  params: Partial<{
    status: AdvisoryStatus;
    category: AdvisoryCategory;
    scenario_family: string | null;
    title: string;
    content: Record<string, unknown>;
    ai_meta: Record<string, unknown> | null;
    review_note: string | null;
    published_by: string | null;
    published_at: Date | null;
    expires_at: Date | null;
  }>,
  observed?: { status: AdvisoryStatus; updated_at: Date }
): Promise<{ ok: boolean; item: AdvisoryRow | null }> {
  try {
    const rows = await db
      .update(advisories)
      .set({
        ...params,
        updated_at: new Date(),
      })
      .where(observed ? and(eq(advisories.id, id), eq(advisories.status, observed.status), eq(advisories.updated_at, observed.updated_at)) : eq(advisories.id, id))
      .returning();
    return { ok: true, item: rows[0] ?? null };
  } catch {
    console.error("[Advisories Update Error]");
    return { ok: false, item: null };
  }
}

export async function listPublicFeedAdvisories(filters?: {
  category?: AdvisoryCategory;
  scenario_family?: string;
  limit?: number;
  offset?: number;
}): Promise<{ ok: boolean; items: AdvisoryRow[] }> {
  try {
    const now = new Date();
    const conditions = [
      eq(advisories.status, "published"),
      eq(advisories.audience, "public"),
      or(isNull(advisories.expires_at), gt(advisories.expires_at, now)),
    ];
    if (filters?.category) conditions.push(eq(advisories.category, filters.category));
    if (filters?.scenario_family) {
      conditions.push(eq(advisories.scenario_family, filters.scenario_family));
    }

    const items = await db
      .select()
      .from(advisories)
      .where(and(...conditions))
      .orderBy(desc(advisories.published_at))
      .limit(filters?.limit ?? 20)
      .offset(filters?.offset ?? 0);

    return { ok: true, items };
  } catch {
    console.error("[Advisories PublicFeed Error]");
    return { ok: false, items: [] };
  }
}
