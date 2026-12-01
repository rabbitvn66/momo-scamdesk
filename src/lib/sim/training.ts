import { z } from "zod";
import { generateStructured } from "@/lib/ai/adapter";
import { TRAINING_FEEDBACK_PROMPT_V1, PROMPT_VERSION } from "@/lib/ai/prompts/training-feedback.v1";
import {
  TRAINING_MAX_TURNS,
  TRAINING_SCENARIO_VERSION,
  type TrainingChoice,
  type TrainingResponse,
} from "./training-schema";
import { scoreTraining, TRAINING_STEPS } from "./training-scenario";
import { signTrainingSession } from "./training-session";
import { chatWithSimulatorPersona } from "./persona";

const FeedbackSchema = z.object({
  feedback: z
    .string()
    .min(1)
    .max(600)
    .refine(
      (text) =>
        !/https?:|www\.|\.(?:example|com|vn)\b|\d|DEMO-|mật khẩu|password|\botp\b|thanh toán|số tài khoản|mã xác thực|không thể (?:hỗ trợ|thực hiện|cung cấp)|từ chối|cannot|unable|sorry/i.test(
          text
        )
    ),
});

export async function trainingTurn(choices: TrainingChoice[]): Promise<TrainingResponse> {
  scoreTraining(choices); // Kiểm tra đúng thứ tự; không tin lựa chọn client gửi lên.
  if (choices.length >= TRAINING_MAX_TURNS) return finishTraining(choices);
  const step = TRAINING_STEPS[choices.length];
  const persona = await chatWithSimulatorPersona(
    choices.at(-1) ?? "start",
    choices.map((choice) => ({ role: "user", content: choice }))
  );
  return {
    finished: false,
    token: await signTrainingSession(choices),
    turn: choices.length + 1,
    max_turns: TRAINING_MAX_TURNS,
    sender: step.sender,
    message: persona.reply,
    choices: step.choices,
  };
}

export async function finishTraining(choices: TrainingChoice[]): Promise<TrainingResponse> {
  const result = scoreTraining(choices);
  const response = await generateStructured({
    schema: FeedbackSchema,
    system: TRAINING_FEEDBACK_PROMPT_V1,
    input: JSON.stringify({ scenario_version: TRAINING_SCENARIO_VERSION, ...result }),
    timeoutMs: 10000,
  });
  return {
    finished: true,
    is_synthetic: true,
    scenario_version: TRAINING_SCENARIO_VERSION,
    ...result,
    feedback: response.success
      ? response.data.feedback
      : "Hãy xác minh qua kênh độc lập, dừng lại trước áp lực và báo cáo yêu cầu đáng ngờ qua kênh chính thức của đơn vị.",
    feedback_source: response.success ? "ai" : "template",
    prompt_version: PROMPT_VERSION,
  };
}
