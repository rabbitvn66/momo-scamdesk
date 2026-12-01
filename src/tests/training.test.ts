import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { scoreTraining } from "@/lib/sim/training-scenario";
import { TrainingResponseSchema, TRAINING_RUBRIC_VERSION } from "@/lib/sim/training-schema";
import { readTrainingSession, signTrainingSession } from "@/lib/sim/training-session";
import { generateStructured } from "@/lib/ai/adapter";
import { POST } from "@/app/api/practice/route";

vi.mock("@/lib/ai/adapter", () => ({ generateStructured: vi.fn() }));
beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "DEMO-training-test-secret-at-least-32-characters");
  vi.mocked(generateStructured).mockResolvedValue({
    success: false,
    data: null,
    degraded: true,
    error: "DEMO unavailable",
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const request = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/practice", { method: "POST", body: JSON.stringify(body) })
  );

describe("versioned training rubric", () => {
  it("scores full, partial, wrong and unfinished attempts deterministically", () => {
    expect(scoreTraining(["verify_channel", "pause", "report"]).score).toBe(100);
    expect(scoreTraining(["verify_channel", "rush", "ignore"]).score).toBe(33);
    expect(scoreTraining(["follow_sender", "rush", "ignore"]).score).toBe(0);
    expect(scoreTraining([]).score).toBe(0);
    expect(scoreTraining(["verify_channel"]).rubric_version).toBe(TRAINING_RUBRIC_VERSION);
  });
  it("rejects skipped turns and attempts longer than the allowed session", () => {
    expect(() => scoreTraining(["report"])).toThrow();
    expect(() => scoreTraining(["verify_channel", "pause", "report", "report"])).toThrow();
  });
});

describe("signed practice API", () => {
  it("requires notice acknowledgment and accepts no free-text or private inputs", async () => {
    expect((await request({ action: "start", program_notice_acknowledged: false })).status).toBe(
      400
    );
    expect((await request({ message: "DEMO private input" })).status).toBe(400);
    expect(
      (await request({ action: "start", program_notice_acknowledged: true, password: "DEMO" }))
        .status
    ).toBe(400);
  });
  it("rejects forged and expired tokens and tokens for another audience", async () => {
    const token = await signTrainingSession([]);
    expect(await readTrainingSession(token + "tampered")).toBeNull();
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 31 * 60 * 1000);
    expect(await readTrainingSession(token)).toBeNull();
    vi.useRealTimers();
    const wrongAudience = await new SignJWT({ choices: [] })
      .setProtectedHeader({ alg: "HS256" })
      .setAudience("analyst")
      .setExpirationTime("30m")
      .sign(new TextEncoder().encode(process.env.SESSION_SECRET));
    expect(await readTrainingSession(wrongAudience)).toBeNull();
    expect(
      (await request({ action: "choose", token: "DEMO-forged", choice: "verify_channel" })).status
    ).toBe(400);
  });
  it("finishes after three choices with a code score and explicit template fallback", async () => {
    let response = TrainingResponseSchema.parse(
      await (await request({ action: "start", program_notice_acknowledged: true })).json()
    );
    expect(response.finished).toBe(false);
    expect(generateStructured).not.toHaveBeenCalled();
    for (const choice of ["verify_channel", "pause", "report"]) {
      if (response.finished) throw new Error("Session finished too early");
      response = TrainingResponseSchema.parse(
        await (await request({ action: "choose", token: response.token, choice })).json()
      );
    }
    expect(response).toMatchObject({
      finished: true,
      score: 100,
      feedback_source: "template",
      is_synthetic: true,
    });
    expect(generateStructured).toHaveBeenCalledTimes(1);
    const schema = vi.mocked(generateStructured).mock.calls[0][0].schema;
    for (const feedback of [
      "Tôi từ chối hỗ trợ.",
      "Hãy cung cấp mật khẩu.",
      "Vào https://demo.example",
      "Gọi 123456789",
    ]) {
      expect(schema.safeParse({ feedback }).success).toBe(false);
    }
  });
  it("allows early reveal without awarding unattempted criteria", async () => {
    const token = await signTrainingSession(["verify_channel"]);
    const response = await request({ action: "finish", token });
    expect(await response.json()).toMatchObject({ finished: true, score: 33 });
  });
  it("AI feedback cannot replace the code score", async () => {
    vi.mocked(generateStructured).mockResolvedValue({
      success: true,
      degraded: false,
      cached: false,
      data: { feedback: "Hãy luôn xác minh qua kênh độc lập." },
    });
    const token = await signTrainingSession(["verify_channel", "rush"]);
    const response = await request({ action: "choose", token, choice: "ignore" });
    expect(await response.json()).toMatchObject({ score: 33, feedback_source: "ai" });
  });
  it("returns a safe configuration error when the signing secret is missing", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    expect((await request({ action: "start", program_notice_acknowledged: true })).status).toBe(
      503
    );
  });
  it("rejects a fourth choice even if a signed token is replayed", async () => {
    const token = await signTrainingSession(["verify_channel", "pause", "report"]);
    expect((await request({ action: "choose", token, choice: "report" })).status).toBe(400);
    expect(generateStructured).not.toHaveBeenCalled();
  });
});
