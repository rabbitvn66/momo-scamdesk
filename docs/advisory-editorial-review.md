# TASK 032 — Bảng tin editorial (D1/D2)

## Bộ tin đối chiếu ngày 03/12/2026
10 bản nháp tham khảo; từng URL gốc mở được trong công cụ tra cứu, ngày đăng và ý chính đã đối chiếu. Nội dung viết lại, khuyến nghị phòng ngừa do nhóm biên tập. Không coi ngày đăng Mori là ngày sự việc phát sinh.

| ID | Ngày đăng | Nguồn |
|---|---|---|
| SRC-003 | 2026-06-23 | Znews (ACB) |
| SRC-005 | 2026-07-10 | Kiến thức |
| SRC-008 | 2023-12-21 | Cổng Hà Tĩnh |
| SRC-009 | 2024-02-28 | Cổng Hà Tĩnh |
| SRC-010 | 2026-03-10 | Nhân Dân |
| SRC-012 | 2023-04-09 | PLO |
| SRC-013 | 2024-03-03 | Thời báo Tài chính Việt Nam |
| SRC-014 | 2024-03-06 | VietTimes |
| SRC-015 | 2025-07-14 | Nhadautu |
| SRC-016 | 2025-06-05 | Đại Đoàn Kết |

SRC-004 và SRC-007 bị loại khỏi bộ seed vì không mở được URL trực tiếp; không kết luận website đã chết. Allowlist D01 nguyên vẹn. Không sửa/xóa bản tin lịch sử trong DB. Hệ thống không crawl.

## Ảnh tư liệu
Đã tải và kiểm tra trực quan hai ảnh từ Wikimedia Commons: The phone lying on the desk.jpg (Ibrohim Toxirov, CC BY-SA 4.0) https://commons.wikimedia.org/wiki/File:The_phone_lying_on_the_desk.jpg ; Keyboard laptop.jpg (KV MEHSHAN, CC BY-SA 4.0) https://commons.wikimedia.org/wiki/File:Keyboard_laptop.jpg . Bản lưu cục bộ được thu nhỏ 1200 × 900, mã hóa lại JPEG và bỏ EXIF; mô tả và ghi công nằm trong `data/seed/advisory-images.json`. Ảnh điện thoại gắn bài cuộc gọi giả mạo; ảnh bàn phím gắn bài tuyển dụng trực tuyến. Tám bản tin còn lại không có ảnh vì chưa xác minh được tư liệu riêng phù hợp và quyền sử dụng; không tái sử dụng ảnh như thể đó là ảnh vụ việc.
Editor cho chuyên viên chọn, đổi hoặc bỏ một trong hai ảnh có đủ metadata trong `data/seed/advisory-images.json`; ảnh lưu trong nội dung bản nháp qua PATCH có kiểm tra version và audit. Server đối chiếu toàn bộ metadata với manifest, không nhận metadata ảnh tự khai. Bản tin đã seed trước đó có thể thêm ảnh qua editor. Tám bản tin còn lại hiển thị không ảnh. Ảnh tư liệu minh họa không phải bằng chứng vụ việc. Với CC BY-SA, ảnh phái sinh giữ giấy phép tương ứng. Không hotlink, không ảnh AI, không copy ảnh bài báo nếu chưa có quyền.

## Seed và nghiệm thu
- D1: giữ gợi ý thực từ hồ sơ DB với ngưỡng D28; không tạo số liệu tổng hợp giả. D2: chuẩn bị bộ để chuyên viên đối chiếu, duyệt từng nội dung trước xuất bản.
- `npx tsx scripts/seed-advisories.ts` mặc định validate, không ghi DB. Chỉ `npx tsx --env-file=.env.local scripts/seed-advisories.ts --apply` trên DB test riêng hoặc DB demo được owner cho phép. Không --publish. Toàn bộ file validate trước ghi; dedupe theo URL; lỗi DB không coi là duplicate. Không cập nhật đè bản hiện hữu.
- Kiểm tra thực tế 10 draft, chạy lại seed, quyền analyst, nguồn/ảnh, đồng thời hai phiên, audit failure rollback, duyệt rồi thu hồi, feed công khai không lộ bản nháp. Không thay đổi polling PR17.
- Seed dry-run chỉ xác thực file; không seed hay publish DB dùng chung. E2E cô lập ở `e2e/advisory-editorial.spec.ts` yêu cầu `ADVISORY_E2E_ISOLATED=1`, PostgreSQL test riêng và tài khoản analyst test; không chạy trên Preview hoặc DB dùng chung.

### Kiểm soát phiên bản và audit
Các thao tác sửa, soạn AI, xuất bản, từ chối và thu hồi gửi `expected_updated_at` từ bản đang hiển thị. Server khóa dòng, so sánh trạng thái/phiên bản, lưu thay đổi cùng audit trong transaction. Gợi ý làm mới không báo thành công nếu ghi DB thất bại. Chặn xuất bản nguồn news không nằm trong bộ đã đối chiếu hoặc ảnh ngoài manifest. Có nút từ chối/thu hồi thực tế và tab đã từ chối. Không sửa polling của TASK 029. Kiểm thử transaction PostgreSQL thật vẫn cần DB test riêng.

### Nghiệm thu ngưỡng và regression
Tại lúc xuất bản system_cases công khai, query lại ca non-sim cùng họ trong 7 ngày, khóa các dòng được đọc, kiểm tra cả ngưỡng đã duyệt và số đếm hiện tại, ghi số đếm mới trong audit; nếu không đủ ngưỡng giữ nguyên draft. Số liệu hiển thị là snapshot lúc tổng hợp, không gọi là số trực tiếp. Không đổi họ kịch bản/nhóm của bản tin đã gắn nguồn. Seed cũng kiểm tra đúng ngày đã đối chiếu. Test route và transaction mock không chứng minh rollback thực trên PostgreSQL; cần E2E trên DB test cô lập để xác nhận.
