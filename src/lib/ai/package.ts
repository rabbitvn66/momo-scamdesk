import { generateStructured } from "./adapter";
import { ActionPackageContentSchema, ActionPackageContent, ActionPackageRecipient } from "./schemas/package";
import { PACKAGE_PROMPT_V1 } from "./prompts/package.v1";
import { TacticProfile } from "./schemas/tactic-profile";

/**
 * @file package.ts
 * @description Soạn thảo bản nháp Owner Action Package từ mẫu và hồ sơ ca (W8).
 * Lưu ý: Nhãn illustrative là bắt buộc, không có chức năng tự động gửi ra ngoài.
 */

export async function draftActionPackage(params: {
  recipient: ActionPackageRecipient;
  caseSummary: string;
  tacticProfile: TacticProfile;
  entities: Array<{ type: string; value_masked: string }>;
}): Promise<ActionPackageContent | null> {
  const result = await generateStructured({
    schema: ActionPackageContentSchema,
    system: PACKAGE_PROMPT_V1,
    input: JSON.stringify(params),
  });

  return result.success ? result.data : null;
}
