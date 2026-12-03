# Lập báo cáo xử lý — D3/D4 (TASK 031)

Quyết định owner: cho tạo đề nghị khi hồ sơ ready, in_progress hoặc closed; cho chuyên viên sửa nội dung bản nháp trước duyệt. Không mở lại/đổi kết luận hồ sơ đã đóng, không tạo role/phương thức gửi mới.

- Hai loại báo cáo: đánh giá rủi ro và tổng hợp bằng chứng, giữ nhãn illustrative. Các mã risk_lead và legal cùng trường recipient được giữ để tương thích dữ liệu/API; không biểu thị phòng ban tiếp nhận. Báo cáo lịch sử không bị sửa tự động. Nội dung phân biệt dữ kiện, trích đoạn bằng chứng, khuyến nghị và thông tin thiếu. Hồ sơ not_scam dùng khung mẫu theo kết luận, không yêu cầu AI đưa ra cáo buộc ngược. Khi AI lỗi, khung mẫu dự phòng có nhãn; dữ liệu cũ chưa biết nguồn được ghi rõ.
- POST tạo bản nháp; giới hạn 3 cho mỗi hồ sơ/loại báo cáo kiểm tra trước AI và trong transaction khi lưu. PATCH dùng revision trả về từ API GET/POST/PATCH. {action:"edit", revision, content} chỉ sửa tiêu đề, tóm tắt và danh sách nội dung ở draft. {status:"reviewed"|"exported", revision} chỉ tiến một bước. Không thể chỉnh nội dung sau duyệt. Tải lại nếu phiên bản đã đổi.
- Lưu, sửa, duyệt, xuất và audit đi cùng transaction. Không ghi nguyên văn nội dung vào audit. Mã phiên bản dựa vào trạng thái và nội dung thực tế, không phải token phân quyền. RBAC analyst và ràng buộc case_id vẫn bắt buộc.
- Che lại định danh đã biết và các mẫu liên hệ phổ biến; không tự tuyên bố đã loại bỏ mọi dữ liệu cá nhân. Chỉ dùng dữ liệu mô phỏng; chuyên viên vẫn phải rà soát nội dung và bằng chứng trước khi duyệt.
- Phần bằng chứng và dữ kiện ghi nhận trong bản AI được dựng bằng code từ hồ sơ; không lấy câu bằng chứng do AI tự viết. Khi sửa bản nháp, mỗi dòng bằng chứng phải khớp trích đoạn text có `verified_verbatim=true` và không có provenance `inferred` trong hồ sơ; có thể bỏ trích đoạn, không thêm bằng chứng chưa xác minh.
- Xuất chỉ cho phép sao chép nội dung đã duyệt; không có kết nối với ngân hàng, gửi email hoặc thực thi.

Không migration, không seed/backfill hoặc thao tác database dùng chung.

## Nghiệm thu cần thực thi trên test DB riêng
npm run typecheck; npm run lint; npm test; npm run build; npm run e2e:new. Kiểm tra tạo cả ba trạng thái hợp lệ, các trạng thái bị từ chối, role sai, case khác, sửa và tải lại, redaction, hai phiên cùng revision, rollback audit, giới hạn đồng thời, duyệt rồi xuất, clipboard, lỗi mạng. Kiểm tra AI thật và fallback, closed/not_scam. Các test chưa chạy không được coi là PASS.

### Bổ sung review
Chỉ đưa trích đoạn text có verified_verbatim=true, không inferred, vào evidence_excerpts; loại trích đoạn chưa xác minh khỏi tactic_profile gửi AI. Ảnh và trích đoạn chưa kiểm chứng cần chuyên viên đối chiếu riêng. Khi không có trích đoạn đủ điều kiện, không để AI tạo tóm tắt bằng chứng giả. Ghi kết luận tại lúc lưu và duyệt; nếu kết luận đổi, không duyệt/xuất phiên bản cũ. Bản nháp cũ chưa có snapshot cần lưu lại; bản đã duyệt thiếu snapshot không được xuất tiếp. Dữ liệu lịch sử cần che thêm được hiển thị bản đã che với cảnh báo, không cho xuất/sao chép bản đã duyệt bị thay đổi. Không sửa lịch sử trong DB. Giới hạn redaction không thay thế việc rà soát thủ công.

Nếu kết luận thay đổi, bản đã duyệt/xuất cũ chỉ để tham khảo, không cho sao chép từ giao diện. Khi sao chép phải kiểm tra lại phiên bản và kết luận qua API. Mã phiên bản và kết luận không thay thế việc chuyên viên kiểm tra nội dung.

E2E riêng tại `e2e/package-proposals.spec.ts` chỉ chạy khi `PACKAGE_E2E_ISOLATED=1`, `E2E_WITH_DB=1`, có `DATABASE_URL` của PostgreSQL test riêng, `E2E_PACKAGE_CASE_ID` hợp lệ và tài khoản analyst test. Bài test tạo hai loại báo cáo, lưu và tải lại bản nháp, kiểm tra revision hai phiên, duyệt, xuất và clipboard. Bài test cũng kiểm chứng rollback audit và giới hạn tạo đồng thời trực tiếp trên PostgreSQL test; unit mock không thay cho bằng chứng này.

Bài kiểm thử package trên DB riêng còn gửi bốn yêu cầu tạo đồng thời để xác nhận quota 3/recipient, gửi hai bản sửa với cùng revision đồng thời để xác nhận chỉ một bản được lưu, rồi tạo trigger chỉ trong DB test làm lỗi ghi `edit_package` audit để kiểm tra rollback nội dung và audit. Trigger được gỡ trong `finally`. Bài test khác xác nhận hồ sơ `closed/not_scam` dùng mẫu không cáo buộc, `in_progress` được tạo, hồ sơ chưa xác nhận bị từ chối, trạng thái/kết luận hồ sơ giữ nguyên, package không truy cập được qua case khác, và user/admin/anonymous bị chặn. Chạy trên một DB `mori_e2e_*` mới hoặc kiểm tra còn case đủ điều kiện chưa có package; không trỏ `DATABASE_URL` sang DB dùng chung. `E2E_TEST_DATABASE_URL` phải khớp chính xác `DATABASE_URL`, host phải là loopback, port phải rõ ràng, và không đặt `BASE_URL`.
