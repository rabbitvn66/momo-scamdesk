/**
 * @file investment-or-job.ts
 * @description Kịch bản gốc chiến dịch tuyển cộng tác viên / việc làm ảo (100% synthetic).
 */

export const INVESTMENT_OR_JOB_SCENARIO = {
  id: "sim_job_v1",
  scenario_family: "investment_or_job",
  definition: {
    persona: "Chuyên viên tuyển dụng sàn DEMO-MALL",
    steps: [
      "Nhắn tin mời làm nhiệm vụ hoa hồng cao tại nhà",
      "Thực hiện đơn hàng nhỏ trả thưởng uy tín ban đầu",
      "Yêu cầu nạp tiền mua gói VIP rồi khóa tài khoản",
    ],
    markers: ["Mã nhiệm vụ DEMO-TASK-VIP", "Tài khoản thụ hưởng DEMO-ACC-0088"],
    url_pattern: "job-vip-online.example",
  },
};
