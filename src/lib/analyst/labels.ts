/** Presentation labels only; persisted values remain the matching vocabulary. */
const labels: Record<string, string> = {
  police_impersonation: "Giả danh cơ quan chức năng", investment_or_job: "Đầu tư hoặc việc làm", fake_receipt: "Biên lai giả", other: "Khác",
  call: "Cuộc gọi", sms: "Tin nhắn SMS", social_chat: "Mạng xã hội / trò chuyện", email: "Email", web: "Trang web", in_person: "Gặp trực tiếp",
  police_officer: "Cán bộ công an", investigator: "Điều tra viên", prosecutor: "Kiểm sát viên", court_official: "Cán bộ tòa án", traffic_police: "Cảnh sát giao thông", ministry_official: "Cán bộ cơ quan nhà nước",
  postal_staff: "Nhân viên bưu chính", utility_staff: "Nhân viên điện lực",
  login: "Đăng nhập", report: "Báo cáo", lookup: "Tra cứu", precheck: "Kiểm tra chuyển tiền", alerts: "Cảnh báo", api: "API", general: "Chung",
  recruiter: "Nhân viên tuyển dụng", customer_support: "Chăm sóc khách hàng", financial_expert: "Chuyên gia tài chính", investment_broker: "Môi giới đầu tư", e_commerce_staff: "Nhân viên sàn mua bán",
  buyer: "Người mua", shipper: "Người giao hàng", merchant: "Người bán", bank_staff: "Nhân viên ngân hàng", telecom_agent: "Nhân viên viễn thông", tech_support: "Hỗ trợ kỹ thuật", tax_officer: "Cán bộ thuế", review_officer: "Nhân viên đối soát", task_coordinator: "Điều phối viên nhiệm vụ",
  transfer_money: "Chuyển tiền", pay_deposit: "Nộp tiền đặt cọc", pay_fee: "Nộp phí", top_up_vip: "Nạp tiền nâng hạng", advance_payment: "Ứng tiền trước", share_otp: "Cung cấp mã OTP", provide_credentials: "Cung cấp thông tin đăng nhập", verify_biometrics: "Xác minh sinh trắc học", install_app: "Cài ứng dụng", access_link: "Mở đường dẫn", scan_qr: "Quét mã QR", open_file: "Mở tệp", keep_secret: "Giữ bí mật", screen_share: "Chia sẻ màn hình", verify_receipt: "Đối chiếu biên lai",
  telegram: "Telegram", zalo: "Zalo", whatsapp: "WhatsApp", fake_app: "Ứng dụng giả", remote_desktop_anydesk: "Công cụ điều khiển từ xa", remote_desktop_teamviewer: "Công cụ điều khiển từ xa", fake_portal: "Cổng thông tin giả", sms_brandname_fake: "Tin nhắn giả tên gửi",
  bank_transfer: "Chuyển khoản", ewallet: "Ví điện tử", qr_payment: "Thanh toán QR", cryptocurrency: "Tài sản mã hóa", telecom_scratch_card: "Thẻ cào điện thoại", game_card: "Thẻ trò chơi", pawn_or_loan: "Cầm cố hoặc vay tiền",
  high: "Cao", medium: "Vừa", low: "Thấp", unknown: "Chưa rõ", null: "Chưa rõ", undefined: "Chưa rõ",
  DB_CONNECTION: "Kết nối cơ sở dữ liệu", DATABASE_URL: "Cấu hình kết nối cơ sở dữ liệu", GEMINI_API_KEY: "Khóa truy cập AI", GEMINI_MODEL: "Mô hình AI", SESSION_SECRET: "Khóa phiên đăng nhập", USER_DEMO_EMAIL: "Email tài khoản dùng thử", USER_DEMO_PASSWORD: "Mật khẩu tài khoản dùng thử", ANALYST_DEMO_EMAIL: "Email chuyên viên", ANALYST_DEMO_PASSWORD: "Mật khẩu chuyên viên", ADMIN_DEMO_EMAIL: "Email quản trị", ADMIN_DEMO_PASSWORD: "Mật khẩu quản trị", RATE_LIMIT_PER_HOUR: "Giới hạn yêu cầu mỗi giờ", MAX_UPLOAD_BYTES: "Giới hạn kích thước tệp", AI_KEY_CONFIGURED: "Cấu hình khóa AI", AI_MODEL_CONFIGURED: "Cấu hình mô hình AI",
  account: "Tài khoản", phone: "Số điện thoại", url: "Đường dẫn", domain: "Tên miền", text: "Văn bản", file: "Tệp đính kèm",
  analyst: "Chuyên viên", reporter: "Người báo cáo", system: "Hệ thống", ai: "AI", admin: "Quản trị viên", user: "Người dùng",
  in_material: "Trong tài liệu", reporter_statement: "Lời người báo cáo", inferred: "Chưa có bằng chứng trực tiếp",
  attack_vector: "Kênh tiếp cận", impersonated_role: "Vai giả mạo", impersonated_organization: "Tổ chức giả mạo", requested_action: "Hành động yêu cầu", requested_tool: "Công cụ yêu cầu", payment_channel: "Kênh thanh toán", scenario_steps: "Các bước thủ đoạn", url_pattern: "Mẫu đường dẫn", distinctive_markers: "Dấu hiệu riêng", scenario_family: "Nhóm thủ đoạn",
  processing: "Đang xử lý", needs_confirmation: "Chờ xác nhận", ready: "Sẵn sàng", in_progress: "Đang điều tra", closed: "Đã đóng", degraded: "Cần nhập tay",
  suspected_link: "Nghi liên quan", confirmed_link: "Đã xác nhận", rejected_link: "Đã từ chối", removed_link: "Đã gỡ", match: "Khớp", partial_match: "Khớp một phần", different: "Khác biệt",
  confirmed_scam: "Xác nhận lừa đảo", not_scam: "Không phải lừa đảo", ai_extracted: "AI trích xuất", reporter_confirmed: "Người báo cáo xác nhận", analyst_confirmed: "Chuyên viên xác nhận",
  fraud: "Lừa đảo", cyber: "An ninh mạng", system_cases: "Từ các hồ sơ", system_security: "Từ sự cố bảo mật", news: "Tin tham khảo", manual: "Biên soạn thủ công",
  suggested: "Gợi ý", draft: "Bản nháp", published: "Đã xuất bản", rejected: "Đã từ chối", archived: "Đã lưu trữ",
  reviewed: "Đã duyệt", exported: "Đã xuất", open: "Đang mở", acknowledged: "Đã tiếp nhận", new: "Mới",
  hook: "Câu mở", story: "Câu chuyện tổng hợp", how_they_manipulate: "Cách dẫn dắt", stop_moment: "Khoảnh khắc dừng lại", if_happened: "Khi sự việc đã xảy ra", reassurance: "Lời nhắn hỗ trợ", warning_signs: "Dấu hiệu cảnh báo", safe_script: "Cách phản hồi an toàn",
};

export function displayLabel(value: string | null | undefined, fallback = "Chưa rõ"): string {
  if (!value?.trim()) return fallback;
  const key = value.replace(/^tactic_profile\./, "").replace(/\.value$/, "");
  if (Object.hasOwn(labels, key)) return labels[key];
  // Unknown enum slugs must not leak into prose. Free text/evidence is preserved.
  return /^[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(key) ? "Chưa có nhãn" : value;
}

export function displayProfileValue(value: string | string[] | null): string {
  return Array.isArray(value) ? value.map((item) => displayLabel(item)).join(" · ") || "Chưa rõ" : displayLabel(value);
}

/** Chỉ dịch giá trị enum trong 3 mẫu lý do do compareEnumFields tạo ra. */
export function displayReason(value: string): string {
  const match = value.match(/^(?:(Khác biệt ở trường: ))?((?:Phương thức tiếp cận|Vai trò mạo danh|Hành động yêu cầu|Công cụ yêu cầu sử dụng|Kênh chuyển tiền): )(Trùng khớp|Khác nhau|Thiếu dữ liệu ở ít nhất một ca) \(([a-z][a-z0-9_]*|không rõ)(?: vs ([a-z][a-z0-9_]*|không rõ))?\)$/);
  if (!match) return value;
  const [, prefix, field, comparison, first, second] = match;
  if ((comparison === "Trùng khớp") !== (second === undefined)) return value;
  const label = (token: string) => Object.hasOwn(labels, token) ? labels[token] : token;
  return `${prefix ?? ""}${field}${comparison} (${label(first)}${second === undefined ? "" : ` với ${label(second)}`})`;
}

export function caseReference(id: string): string {
  return `HS-${id.replace(/-/g, "").slice(-8).toUpperCase()}`;
}
