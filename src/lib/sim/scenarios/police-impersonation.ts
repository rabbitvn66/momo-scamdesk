/**
 * @file police-impersonation.ts
 * @description Kịch bản gốc chiến dịch giả danh công an (100% synthetic).
 */

export const POLICE_IMPERSONATION_SCENARIO = {
  id: "sim_police_v1",
  scenario_family: "police_impersonation",
  definition: {
    persona: "Cán bộ điều tra Cục Cảnh sát DEMO-POLICE-01",
    steps: [
      "Gọi điện thông báo liên quan vụ án rửa tiền",
      "Gửi lệnh bắt tạm giam giả mạo qua link web",
      "Yêu cầu chuyển tiền vào tài khoản tạm giữ để đối soát",
    ],
    markers: ["Lệnh bắt số DEMO-WAR-99", "Tài khoản tạm giữ DEMO-ACC-0012"],
    url_pattern: "kiemtra-hoso.example",
  },
};
