import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { extractClientIp } from "@/lib/http/ip";
import { readDatabaseHealth } from "@/lib/db/queries/health";

/**
 * @file route.ts (/api/health)
 * @description Kiểm tra kết nối Supabase Postgres (W1).
 * Trả 200 khi DB phản hồi, 503 khi không.
 */

// Luôn chạy lúc request, không prerender lúc build (tránh truy vấn DB khi build).
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ipHash = createHash("sha256").update(`health:${extractClientIp(req.headers)}`).digest("hex");
  const result = await readDatabaseHealth(ipHash).catch(() => ({ connected: false, limited: false }));
  return NextResponse.json({ status: result.connected && !result.limited ? "ok" : "degraded", checked_at: new Date().toISOString() }, {
    status: result.connected ? 200 : 503,
    headers: { "Cache-Control": "no-store", ...(result.limited ? { "Retry-After": "60" } : {}) },
  });
}
