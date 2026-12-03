import { z } from "zod";
import { adminResponse, readLabBody } from "@/lib/defense-lab/http";
import { DEFENSE_FIXTURES } from "@/lib/defense-lab/fixtures";
import { readLabSnapshot } from "@/lib/db/queries/defense-lab";
import { createRun } from "@/lib/defense-lab/service";
import { ModeSchema } from "@/lib/defense-lab/model";

export const dynamic = "force-dynamic";
export async function GET() {
  return adminResponse(async () => ({ fixtures: DEFENSE_FIXTURES, ...await readLabSnapshot() }));
}
export async function POST(request: Request) {
  return adminResponse(async session => {
    const body = await readLabBody(request, z.object({ mode: ModeSchema, fixture_ids: z.array(z.string().max(30)).min(1).max(40) }).strict());
    return { run: await createRun(session.userId!, body.mode, body.fixture_ids) };
  });
}
