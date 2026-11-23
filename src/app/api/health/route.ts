import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

/**
 * @file route.ts (/api/health)
 * @description Kiểm tra kết nối Supabase Postgres (W1).
 * Trả 200 khi DB phản hồi, 503 khi không.
 */

// Luôn chạy lúc request, không prerender lúc build (tránh truy vấn DB khi build).
export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();
  try {
    await db.execute(sql`select 1`);
    return NextResponse.json({
      status: "ok",
      database: "connected",
      timestamp,
      is_synthetic: true,
    });
  } catch (error) {
    console.error("[health] db error:", error);
    return NextResponse.json(
      {
        status: "error",
        database: "unreachable",
        message: "Không thể kết nối cơ sở dữ liệu",
        timestamp,
        is_synthetic: true,
      },
      { status: 503 }
    );
  }
}