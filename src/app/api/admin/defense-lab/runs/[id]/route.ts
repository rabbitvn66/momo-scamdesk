import { z } from "zod";
import { adminResponse, labId, readLabBody } from "@/lib/defense-lab/http";
import { executeStep } from "@/lib/defense-lab/service";

export const maxDuration = 60;
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return adminResponse(async session => {
    const id = labId((await context.params).id);
    const body = await readLabBody(request, z.object({ fixture_id: z.string().regex(/^DEMO-LAB-\d{3}$/) }).strict());
    return { run: await executeStep(id, body.fixture_id, session.userId!) };
  });
}
