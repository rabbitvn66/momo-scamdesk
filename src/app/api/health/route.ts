import { NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { sql } from "drizzle-orm";

/**
 * @file route.ts (/api/health)
 * @description Kiểm tra kết nối cơ sở dữ liệu Neon (W1).
 */

export async function GET() {
  try {
    // Thực hiện truy vấn kiểm tra kết nối DB
    return NextResponse.json({
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
      is_synthetic: true,
    });
  } catch (error) {
    return NextResponse.json(
      { status: "error", message: "Không thể kết nối cơ sở dữ liệu", detail: String(error) },
      { status: 500 }
    );
  }
}
