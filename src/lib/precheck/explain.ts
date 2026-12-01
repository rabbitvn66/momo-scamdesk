import { generateStructured, type LLMResponse } from "@/lib/ai/adapter";
import { PRECHECK_SYSTEM_PROMPT_V2 } from "@/lib/ai/prompts/precheck.v2";
import {
  PRECHECK_EXTRA_SIGNAL_SLUGS,
  PrecheckLLMOutputSchema,
  type PrecheckExtraSignalSlug,
  type PrecheckLLMOutput,
} from "@/lib/ai/schemas/precheck";
import { buildFriction, levelFromScore, maxRiskLevel } from "./score";
import type { PrecheckInput, PrecheckResult, PrecheckSignal } from "./types";

const ALLOWED_EXTRA_SLUGS = new Set<string>(PRECHECK_EXTRA_SIGNAL_SLUGS);
const EXTRA_SIGNAL_POINTS = 5;
const EXTRA_SIGNAL_CAP = 15;

const EXTRA_SIGNAL_LABELS: Record<PrecheckExtraSignalSlug, string> = {
  urgency_pressure: "Nội dung lời nhắn có dấu hiệu hối thúc gấp gáp.",
  secrecy_request: "Nội dung lời nhắn có dấu hiệu yêu cầu giữ bí mật.",
  unusual_payment_instruction: "Nội dung lời nhắn có chỉ dẫn thanh toán bất thường.",
};

const FORBIDDEN_EXPLANATION_PATTERNS: readonly RegExp[] = [
  /https?:\/\/|www\.|\.com\b|\.vn\b|\.org\b|\.net\b/i,
  /\b(0\d{8,10}|1900\d{4,6}|1800\d{4,6}|\+84\d{8,10})\b/,
  /(?:công an|bộ công an|viện kiểm sát|tòa án|ngân hàng nhà nước|cục cảnh sát)/i,
  /(?:thu hồi tiền|hoàn tiền|ngăn chặn được|đã xác minh|chắc chắn an toàn)/i,
];

export function isExplanationSafe(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 400) return false;
  return !FORBIDDEN_EXPLANATION_PATTERNS.some((re) => re.test(trimmed));
}

export function buildDeterministicExplanation(result: PrecheckResult): string {
  const hasUrlSignals = result.signals.some((s) => s.code.startsWith("url_"));
  if (result.level === "high") {
    return hasUrlSignals
      ? "Giao dịch mô phỏng có mức rủi ro cao kèm dấu hiệu bất thường ở liên kết hoặc tên miền đã xác nhận. Hãy tạm dừng, không bấm liên kết và không chuyển tiền."
      : "Giao dịch mô phỏng có mức rủi ro cao dựa trên các tín hiệu đã kích hoạt. Hãy tạm dừng, không chuyển tiền vội và trao đổi với người thân hoặc chuyên viên.";
  }
  if (result.level === "medium") {
    return hasUrlSignals
      ? "Giao dịch mô phỏng có dấu hiệu kỹ thuật cần lưu ý ở liên kết đi kèm. Hãy tự xác minh qua kênh chính thức do bạn tự tra cứu trước khi tiếp tục."
      : "Giao dịch mô phỏng có một số dấu hiệu cần lưu ý. Hãy tự xác minh người nhận qua kênh chính thức do bạn tự tra cứu trước khi tiếp tục.";
  }
  return "Chưa ghi nhận tín hiệu rủi ro nổi bật từ thông tin đã nhập. Vẫn nên kiểm tra kỹ người nhận và số tiền trước khi giao dịch.";
}

export interface PrecheckExplainResult extends PrecheckResult {
  explanation_vi: string;
  degraded: boolean;
  ai_scenario_family?: PrecheckLLMOutput["scenario_family"];
}

export type GeneratePrecheckFn = (params: {
  system: string;
  user: string;
  schema: typeof PrecheckLLMOutputSchema;
  context?: { ip?: string };
}) => Promise<LLMResponse<PrecheckLLMOutput>>;

export async function explainPrecheck(
  input: PrecheckInput,
  baseResult: PrecheckResult,
  options?: { ip?: string; generateFn?: GeneratePrecheckFn }
): Promise<PrecheckExplainResult> {
  const safeMemo = input.memo.trim().slice(0, 300);
  const userPrompt = [
    `Mức rủi ro từ quy tắc: ${baseResult.level} (${baseResult.score} điểm)`,
    `Số tiền mô phỏng: ${input.amount_vnd} VND`,
    `Tín hiệu đã kích hoạt: ${
      baseResult.signals.length > 0
        ? baseResult.signals.map((s) => s.code).join(", ")
        : "không có"
    }`,
    "",
    "--- BẮT ĐẦU DỮ LIỆU KHÔNG TIN CẬY (MEMO) ---",
    safeMemo || "(trống)",
    "--- KẾT THÚC DỮ LIỆU KHÔNG TIN CẬY ---",
  ].join("\n");

  const runGenerate =
    options?.generateFn ??
    ((params: {
      system: string;
      user: string;
      schema: typeof PrecheckLLMOutputSchema;
      context?: { ip?: string };
    }) =>
      generateStructured<typeof PrecheckLLMOutputSchema>({
        system: params.system,
        input: params.user,
        schema: params.schema,
      }));

  const llmRes = await runGenerate({
    system: PRECHECK_SYSTEM_PROMPT_V2,
    user: userPrompt,
    schema: PrecheckLLMOutputSchema,
    context: { ip: options?.ip },
  });

  if (!llmRes.success) {
    return {
      ...baseResult,
      explanation_vi: buildDeterministicExplanation(baseResult),
      degraded: true,
    };
  }

  const validExtraSlugs = Array.from(
    new Set(llmRes.data.extra_signals.filter((s) => ALLOWED_EXTRA_SLUGS.has(s)))
  ) as PrecheckExtraSignalSlug[];

  const extraSignals: PrecheckSignal[] = [];
  let extraPoints = 0;
  for (const slug of validExtraSlugs) {
    if (extraPoints + EXTRA_SIGNAL_POINTS > EXTRA_SIGNAL_CAP) break;
    extraPoints += EXTRA_SIGNAL_POINTS;
    extraSignals.push({
      code: slug,
      points: EXTRA_SIGNAL_POINTS,
      reason_vi: EXTRA_SIGNAL_LABELS[slug],
    });
  }

  const finalScore = baseResult.score + extraPoints;
  const finalLevel = maxRiskLevel(baseResult.level, levelFromScore(finalScore));
  const combinedSignals = [...baseResult.signals, ...extraSignals];

  const finalResult: PrecheckResult = {
    ...baseResult,
    score: finalScore,
    level: finalLevel,
    signals: combinedSignals,
    friction: buildFriction(finalLevel),
  };

  const explanation_vi = isExplanationSafe(llmRes.data.explanation_vi)
    ? llmRes.data.explanation_vi.trim()
    : buildDeterministicExplanation(finalResult);

  return {
    ...finalResult,
    explanation_vi,
    degraded: false,
    ai_scenario_family: llmRes.data.scenario_family,
  };
}
