export const ADVISORY_LEVER_SLUGS = [
  "urgency",
  "fear_authority",
  "greed_reward",
  "trust_affection",
  "shame_secrecy",
  "helpfulness",
  "scarcity_fomo",
  "social_proof",
] as const;

export type AdvisoryLeverSlug = (typeof ADVISORY_LEVER_SLUGS)[number];

export interface AdvisoryLeverMeta {
  slug: AdvisoryLeverSlug;
  label_vi: string;
  feeling_vi: string;
  remember_vi: string;
}

export const ADVISORY_LEVERS: Record<AdvisoryLeverSlug, AdvisoryLeverMeta> = {
  urgency: {
    slug: "urgency",
    label_vi: "Ép thời gian gấp",
    feeling_vi: "Bạn thấy tim đập nhanh, sợ trễ hạn hoặc mất quyền lợi nếu không làm ngay.",
    remember_vi: "Việc gấp đến đâu cũng có thể dừng lại một phút để tự kiểm tra.",
  },
  fear_authority: {
    slug: "fear_authority",
    label_vi: "Sợ bị điều tra / xử phạt",
    feeling_vi: "Bạn lo lắng mình vướng rắc rối pháp lý dù không làm gì sai.",
    remember_vi: "Không ai giải quyết việc nghiêm trọng bằng cách ép chuyển tiền qua điện thoại.",
  },
  greed_reward: {
    slug: "greed_reward",
    label_vi: "Háo hức lợi nhuận / phần thưởng",
    feeling_vi: "Bạn thấy cơ hội kiếm thêm hoặc nhận quà quá hấp dẫn.",
    remember_vi: "Lợi nhuận cao bất thường luôn đi kèm rủi ro mất vốn.",
  },
  trust_affection: {
    slug: "trust_affection",
    label_vi: "Tin tưởng / tình cảm",
    feeling_vi: "Bạn thấy thân thiết, tin cậy nên ngại kiểm chứng lại.",
    remember_vi: "Người thật sự quan tâm sẽ tôn trọng việc bạn kiểm tra lại qua kênh khác.",
  },
  shame_secrecy: {
    slug: "shame_secrecy",
    label_vi: "Xấu hổ / bị dặn giữ bí mật",
    feeling_vi: "Bạn ngại kể với người thân vì sợ bị chê trách hoặc bị dặn phải giữ kín.",
    remember_vi: "Yêu cầu giữ bí mật tuyệt đối là dấu hiệu rõ nhất để bạn cần hỏi người thân.",
  },
  helpfulness: {
    slug: "helpfulness",
    label_vi: "Muốn giúp người quen",
    feeling_vi: "Bạn muốn hỗ trợ nhanh khi thấy người quen báo đang gặp khó khăn.",
    remember_vi: "Hãy gọi trực tiếp bằng số bạn đã lưu để xác nhận trước khi chuyển tiền.",
  },
  scarcity_fomo: {
    slug: "scarcity_fomo",
    label_vi: "Sợ lỡ cơ hội cuối",
    feeling_vi: "Bạn lo suất ưu đãi sắp hết nếu không nạp tiền ngay.",
    remember_vi: "Cơ hội thật không biến mất chỉ vì bạn dành một phút suy nghĩ.",
  },
  social_proof: {
    slug: "social_proof",
    label_vi: "Thấy nhiều người khác cũng làm",
    feeling_vi: "Bạn thấy trong nhóm chat ai cũng khoe nhận được tiền nên tin theo.",
    remember_vi: "Ảnh chụp và tin nhắn khen ngợi trong nhóm lạ rất dễ được dàn dựng.",
  },
};
