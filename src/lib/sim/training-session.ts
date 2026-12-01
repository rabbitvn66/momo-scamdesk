import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { getSessionSecret } from "@/lib/config/env";
import {
  TrainingChoiceSchema,
  TRAINING_MAX_TURNS,
  TRAINING_SCENARIO_VERSION,
  TRAINING_RUBRIC_VERSION,
  type TrainingChoice,
} from "./training-schema";

const SessionSchema = z.object({
  choices: z.array(TrainingChoiceSchema).max(TRAINING_MAX_TURNS),
  scenario_version: z.literal(TRAINING_SCENARIO_VERSION),
  rubric_version: z.literal(TRAINING_RUBRIC_VERSION),
});
function key() {
  return new TextEncoder().encode(getSessionSecret());
}

export async function signTrainingSession(choices: TrainingChoice[]) {
  return new SignJWT({
    choices,
    scenario_version: TRAINING_SCENARIO_VERSION,
    rubric_version: TRAINING_RUBRIC_VERSION,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setAudience("staff-training")
    .setIssuedAt()
    .setExpirationTime("30m")
    .sign(key());
}

export async function readTrainingSession(token: string) {
  try {
    const result = await jwtVerify(token, key(), {
      algorithms: ["HS256"],
      audience: "staff-training",
    });
    return SessionSchema.parse(result.payload);
  } catch {
    return null;
  }
}
