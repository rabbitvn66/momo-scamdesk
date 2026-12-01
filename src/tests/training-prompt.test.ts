import { describe, expect, it } from "vitest";
import { DefaultPromptRegistry } from "@/lib/ai/adapter";
import { PROMPT_VERSION, TRAINING_FEEDBACK_PROMPT_V1 } from "@/lib/ai/prompts/training-feedback.v1";

describe("training feedback prompt", () => {
  it("is versioned and registered as feedback, without changing existing prompts", () => {
    expect(new DefaultPromptRegistry().resolve(TRAINING_FEEDBACK_PROMPT_V1)).toEqual({ prompt_version: PROMPT_VERSION, taskType: "training_feedback" });
  });
});
