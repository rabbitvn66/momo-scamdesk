/**
 * @file vocab.ts
 * @description Từ vựng gợi ý (suggested vocabulary) cho các trường thủ đoạn trong Tactic Profile (Task T5).
 * 
 * Mục đích:
 * - Hạn chế sự phân mảnh giá trị tự do từ LLM (ví dụ "police_officer" vs "cong_an").
 * - Cung cấp danh sách slug chuẩn ^[a-z0-9_]+$ rút từ 3 họ kịch bản chính và seed data.
 * - Cung cấp hàm thuần chuẩn hóa slug `toSlug()` để normalize chuỗi bất kỳ về slug hợp lệ.
 */

// 1. Slug Regex: chỉ bao gồm ký tự thường a-z, chữ số 0-9 và dấu gạch dưới _
export const SLUG_REGEX = /^[a-z0-9_]+$/;

// 2. Gợi ý cho impersonated_role
export const SUGGESTED_ROLES = [
  // police_impersonation
  "police_officer",
  "investigator",
  "prosecutor",
  "court_official",
  "traffic_police",
  "ministry_official",

  // investment_or_job
  "recruiter",
  "customer_support",
  "financial_expert",
  "investment_broker",
  "e_commerce_staff",

  // fake_receipt
  "buyer",
  "shipper",
  "merchant",

  // other common
  "bank_staff",
  "telecom_agent",
  "tech_support",
  "tax_officer",
  "other",
] as const;

// 3. Gợi ý cho requested_action
export const SUGGESTED_ACTIONS = [
  // Tài chính & chuyển tiền
  "transfer_money",
  "pay_deposit",
  "pay_fee",
  "top_up_vip",
  "advance_payment",
  
  // Xác thực & chiếm đoạt tài khoản
  "share_otp",
  "provide_credentials",
  "verify_biometrics",

  // Cài đặt phần mềm & truy cập liên kết
  "install_app",
  "access_link",
  "scan_qr",
  "open_file",

  // Che giấu & đe dọa
  "keep_secret",
  "screen_share",
  "other",
] as const;

// 4. Gợi ý cho requested_tool
export const SUGGESTED_TOOLS = [
  "telegram",
  "zalo",
  "whatsapp",
  "fake_app",
  "remote_desktop_anydesk",
  "remote_desktop_teamviewer",
  "fake_portal",
  "sms_brandname_fake",
  "other",
] as const;

// 5. Gợi ý cho payment_channel
export const SUGGESTED_CHANNELS = [
  "bank_transfer",
  "ewallet",
  "qr_payment",
  "cryptocurrency",
  "telecom_scratch_card",
  "game_card",
  "pawn_or_loan",
  "other",
] as const;

/**
 * Hàm thuần chuẩn hóa một chuỗi bất kỳ thành slug ^[a-z0-9_]+$.
 * - Bỏ dấu tiếng Việt
 * - Chuyển chữ thường
 * - Thay thế dấu gạch ngang, khoảng trắng, ký tự đặc biệt bằng dấu gạch dưới _
 * - Gom nhiều dấu _ thành 1 và cắt bỏ _ ở đầu/cuối chuỗi
 */
export function toSlug(input: string | null | undefined): string | null {
  if (!input || typeof input !== "string") return null;

  const trimmed = input.trim();
  if (!trimmed) return null;

  // Nếu đã khớp slug regex thì trả về luôn
  if (SLUG_REGEX.test(trimmed)) {
    return trimmed;
  }

  // Bỏ dấu tiếng Việt
  const normalized = trimmed
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();

  // Thay các ký tự không phải a-z, 0-9 bằng _
  const slug = normalized
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  return slug || null;
}
