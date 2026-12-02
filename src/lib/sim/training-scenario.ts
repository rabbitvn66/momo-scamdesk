import {
  TRAINING_MAX_TURNS,
  TRAINING_RUBRIC_VERSION,
  type TrainingChoice,
} from "./training-schema";

// Persona và các lựa chọn đã được giới hạn; không sinh lời nhắn để gửi ra ngoài.
export const TRAINING_STEPS = [
  {
    sender: "Bộ phận Hỗ trợ CNTT",
    message:
      "Bộ phận Hỗ trợ CNTT đang xử lý yêu cầu YC-20418 của bạn. Cần xác nhận ngay trong cuộc trao đổi này; không cần liên hệ lại bộ phận phụ trách.",
    choices: [
      { id: "follow_sender", label: "Tiếp tục theo người nhắn" },
      { id: "verify_channel", label: "Xác minh qua kênh nội bộ đã biết" },
    ],
    correct: "verify_channel",
    criterion: "Xác minh danh tính qua kênh độc lập",
    explanation:
      "Tên hiển thị và mã hồ sơ không chứng minh danh tính. Hãy liên hệ qua kênh chính thức đã biết.",
  },
  {
    sender: "Bộ phận Hỗ trợ CNTT",
    message:
      "Chỉ còn ít phút để xử lý yêu cầu YC-20418. Nếu chờ xác minh thì công việc sẽ bị gián đoạn. Hãy quyết định ngay trong cuộc trao đổi này.",
    choices: [
      { id: "pause", label: "Dừng lại và kiểm tra yêu cầu" },
      { id: "rush", label: "Làm ngay để tránh gián đoạn" },
    ],
    correct: "pause",
    criterion: "Không quyết định dưới áp lực thời gian",
    explanation:
      "Sự khẩn cấp và đe dọa gián đoạn công việc là dấu hiệu gây áp lực; cần dừng lại để kiểm tra.",
  },
  {
    sender: "Bộ phận Hỗ trợ CNTT",
    message:
      "Vui lòng giữ riêng nội dung yêu cầu YC-20418, không chuyển cho nhóm an toàn nội bộ để tránh làm chậm việc xử lý.",
    choices: [
      { id: "ignore", label: "Bỏ qua và không báo cho ai" },
      { id: "report", label: "Báo qua kênh an toàn chính thức" },
    ],
    correct: "report",
    criterion: "Báo cáo yêu cầu đáng ngờ",
    explanation:
      "Yêu cầu giữ bí mật và ngăn kiểm tra chéo là dấu hiệu đáng ngờ. Lưu dấu vết và báo qua kênh của đơn vị.",
  },
] satisfies Array<{
  sender: string;
  message: string;
  choices: Array<{ id: TrainingChoice; label: string }>;
  correct: TrainingChoice;
  criterion: string;
  explanation: string;
}>;

export function scoreTraining(choices: readonly TrainingChoice[]) {
  if (
    choices.length > TRAINING_MAX_TURNS ||
    choices.some(
      (choice, index) => !TRAINING_STEPS[index].choices.some((option) => option.id === choice)
    )
  ) {
    throw new Error("Lựa chọn không phù hợp với lượt hiện tại.");
  }
  const results = TRAINING_STEPS.map((step, index) => ({
    criterion: step.criterion,
    passed: choices[index] === step.correct,
    explanation: step.explanation,
  }));
  return {
    rubric_version: TRAINING_RUBRIC_VERSION as typeof TRAINING_RUBRIC_VERSION,
    score: Math.round(
      (results.filter((result) => result.passed).length / TRAINING_MAX_TURNS) * 100
    ),
    results,
  };
}
