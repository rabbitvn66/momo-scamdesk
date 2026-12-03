import { createHash } from "node:crypto";
import { PRECHECK_CONFIG_V1 } from "@/lib/precheck/config";
import { PRECHECK_PROMPT_VERSION_V2, PRECHECK_SYSTEM_PROMPT_V2 } from "@/lib/ai/prompts/precheck.v2";
import type { DefenseFixture } from "./fixtures-schema";

export const ENGINE_VERSION = `defense-runner.v1/${PRECHECK_CONFIG_V1.config_version}`;
export const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function configHash(mode: "rules" | "ai") {
  return digest({ rules: PRECHECK_CONFIG_V1, intelligence: "synthetic-snapshot.v1", url_adapter: "production-url.v1",
    ...(mode === "ai" ? { prompt: PRECHECK_PROMPT_VERSION_V2, prompt_hash: digest(PRECHECK_SYSTEM_PROMPT_V2), model_hash: digest(process.env.GEMINI_MODEL ?? "unconfigured") } : {}),
  });
}
export function fixtureSetHash(fixtures: readonly DefenseFixture[]) {
  return digest([...fixtures].sort((a, b) => a.id.localeCompare(b.id)));
}
