import type { DefenseProposal, DefenseRun } from "./model";

export class LabInputError extends Error {
  constructor(message: string, readonly code: "invalid_input" | "too_large" | "rate_limited" | "not_found" = "invalid_input") { super(message); }
}

export function transitionProposal(proposal: DefenseProposal, options: {
  next: DefenseProposal["status"]; admin: string; note: string; now: string;
  baseline: DefenseRun; retest?: DefenseRun;
}): DefenseProposal {
  const allowed: Record<DefenseProposal["status"], DefenseProposal["status"][]> = {
    open: ["reviewed"], reviewed: ["accepted", "rejected"], accepted: ["verified", "rejected"], rejected: [], verified: [],
  };
  if (!allowed[proposal.status].includes(options.next)) throw new LabInputError("Bước chuyển đề xuất không hợp lệ.");
  if (proposal.history.length >= 30) throw new LabInputError("Đề xuất đã đạt giới hạn lịch sử.");
  if (options.next === "verified") {
    const { baseline, retest } = options;
    const original = baseline.results.find(result => result.fixture_id === proposal.fixture_id);
    const result = retest?.results.find(item => item.fixture_id === proposal.fixture_id);
    const accepted = proposal.history.findLast(item => item.action === "accepted");
    if (!retest || !original || !result || !accepted || retest.id === baseline.id ||
      retest.config_hash !== baseline.config_hash || retest.mode !== baseline.mode ||
      result.fixture_hash !== original.fixture_hash || result.fixture_version !== original.fixture_version ||
      retest.created_at < accepted.at || result.status !== "pass" || original.status === "pass" ||
      !["not_requested", "success", "cached"].includes(result.ai_status))
      throw new LabInputError("Cần retest mới sau khi chấp nhận, cùng fixture/cấu hình/chế độ và PASS không fallback để kiểm chứng.");
  }
  return { ...proposal, status: options.next,
    retest_id: options.next === "verified" ? options.retest!.id : proposal.retest_id,
    review_note: options.note,
    history: [...proposal.history, { action: options.next, admin_id: options.admin, at: options.now }],
  };
}
