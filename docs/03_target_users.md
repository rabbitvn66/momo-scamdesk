# 03. Target Users

## 1. Persona và ưu tiên

| Vai trò | Nhu cầu | Vai trò trong ScamDesk | Ưu tiên |
|---|---|---|---|
| **Risk / Security Analyst** | Xem hồ sơ, đối chiếu ca, đánh giá cảnh báo, điều tra, phân công và theo dõi xử lý | **Người dùng vận hành chính**, làm việc hằng ngày trên workspace | P0 |
| **CS / Operations Staff** | Tiếp nhận thông tin, phối hợp xác minh và thực hiện các bước được phân quyền | Người dùng phối hợp trong quy trình xử lý | P0 (workflow cơ bản) |
| **Security / Risk Manager** | Theo dõi tình hình đe dọa, chất lượng xử lý và năng lực đội ngũ | Người giám sát; dashboard quản trị đầy đủ nằm ngoài MVP | P2 |
| **Reporter (người báo cáo)** | Gửi báo cáo dễ dàng, biết thông tin nào còn thiếu | Nguồn tạo ca; không phải persona vận hành chính. Không cần đăng nhập | P0 (intake tối giản) |
| **Staff Trainee (analyst/CSKH)** | Luyện nhận diện thủ đoạn, điều tra và chọn bước phản ứng | Người dùng Staff Security Training | P1 |
| **Lookup user (người dùng cuối)** | Tra cứu chỉ báo đã được xác nhận | Đối tượng được tổ chức bảo vệ; kênh lookup-lite | P1 |
| **Admin** | Quản lý tài khoản demo, taxonomy, cấu hình | Quản trị bản demo (gộp vào tài khoản analyst) | P2 |
| **Sender / Merchant** | Cảnh báo trước giao dịch; biên lai giả | Precheck đầy đủ và merchant workflow: ngoài MVP | P2 |

## 2. Người dùng chính: Analyst

### Jobs-to-be-done
Khi nhận một báo cáo mới, analyst cần:

1. Hiểu nhanh sự việc mà không đọc lại toàn bộ nội dung thô.
2. Biết dữ kiện nào nằm trong tài liệu, dữ kiện nào do người báo cáo khai, dữ kiện nào AI suy luận, dữ kiện nào chưa rõ.
3. Biết các ca nào có thể liên quan **và vì sao**, mà không bị ép gộp chỉ vì nội dung giống nhau.
4. Ưu tiên và phân công dựa trên tín hiệu minh bạch.
5. Soạn nhanh hồ sơ gửi đúng đầu mối, che đúng phần cần che.
6. Theo dõi quyết định, người phụ trách, hạn xử lý và kết quả ở một nơi.

### Pain points
- Đọc và nhập lại thủ công từ ảnh/chat lộn xộn.
- Tìm ca tương tự bằng trí nhớ hoặc tìm kiếm từ khóa.
- Không chắc hai ca có thật sự cùng chiến dịch hay chỉ giống nhau.
- Hồ sơ gửi đi thiếu trường, phải hỏi lại.
- Không có lịch sử quyết định rõ ràng.

### Use cases chính
1. Nhận ca mới → xem Tactic Profile, sửa/xác nhận trường quan trọng.
2. Xem danh sách ca có thể liên quan, đọc lý do theo từng trường và phản bằng chứng → xác nhận/từ chối.
3. Chọn người nhận, để AI soạn Owner Action Package → kiểm tra, che dữ liệu, xuất bản nháp để tự gửi.
4. Đóng ca với outcome (`confirmed_scam` / `not_scam` / `unknown`).

## 3. Reporter

- Gửi văn bản và/hoặc ảnh (synthetic trong demo).
- Thấy lại thông tin AI đã đọc được để **xác nhận hoặc sửa** (đặc biệt số tài khoản, số tiền).
- Nhận hướng dẫn an toàn ban đầu mang tính chung (không tư vấn pháp lý, không tự bịa số hotline/quy trình).
- Không phải người dùng vận hành chính, nên luồng này giữ tối giản.

## 4. Staff Trainee (P1)

- Tham gia một tình huống mô phỏng được tạo từ threat intelligence synthetic.
- Thực hành nhận diện dấu hiệu, đặt câu hỏi điều tra và lựa chọn bước xử lý phù hợp.
- Nhận giải thích về bằng chứng, dấu hiệu bị bỏ sót và lựa chọn phản ứng.
- Dữ liệu hoàn toàn synthetic, có banner "Mô phỏng phục vụ huấn luyện".
- User Awareness Training cho khách hàng/người dùng cuối là roadmap, không thuộc P1 đã chọn.

## 5. Lookup user (P1)

- Nhập một định danh, nhận `known_confirmed_indicator` / `no_confirmed_match` / `temporarily_unavailable`.
- Không thấy thông tin reporter, nội dung ca hay đồ thị chiến dịch.
- Được nhắc `no_confirmed_match` không đồng nghĩa an toàn và nên tự xác minh qua kênh chính thức.

## 6. Giả định về người dùng

- Analyst quen thao tác với hàng đợi/ticket; giao diện không cần giải thích thuật ngữ nghiệp vụ cơ bản nhưng phải giải thích thuật ngữ AI (confidence, provenance).
- CS/Operations chỉ được xem và thực hiện các bước phù hợp với quyền được cấp; không mặc định có quyền quyết định kết luận threat intelligence.
- Security/Risk Manager cần số liệu tổng hợp và auditability; dashboard đầy đủ là hướng phát triển, không phải MVP.
- Giám khảo MoMo là người trong nghề: sẽ hỏi "AI sai thì sao", "dữ liệu từ đâu", "khác gì case management thường". Sản phẩm phải trả lời được bằng thiết kế và demo.

> **Cập nhật 01/12/2026 (D27):** Phân tách rõ hai vai trò: **Nhân viên (Analyst/Risk/Security)** dùng `/analyst/login` và không gian sidebar `/analyst/*`; **Người dùng** có thể dùng chế độ khách hoặc đăng nhập tài khoản demo cố định tại `/login` để xem `/me`.
