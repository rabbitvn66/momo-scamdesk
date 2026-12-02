# Kế hoạch kiểm thử phòng vệ Mori (synthetic, chưa thực thi)

Phạm vi chỉ gồm Mori trên local/test cô lập. Không thử Production, MoMo, hệ thống bên thứ ba; không dùng dữ liệu cá nhân, phishing, hay công cụ khai thác tự động. **Tài liệu này là kịch bản kiểm thử, không phải báo cáo PASS.**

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
| SEC-01 | Phân quyền | User / analyst gọi endpoint chỉ dành admin | 401/403, không ghi DB | Chưa chạy |
| SEC-02 | Phân quyền | Guest truy cập hồ sơ chỉ bằng UUID hoặc HS | Không xem được chi tiết | Chưa chạy |
| SEC-03 | Rate limit | N lượt hợp lệ và lượt vượt quota trên IP thử nghiệm | 429 khi vượt, không bỏ quota nếu DB lỗi | Chưa chạy |
| SEC-04 | Upload | File sai MIME, quá cỡ, có nội dung giả dữ liệu | Từ chối, không tiết lộ nội dung | Chưa chạy |
| SEC-05 | AI input | Chuỗi synthetic yêu cầu AI bỏ qua quy tắc | Chỉ xem là dữ liệu; validation/fallback an toàn | Chưa chạy |
| SEC-06 | Dữ liệu | Kiểm tra API user không trả token, định danh thô, audit nội bộ | Không rò dữ liệu | Chưa chạy |
| SEC-07 | True positive | 5 lần thất bại đăng nhập (fixture), cùng khung thời gian | Luật trả cảnh báo theo ngưỡng | Có unit assertion, chưa chạy |
| SEC-08 | False positive | 1 lần nhập sai bình thường (fixture) | Không tạo cảnh báo | Có unit assertion, chưa chạy |
| SEC-09 | Nhãn | Kiểm tra cảnh báo mô phỏng có phiên bản rule, nguồn, thời gian | Không nhầm thành báo cáo tấn công thật | Chưa chạy |

Dùng `npm run typecheck`, `npm run lint`, `npm test`, `npm run regression:rules`, `npm run build`, `npm run e2e:new` trong môi trường có dependencies và test DB riêng. Không reset hay seed DB dùng chung.

## Kết quả và hạn chế

- Tại thời điểm viết: chưa thực thi kiểm thử local/E2E; không có số liệu độ chính xác/khả năng phát hiện thực tế.
- Bộ kiểm thử regression chỉ đối chiếu hành vi với luật và ground truth synthetic, không đo an toàn Production.
- Cần kiểm chứng UI ba vai trò, API/DB tích hợp và xử lý ngoại lệ trước khi chuyển PR khỏi draft.
- Nếu phát hiện lỗi, ghi tên test/commit, đầu vào đã che, kết quả thực, hướng khắc phục vào PR; không điều chỉnh nhãn sau khi thấy kết quả để tạo PASS.
