import { z } from "zod";
import { adminResponse, labId, readLabBody } from "@/lib/defense-lab/http";
import { ProposalStatusSchema } from "@/lib/defense-lab/model";
import { reviewProposal } from "@/lib/defense-lab/service";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return adminResponse(async session => {
    const id = labId((await context.params).id);
    const body = await readLabBody(request, z.object({ status: ProposalStatusSchema, note: z.string().trim().min(10).max(1000), retest_id: z.string().uuid().optional() }).strict());
    return { proposal: await reviewProposal(id, session.userId!, body) };
  });
}
