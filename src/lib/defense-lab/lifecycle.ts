import type { DefenseRun, DefenseResult } from "./model";
import { getDefenseFixture } from "./fixtures";
import { configHash, digest, fixtureSetHash } from "./identity";
import { LabInputError } from "./proposals";

export function claimFixture(run: DefenseRun, fixtureId: string, claim: string, admin: string, now: string): DefenseRun {
  const fixtures = run.fixture_ids.map(id => getDefenseFixture(id));
  if (fixtures.some(fixture => !fixture) || configHash(run.mode) !== run.config_hash || fixtureSetHash(fixtures.map(fixture => fixture!)) !== run.fixture_set_hash)
    throw new LabInputError("Fixture hoặc cấu hình đã thay đổi. Hãy tạo lần chạy mới.");
  if (!run.fixture_ids.includes(fixtureId)) throw new LabInputError("Tình huống không thuộc lần chạy.");
  let results = run.results;
  let history = run.history;
  if (run.active) {
    if (Date.parse(now) - Date.parse(run.active.at) < 90_000) throw new LabInputError("Một tình huống đang chạy. Vui lòng đợi hoặc kiểm tra lại sau 90 giây.");
    const fixture = getDefenseFixture(run.active.fixture_id)!;
    results = [...results, { fixture_id: fixture.id, fixture_hash: digest(fixture), fixture_version: fixture.version,
      status: "error", classification: "error", baseline: null, actual: null, missing_signals: [], extra_signals: [],
      ai_status: run.mode === "ai" ? "timeout" : "not_requested", ai_reason: "interrupted", explanation: null,
      duration_ms: Date.parse(now) - Date.parse(run.active.at), error: "Lần xử lý trước bị gián đoạn; không tự gọi lại AI." }];
    history = [...history, { action: "fixture_interrupted", admin_id: admin, at: now, fixture_id: run.active.fixture_id }];
  }
  const next = { ...run, results, history, active: null };
  if (results.some(result => result.fixture_id === fixtureId)) return next;
  return { ...next, active: { fixture_id: fixtureId, claim, at: now },
    history: [...history, { action: "fixture_claimed", admin_id: admin, at: now, fixture_id: fixtureId }],
  };
}

export function finishFixture(run: DefenseRun, claim: string, result: DefenseResult, admin: string, now: string): DefenseRun {
  if (run.active?.claim !== claim || run.active.fixture_id !== result.fixture_id)
    throw new LabInputError("Kết quả đến muộn hoặc tình huống đã được xử lý; không ghi đè.");
  return { ...run, active: null, results: [...run.results, result],
    history: [...run.history, { action: "fixture_completed", admin_id: admin, at: now, fixture_id: result.fixture_id }],
  };
}
