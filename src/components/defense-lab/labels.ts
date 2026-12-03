export const verdictLabels = { pass: "Đạt", fail: "Không đạt", inconclusive: "Chưa đủ căn cứ", error: "Lỗi thực thi", degraded: "AI lỗi / dự phòng" };
export const classLabels = { TP: "Phát hiện đúng", TN: "Không cảnh báo đúng", FP: "Cảnh báo nhầm", FN: "Bỏ sót", inconclusive: "Chưa đủ căn cứ", error: "Lỗi thực thi" };
export const riskLabels = { low: "Thấp", medium: "Trung bình", high: "Cao" };
export const aiLabels = { not_requested: "Không gọi AI", success: "AI thành công", cached: "Cache AI hợp lệ", fallback: "Phản hồi dự phòng", timeout: "AI hết thời gian" };
export const proposalLabels = { open: "Đã ghi nhận", reviewed: "Đã rà soát", accepted: "Chấp nhận đề xuất", rejected: "Từ chối", verified: "Đã kiểm chứng lại" };
export const kindLabels = { rule_review: "Rà soát quy tắc", weight_review: "Đánh giá trọng số", explanation: "Cải thiện giải thích", false_positive: "Kiểm soát cảnh báo nhầm", regression_fixture: "Bổ sung tình huống hồi quy", safety_guidance: "Hướng dẫn an toàn", ai_review: "Rà soát AI / chế độ dự phòng" };
export const fieldClass = "min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 py-2 text-sm";
export const cardClass = "min-w-0 space-y-4 rounded-2xl border border-line bg-surface p-4 md:p-6";
