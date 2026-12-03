import { adminResponse, readLabBody } from "@/lib/defense-lab/http";
import { z } from "zod";
import { ProposalSchema } from "@/lib/defense-lab/model";
import { recordProposal } from "@/lib/defense-lab/service";

export async function POST(request: Request) {
  return adminResponse(async session => {
    const body = await readLabBody(request, ProposalSchema.pick({ run_id: true, fixture_id: true, impact: true, kind: true, hypothesis: true, recommendation: true }).extend({
      drill_source: z.object({ drill_run_id: z.string().uuid(), drill_scenario_id: z.string().uuid() }).strict().optional(),
    }).strict());
    return { proposal: await recordProposal(session.userId!, body) };
  });
}
