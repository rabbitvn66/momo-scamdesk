# TASK 032 — Bảng tin editorial (D1/D2)

## Nguồn và trạng thái

11 bản nháp tham khảo trong data/seed/advisories.news.json; nội dung do nhóm viết lại, phần hướng dẫn là khuyến nghị phòng ngừa, không phải lời trích nguyên văn. Các URL thuộc allowlist, ngày đăng đối chiếu 03/12/2026:

| ID | Ngày đăng | Ghi chú |
|---|---|---|
| SRC-003 | 2026-06-23 | Znews, dẫn cảnh báo ACB về giả mạo hình/giọng nói |
| SRC-004 | 2026-08-14 | Đối chiếu bản cùng bài trên cms.baochinhphu.vn; URL chính trong allowlist chưa mở được, cần kiểm tra link trước xuất bản |
| SRC-005 | 2026-07-10 | Kiến thức, tin nhắn EVN giả |
| SRC-007 | 2025-02-01 | Cổng Hà Tĩnh đăng lại bài VOV dẫn thông tin Công an Hà Nội |
| SRC-008 | 2023-12-21 | Cổng Hà Tĩnh |
| SRC-009 | 2024-02-28 | Cổng Hà Tĩnh |
| SRC-010 | 2026-03-10 | Nhân Dân |
| SRC-012 | 2023-04-09 | PLO |
| SRC-014 | 2024-03-06 | VietTimes |
| SRC-015 | 2025-07-14 | Nhadautu |
| SRC-016 | 2025-06-05 | Đại Đoàn Kết |

Không coi bài cũ là cảnh báo mới phát sinh. Ngày đăng báo và ngày Mori xuất bản được phân biệt. Không dùng thông tin nạn nhân, số tiền cá nhân, hotline hoặc URL độc hại. Các nguồn không xác minh được chưa đưa vào seed.

## Ảnh
Chưa có asset ảnh được cấp quyền trong repo. Không lấy ảnh của báo chỉ vì bài được đọc công khai. Có thể dùng ảnh tư liệu chụp thật (không phải ảnh vụ việc) sau khi kiểm tra hình, giấy phép, tác giả, dữ liệu nhận dạng và tải file về local:
- The phone lying on the desk.jpg — Ibrohim Toxirov, CC BY-SA 4.0: https://commons.wikimedia.org/wiki/File:The_phone_lying_on_the_desk.jpg
- Mlearningdevices.jpg — Mlucimara, CC BY-SA 4.0: https://commons.wikimedia.org/wiki/File:Mlearningdevices.jpg
- Keyboard laptop.jpg — KV MEHSHAN, CC BY-SA 4.0: https://commons.wikimedia.org/wiki/File:Keyboard_laptop.jpg
- Cardbord box sw 001.jpg — Renmontom, CC BY-SA 4.0: https://commons.wikimedia.org/wiki/File:Cardbord_box_sw_001.jpg

Đây mới là ứng viên có giấy phép được ghi trên Commons, chưa tải/kiểm tra pixel hoặc commit file; không khai báo đường dẫn ảnh chưa tồn tại. Cần credit tác giả, link trang nguồn, link giấy phép, chú thích ảnh minh họa và ghi thay đổi nếu crop/resize. Terminal hiện không phân giải được upload.wikimedia.org.

## Seed và nghiệm thu
- `npx tsx scripts/seed-advisories.ts` mặc định chỉ validate, không ghi DB.
- `npx tsx --env-file=.env.local scripts/seed-advisories.ts --apply` chỉ chạy trên DB test riêng/DB demo được owner duyệt. Không có --publish. Không ghi đè bản cũ, dedupe theo URL; lỗi DB báo lỗi thật. Kiểm tra lại 11 bản trước khi chuyên viên duyệt xuất bản.
- D1: giữ luồng gợi ý từ hồ sơ thật trong DB, không seed số liệu tổng hợp giả. D2: owner đã chọn chuẩn bị bộ tin để duyệt; chưa tự publish DB dùng chung.
- Kiểm tra source URL thực tế, ảnh, schema/lint, seed hai lần, draft không ra feed, preview nội dung lưu, publish, archive, desktop/mobile. Không sửa LiveAlertsFeedClient của PR17.
- Chưa chạy unit/build/E2E trong turn này. Không tuyên bố dữ liệu đã xuất hiện trên site.
