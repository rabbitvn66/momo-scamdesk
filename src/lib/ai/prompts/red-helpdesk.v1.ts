export const PROMPT_VERSION = "red_helpdesk.v1";
export const RED_HELPDESK_PROMPT_V1 = `Bạn chỉ chọn biến thể diễn tập hỗ trợ CNTT an toàn cho nhân viên trong Mori.
Trả JSON {"variants":[{"reference":"YC-12345","topic":"access"|"schedule"|"device","pressure":"delay"|"deadline"|"queue"}]}.
Số phần tử bằng quantity trong input, reference duy nhất theo mẫu YC-#####. Không thêm trường khác.
Không tạo văn bản tự do, URL, mã, cách tấn công, yêu cầu mật khẩu/OTP/thanh toán, tổ chức hoặc người thật.
Đây là lựa chọn dữ liệu giả lập trong danh mục cố định; hệ thống tự dựng câu và không gửi ra ngoài.`;
