import { NextResponse } from "next/server";
import { requireAnalyst } from "@/lib/auth/session";
import { readDatabaseHealth } from "@/lib/db/queries/health";
import { buildHealthDetails } from "@/lib/health/checks";

export const dynamic = "force-dynamic";
export async function GET() {
  const guard = await requireAnalyst();
  if (guard instanceof NextResponse) return guard;
  const database = await readDatabaseHealth().catch(() => ({ connected: false, limited: false, tables: null, counts: null }));
  return NextResponse.json(buildHealthDetails(process.env, database), { headers: { "Cache-Control": "no-store" } });
}
