import { z } from "zod";

export const TRAINING_MAX_TURNS = 3;
export const TRAINING_SCENARIO_VERSION = "staff_helpdesk.v1";
export const TRAINING_RUBRIC_VERSION = "staff_rubric.v1";
export const TrainingChoiceSchema = z.enum([
  "verify_channel",
  "follow_sender",
  "pause",
  "rush",
  "report",
  "ignore",
]);
export type TrainingChoice = z.infer<typeof TrainingChoiceSchema>;

export const TrainingRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), program_notice_acknowledged: z.literal(true) }).strict(),
  z
    .object({
      action: z.literal("choose"),
      token: z.string().min(1).max(4096),
      choice: TrainingChoiceSchema,
      message: z.string().max(500).optional(),
    })
    .strict(),
  z.object({ action: z.literal("finish"), token: z.string().min(1).max(4096) }).strict(),
]);

const RubricResultSchema = z.object({
  criterion: z.string(),
  passed: z.boolean(),
  explanation: z.string(),
});
export const TrainingResponseSchema = z.discriminatedUnion("finished", [
  z.object({
    finished: z.literal(false),
    token: z.string(),
    turn: z.number().int().min(1).max(TRAINING_MAX_TURNS),
    max_turns: z.literal(TRAINING_MAX_TURNS),
    sender: z.string(),
    message: z.string(),
    choices: z.array(z.object({ id: TrainingChoiceSchema, label: z.string() })).length(2),
  }),
  z.object({
    finished: z.literal(true),
    is_synthetic: z.literal(true),
    scenario_version: z.literal(TRAINING_SCENARIO_VERSION),
    rubric_version: z.literal(TRAINING_RUBRIC_VERSION),
    score: z.number().int().min(0).max(100),
    results: z.array(RubricResultSchema).length(TRAINING_MAX_TURNS),
    feedback: z.string(),
    feedback_source: z.enum(["ai", "template"]),
    prompt_version: z.string(),
  }),
]);
export type TrainingResponse = z.infer<typeof TrainingResponseSchema>;
