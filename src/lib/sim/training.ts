import { z } from "zod";
import { generateStructured } from "@/lib/ai/adapter";
import { TRAINING_FEEDBACK_PROMPT_V1, PROMPT_VERSION } from "@/lib/ai/prompts/training-feedback.v1";
import {
  TRAINING_MAX_TURNS,
  TRAINING_SCENARIO_VERSION,
  type TrainingChoice,
  type TrainingResponse,
  type TrainingReveal,
} from "./training-schema";
import { scoreTraining, TRAINING_STEPS } from "./training-scenario";
import { signTrainingSession } from "./training-session";
import { chatWithSimulatorPersona } from "./persona";
import { renderDrillMessages, type DrillVariant } from "./drill-variant";

const FeedbackSchema = z.object({
  feedback: z
    .string()
    .min(1)
    .max(600)
    .refine(
      (text) =>
        !/https?:|www\.|(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}|\p{N}|DEMO-|mật khẩu|password|\botp\b|thanh toán|số tài khoản|mã xác thực|công an|cảnh sát|ngân hàng|ủy ban|uỷ ban|tòa án|toà án|viện kiểm sát|hotline|tổng đài|không thể (?:hỗ trợ|thực hiện|cung cấp)|từ chối|cannot|unable|sorry/iu.test(
          text
        )
    ),
}).strict();

export async function trainingTurn(choices: TrainingChoice[], assignmentId: string, analystId: string, variant?: DrillVariant | null): Promise<Exclude<TrainingResponse, { result_pending: true }>> {
  scoreTraining(choices); // Kiểm tra đúng thứ tự; không tin lựa chọn client gửi lên.
  if (choices.length >= TRAINING_MAX_TURNS) return finishTraining(choices);
  const step = TRAINING_STEPS[choices.length];
  const persona = variant ? null : await chatWithSimulatorPersona(
    choices.at(-1) ?? "start",
    choices.map((choice) => ({ role: "user", content: choice }))
  );
  return {
    finished: false,
    token: await signTrainingSession(choices, assignmentId, analystId),
    turn: choices.length + 1,
    max_turns: TRAINING_MAX_TURNS,
    sender: step.sender,
    message: variant ? renderDrillMessages(variant)[choices.length] : persona!.reply,
    choices: step.choices,
  };
}

export async function finishTraining(choices: TrainingChoice[]): Promise<TrainingReveal> {
  const result = scoreTraining(choices);
  const response = await generateStructured({
    schema: FeedbackSchema,
    system: TRAINING_FEEDBACK_PROMPT_V1,
    input: JSON.stringify({ scenario_version: TRAINING_SCENARIO_VERSION, ...result }),
    timeoutMs: 10000,
  });
  const checked = response.success ? FeedbackSchema.safeParse(response.data) : null;
  return {
    finished: true,
    is_synthetic: true,
    scenario_version: TRAINING_SCENARIO_VERSION,
    ...result,
    feedback: checked?.success
      ? checked.data.feedback
      : "Hãy xác minh qua kênh độc lập, dừng lại trước áp lực và báo cáo yêu cầu đáng ngờ qua kênh chính thức của đơn vị.",
    feedback_source: checked?.success ? "ai" : "template",
    prompt_version: PROMPT_VERSION,
  };
}
