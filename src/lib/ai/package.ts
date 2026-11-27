import { generateStructured } from "./adapter";
import { ActionPackageContentSchema, ActionPackageContent, ActionPackageRecipient } from "./schemas/package";
import { PACKAGE_PROMPT_V2 } from "./prompts/package.v2";
import { TacticProfile } from "./schemas/tactic-profile";

/**
 * @file package.ts
 * @description Soạn thảo bản nháp Owner Action Package từ mẫu và hồ sơ ca (W8, Task T1 / B3).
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
    system: PACKAGE_PROMPT_V2,
    input: JSON.stringify(params),
  });

  return result.success ? result.data : null;
}
