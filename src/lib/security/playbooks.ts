export const SUGGESTED_CHECK_LABELS: Record<string, string> = {
  review_audit_log: "Xem lại sự kiện liên quan trong Nhật ký kiểm toán.",
  verify_rate_limit: "Kiểm tra cấu hình giới hạn tần suất (rate limit).",
  check_ai_quota: "Kiểm tra mức sử dụng hạn mức AI.",
  rotate_demo_password: "Cân nhắc đổi mật khẩu tài khoản demo.",
  monitor_next_window: "Theo dõi thêm ở cửa sổ thời gian kế tiếp.",
};

export interface SecurityPlaybook {
  rule_code: string;
  title_vi: string;
  checklist_vi: readonly string[];
}

export const SECURITY_PLAYBOOKS: Record<string, SecurityPlaybook> = {
  login_brute_force: {
    rule_code: "login_brute_force",
    title_vi: "Xử lý nghi ngờ dò mật khẩu đăng nhập",
    checklist_vi: [
      "Xem lại chuỗi sự kiện sec_login_failed và sec_login_throttled trong trang Nhật ký kiểm toán.",
      "Kiểm tra xem có đăng nhập thành công bất thường cùng thời điểm hay không.",
      "Cân nhắc đổi mật khẩu tài khoản demo sau đợt thử sai mật khẩu kéo dài.",
      "Kiểm tra log triển khai để xác nhận cấu hình rate limit đang hoạt động bình thường.",
    ],
  },
  rate_limit_abuse: {
    rule_code: "rate_limit_abuse",
    title_vi: "Xử lý vượt giới hạn tần suất gọi API",
    checklist_vi: [
      "Xem lại các sự kiện sec_rate_limited trong Nhật ký kiểm toán để xác định scope bị gọi nhiều.",
      "Kiểm tra mức sử dụng hạn mức AI và tài nguyên hệ thống trong cùng khung giờ.",
      "Theo dõi thêm ở cửa sổ thời gian kế tiếp xem tần suất có giảm hay không.",
    ],
  },
  injection_attempts: {
    rule_code: "injection_attempts",
    title_vi: "Xử lý nghi ngờ thử nghiệm prompt injection",
    checklist_vi: [
      "Kiểm tra các báo cáo hoặc lời nhắn liên quan trong hàng đợi ca để đảm bảo quy trình không bị ảnh hưởng.",
      "Xác nhận kết quả chấm điểm và trích xuất vẫn tuân thủ schema và không bị hạ mức.",
      "Ghi nhận mẫu câu mới nếu cần bổ sung bộ lọc trong bản cập nhật sau.",
    ],
  },
  upload_abuse: {
    rule_code: "upload_abuse",
    title_vi: "Xử lý tải lên tệp bị từ chối liên tiếp",
    checklist_vi: [
      "Xem lại các sự kiện sec_upload_rejected trong Nhật ký kiểm toán.",
      "Xác nhận bộ kiểm tra định dạng và dung lượng tệp vẫn đang từ chối đúng.",
    ],
  },
  unauthorized_probe: {
    rule_code: "unauthorized_probe",
    title_vi: "Xử lý truy cập trái phép API nội bộ",
    checklist_vi: [
      "Kiểm tra các sự kiện sec_unauthorized_access trong Nhật ký kiểm toán.",
      "Xác nhận middleware và kiểm tra phiên đăng nhập vẫn đang trả về 401 đúng quy định.",
    ],
  },
  indicator_probe: {
    rule_code: "indicator_probe",
    title_vi: "Xử lý nghi ngờ dò quét danh sách chỉ báo",
    checklist_vi: [
      "Xem lại tần suất sự kiện sec_indicator_probe trong Nhật ký kiểm toán.",
      "Kiểm tra ngưỡng rate limit công khai của trang mô phỏng chuyển tiền.",
      "Đảm bảo không có dữ liệu nhạy cảm nào bị trả ra ngoài trong phản hồi công khai.",
    ],
  },
};

export function getPlaybookForRule(ruleCode: string): SecurityPlaybook {
  return (
    SECURITY_PLAYBOOKS[ruleCode] ?? {
      rule_code: ruleCode,
      title_vi: "Checklist xử lý cảnh báo bảo mật",
      checklist_vi: [
        "Xem lại các sự kiện liên quan trong trang Nhật ký kiểm toán.",
        "Xác nhận các cơ chế giới hạn tần suất và xác thực vẫn hoạt động bình thường.",
      ],
    }
  );
}
