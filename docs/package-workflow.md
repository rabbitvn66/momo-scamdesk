# Đề nghị phối hợp xử lý — D3/D4 (TASK 031)

Quyết định owner: cho tạo đề nghị khi hồ sơ ready, in_progress hoặc closed; cho chuyên viên sửa nội dung bản nháp trước duyệt. Không mở lại/đổi kết luận hồ sơ đã đóng, không tạo role/phương thức gửi mới.

- Hai mẫu quản lý rủi ro và pháp chế giữ nhãn illustrative. Nội dung phân biệt dữ kiện, trích đoạn bằng chứng, khuyến nghị và thông tin thiếu. Hồ sơ not_scam dùng khung mẫu theo kết luận, không yêu cầu AI đưa ra cáo buộc ngược. Khi AI lỗi, khung mẫu dự phòng có nhãn; dữ liệu cũ chưa biết nguồn được ghi rõ.
- POST tạo bản nháp; giới hạn 3 cho mỗi hồ sơ/người nhận kiểm tra trước AI và trong transaction khi lưu. PATCH dùng revision trả về từ API GET/POST/PATCH. {action:"edit", revision, content} chỉ sửa tiêu đề, tóm tắt và danh sách nội dung ở draft. {status:"reviewed"|"exported", revision} chỉ tiến một bước. Không thể chỉnh nội dung sau duyệt. Tải lại nếu phiên bản đã đổi.
- Lưu, sửa, duyệt, xuất và audit đi cùng transaction. Không ghi nguyên văn nội dung vào audit. Mã phiên bản dựa vào trạng thái và nội dung thực tế, không phải token phân quyền. RBAC analyst và ràng buộc case_id vẫn bắt buộc.
- Che lại định danh đã biết và các mẫu liên hệ phổ biến; không tự tuyên bố đã loại bỏ mọi dữ liệu cá nhân. Chỉ dùng dữ liệu mô phỏng; chuyên viên vẫn phải rà soát nội dung và bằng chứng trước khi duyệt.
- Xuất chỉ cho phép sao chép nội dung đã duyệt; không có kết nối với ngân hàng, gửi email hoặc thực thi.

Không migration, không seed/backfill hoặc thao tác database dùng chung.

## Nghiệm thu cần thực thi trên test DB riêng
npm run typecheck; npm run lint; npm test; npm run build; npm run e2e:new. Kiểm tra tạo cả ba trạng thái hợp lệ, các trạng thái bị từ chối, role sai, case khác, sửa và tải lại, redaction, hai phiên cùng revision, rollback audit, giới hạn đồng thời, duyệt rồi xuất, clipboard, lỗi mạng. Kiểm tra AI thật và fallback, closed/not_scam. Các test chưa chạy không được coi là PASS.
