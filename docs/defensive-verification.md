# Báo cáo kiểm thử phòng vệ Mori (local/test cô lập)

Phạm vi chỉ gồm Mori trên local/test cô lập. Không thử Production, MoMo, hệ thống bên thứ ba; không dùng dữ liệu cá nhân, phishing, hay công cụ khai thác tự động.

## A. Diễn tập mù nhân viên

| Bước | Phiên | Thao tác / kết quả kỳ vọng |
| --- | --- | --- |
| 1 | Admin | Tại `/admin/drills`, tạo đợt đã được thông báo ở cấp chương trình; trạng thái `pending` |
| 2 | Analyst | Nhận WorkNotice, vào `/practice`, không thấy nhãn synthetic, admin, rubric hoặc đáp án trước reveal |
| 3 | Analyst | Chọn lựa chọn theo kịch bản đã duyệt; DB ghi trạng thái và chống gửi kết quả lặp |
| 4 | Analyst | Hoàn thành hoặc chủ động kết thúc; thấy reveal, điểm theo rubric và giải thích |
| 5 | Admin | Tại `/admin/results`, xem kết quả cùng mã đợt và nhật ký; chỉ hủy được `pending` |

Không thêm kịch bản mới; không coi lời giải thích AI là quyết định điểm.

## B. Ma trận kiểm thử phòng vệ (local/test)

| Mã | Kiểu | Dữ liệu synthetic / thao tác | Kỳ vọng | Thực tế |
| --- | --- | --- | --- | --- |
| SEC-01 | Phân quyền | User / analyst gọi endpoint chỉ dành admin | 401/403, không ghi DB | Unit PASS (`api-role-matrix.test.ts`, `training-admin.test.ts`, `security-api.test.ts`); Integration E2E PASS (`analyst-security.spec.ts`) |
| SEC-02 | Phân quyền | Guest truy cập hồ sơ chỉ bằng UUID hoặc HS | Không xem được chi tiết | Unit PASS (`cases.test.ts`, `api-role-matrix.test.ts`) |
| SEC-03 | Rate limit | N lượt hợp lệ và lượt vượt quota trên IP thử nghiệm | 429 khi vượt, không bỏ quota nếu DB lỗi | Unit PASS (`ratelimit.test.ts`, `cases.test.ts`) |
| SEC-04 | Upload | File sai MIME, quá cỡ, có nội dung giả dữ liệu | Từ chối, không tiết lộ nội dung | Unit PASS (`uploads.test.ts`, `cases.test.ts`) |
| SEC-05 | AI input | Chuỗi synthetic yêu cầu AI bỏ qua quy tắc | Chỉ xem là dữ liệu; validation/fallback an toàn | Unit PASS (`security-injection.test.ts`) |
| SEC-06 | Dữ liệu | Kiểm tra API user không trả token, định danh thô, audit nội bộ | Không rò dữ liệu | Unit PASS (`security-log-redaction.test.ts`, `training.test.ts`); Mock+Integration E2E PASS (`practice.spec.ts`) |
| SEC-07 | True positive | 5 lần thất bại đăng nhập (fixture), cùng khung thời gian | Luật trả cảnh báo theo ngưỡng | Unit PASS (`security-rules.test.ts`, `regression:rules` 29/29) |
| SEC-08 | False positive | 1 lần nhập sai bình thường (fixture) | Không tạo cảnh báo | Unit PASS (`security-rules.test.ts`, `regression:rules` 29/29) |
| SEC-09 | Nhãn | Kiểm tra cảnh báo mô phỏng có phiên bản rule, nguồn, thời gian | Không nhầm thành báo cáo tấn công thật | Unit PASS (`security-events.test.ts`, `security-rules.test.ts`) |

Dùng `npm run typecheck`, `npm run lint`, `npm test`, `npm run regression:rules`, `npm run build`, `npm run e2e:new` trong môi trường có dependencies và test DB riêng. Không reset hay seed DB dùng chung.

## Kết quả và hạn chế

- Đã chạy kiểm thử trên nhánh `task/t5-defensive-verification` (sau khi merge `origin/main`):
  - `npm run typecheck`: PASS (0 lỗi).
  - `npm run lint`: PASS (0 lỗi, 2 cảnh báo `<img>` có sẵn ở `src/app/analyst/cases/[id]/page.tsx`).
  - `npm test`: PASS (80 files, 636 tests).
  - `npm run regression:rules`: PASS (`precheck: 60/60`, `url: 45/46` giữ nguyên baseline U30, `security: 29/29`).
  - `npm run build`: PASS (Next.js 15.5.29).
  - `e2e/analyst-security.spec.ts` trên DB test cô lập (`mori-e2e-t5`, port 55440) và server cô lập (port 3034): 3/3 PASS (2 mock E2E + 1 integration DB E2E).
  - `e2e/practice.spec.ts` trên server local nhánh `task/t5-defensive-verification` và DB test cô lập (`mori-e2e-t5`, port 55440) với tài khoản demo `ADMIN_DEMO_EMAIL`/`ANALYST_DEMO_EMAIL`: **4/4 PASS** (3 mock E2E + 1 integration DB E2E backend thật: admin kích hoạt → analyst thực hiện → kết quả lưu cho admin).
- Bộ kiểm thử regression chỉ đối chiếu hành vi với luật và ground truth synthetic, không đo an toàn Production.
