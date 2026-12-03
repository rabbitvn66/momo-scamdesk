import { adminResponse, readLabBody } from "@/lib/defense-lab/http";
import { ProposalSchema } from "@/lib/defense-lab/model";
import { recordProposal } from "@/lib/defense-lab/service";

export async function POST(request: Request) {
  return adminResponse(async session => {
    const body = await readLabBody(request, ProposalSchema.pick({ run_id: true, fixture_id: true, impact: true, kind: true, hypothesis: true, recommendation: true }).strict());
    return { proposal: await recordProposal(session.userId!, body) };
  });
}
