import type { DefenseRun, DefenseResult } from "./model";
import { summarize } from "./evaluate";

export function compatibleRuns(before: DefenseRun, after: DefenseRun) {
  return before.mode === after.mode && before.config_hash === after.config_hash && before.fixture_set_hash === after.fixture_set_hash;
}

export function compareRuns(before: DefenseRun, after: DefenseRun) {
  if (before.id === after.id) return { compatible: false as const, message: "Chọn hai lần chạy khác nhau để so sánh trước và sau." };
  if (!compatibleRuns(before, after)) return { compatible: false as const, message: "Không thể so sánh ngang bằng: khác fixture, cấu hình hoặc chế độ." };
  let improved = 0, regressed = 0, unchanged = 0, excluded = 0;
  const beforeCohort: DefenseResult[] = [], afterCohort: DefenseResult[] = [];
  for (const id of before.fixture_ids) {
    const left = before.results.find(result => result.fixture_id === id);
    const right = after.results.find(result => result.fixture_id === id);
    if (!left || !right || !["pass", "fail"].includes(left.status) || !["pass", "fail"].includes(right.status)) { excluded += 1; continue; }
    beforeCohort.push(left); afterCohort.push(right);
    if (left.status === right.status) unchanged += 1;
    else if (right.status === "pass") improved += 1;
    else regressed += 1;
  }
  const a = summarize(beforeCohort), b = summarize(afterCohort);
  return { compatible: true as const, improved, regressed, unchanged, excluded, compared: beforeCohort.length,
    false_positive_delta: b.matrix.FP - a.matrix.FP, false_negative_delta: b.matrix.FN - a.matrix.FN,
  };
}
