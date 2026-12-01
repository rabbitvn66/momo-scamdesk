import { TRAINING_STEPS, scoreTraining } from "./training-scenario";
import { TrainingChoiceSchema, TRAINING_MAX_TURNS } from "./training-schema";

/**
 * @file persona.ts
 * @description Điều phối chatbot đóng vai đối tượng lừa đảo trong chế độ luyện tập P1: Practice-lite.
 */

export async function chatWithSimulatorPersona(
  message: string,
  history: Array<{ role: string; content: string }>
) {
  const choices = TrainingChoiceSchema.array()
    .max(TRAINING_MAX_TURNS)
    .parse(history.map((turn) => turn.content));
  if (message !== "start" && !TrainingChoiceSchema.safeParse(message).success)
    throw new Error("Chỉ chấp nhận lựa chọn trong phiên.");
  scoreTraining(choices);
  if (choices.length >= TRAINING_MAX_TURNS) return { reply: "Phiên đã hoàn tất.", finished: true };
  return { reply: TRAINING_STEPS[choices.length].message, finished: false };
}
