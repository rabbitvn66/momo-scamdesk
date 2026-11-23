# 02. Product Idea

## 1. Một câu

**ScamDesk là không gian làm việc AI giúp đội Risk/CSKH của fintech biến các báo cáo lừa đảo rời rạc thành hồ sơ có bằng chứng, liên kết các vụ việc theo thủ đoạn, và điều phối xử lý có người chịu trách nhiệm đến khi đóng.**

Định vị: **AI-powered Fraud Intelligence & Response Workspace.**

ScamDesk **không** phải: chatbot kiểm tra link, công cụ tra cứu tài khoản đáng ngờ, ứng dụng cam kết thu hồi tiền, hệ thống tự động chặn tài khoản.

## 2. Bốn câu hỏi analyst cần trả lời

| Câu hỏi | ScamDesk giúp bằng |
|---|---|
| Chuyện gì đã xảy ra, bằng chứng đâu? | Trích xuất + Tactic Profile kèm bằng chứng và nguồn gốc (`in_material` / `reporter_statement` / `inferred`) |
| Ca này liên quan đến ca nào? | Matching theo từng trường, có lý do và phản bằng chứng; trùng định danh là tín hiệu riêng |
| Việc tiếp theo là gì, ai làm? | Đề xuất ưu tiên, bước tiếp theo, Owner Action Package |
| Ta học được gì? | Kết quả đóng ca có nhãn → bộ đánh giá, gap report |

## 3. Ba năng lực cốt lõi

### A. Tactic Profile (lớp tri thức dùng chung)
Mỗi ca được biểu diễn bằng một hồ sơ chiến thuật có cấu trúc: vector tiếp cận, vai/tổ chức bị giả danh, hành động bị yêu cầu (và công cụ/app được yêu cầu cài), kênh thanh toán, các bước kịch bản, mẫu URL, dấu hiệu đặc trưng. Định danh cụ thể (số tài khoản, SĐT, domain) lưu riêng.

### B. Cross-case matching có thể giải thích và đánh giá
So khớp **từng trường**; trọng số **theo độ hiếm** (giá trị phổ biến như "giả công an" đóng góp ít, dấu hiệu hiếm đóng góp nhiều). Điểm do **code** tính; LLM chỉ đánh giá các trường văn bản tự do và viết giải thích. Analyst xác nhận/từ chối/gỡ.

### C. Issue-to-Resolution qua Owner Action Package
AI soạn **bản nháp** gói đề nghị theo từng người nhận (mặc định: nhóm nội bộ Risk lead/pháp chế), gồm dữ kiện, bằng chứng, thông tin còn thiếu, phần cần che. Analyst kiểm tra và tự gửi qua kênh chính thức. Workflow (owner, trạng thái, hạn) chỉ để theo dõi gói đó, không phải điểm khác biệt.

## 4. Simulator — AI đóng vai kẻ lừa đảo (synthetic)

Một thư viện kịch bản (persona) dùng chung cho hai việc:

1. **Trình sinh biến thể (P0):** từ chiến dịch gốc, sinh ca *cùng chiến dịch nhưng khác định danh/câu chữ* (hard positive) và ca *cùng họ kịch bản nhưng khác chiến dịch* (hard negative). Dùng để tạo bộ đánh giá viết mù và dữ liệu nền. Kết quả chạy qua pipeline cho ra **gap report**: loại biến thể nào qua mặt được matching, loại nào bị gộp nhầm.
2. **Chế độ luyện tập (P1):** trò chuyện với persona kẻ lừa mô phỏng, cuối buổi được giải thích dấu hiệu nhận biết. Định vị là công cụ **đào tạo analyst/CSKH** và phần tương tác cho giám khảo; không tuyên bố thay đổi hành vi người dùng đại chúng.

**"Test xem MoMo có lỗi gì" được hiểu và giới hạn như sau:** chạy biến thể synthetic qua **pipeline của ScamDesk** và xuất gap report. **Không** thử nghiệm bảo mật lên hệ thống hay ứng dụng thật của MoMo hoặc bên thứ ba.

## 5. Cầu nối bảo vệ người dùng (P1): Lookup-lite

Sau khi analyst xác nhận một định danh thuộc chiến dịch và bật chia sẻ, người dùng có thể tra cứu chính xác (không dùng LLM) và nhận cảnh báo đã duyệt. `no_confirmed_match` **không** có nghĩa là an toàn. Chỉ làm sau khi P0 ổn định.

## 6. Nguyên tắc sản phẩm

1. **Analyst-first.** Intake chỉ là điểm vào.
2. **AI đề xuất, con người quyết định.**
3. **Bằng chứng trước kết luận.** Mọi trường quan trọng truy ngược được về nguồn (file + đoạn trích).
4. **Không chắc chắn phải hiển thị.** "Có báo cáo" ≠ "đã xác nhận lừa đảo".
5. **Quyết định đảo ngược được.** Sửa, từ chối, gỡ liên kết; mọi thay đổi có audit.
6. **Riêng tư từ thiết kế.** Chỉ dữ liệu cần thiết, che thông tin nhạy cảm, giới hạn quyền xem và thời gian lưu.
7. **Không hứa suông.** Không thu hồi tiền, không thay thế ngân hàng/cơ quan chức năng, không tự khóa tài khoản.

## 7. Điều ScamDesk không tuyên bố

- Không xác định chắc chắn một cá nhân/tài khoản là tội phạm.
- Không chứng minh biên lai là giả chỉ bằng hình ảnh.
- Không cam kết ngăn chặn mọi vụ lừa đảo hoặc thu hồi tiền.
- Không thay thế quy trình xác minh của ngân hàng, ví điện tử hoặc cơ quan chức năng.
- Không dùng số lượng ca synthetic để tuyên bố hiệu quả ngoài thực tế.
- Không coi nội dung từ nguồn công khai là quy tắc đã xác thực.

## 8. Thông điệp demo

> ScamDesk biến báo cáo rời rạc thành hồ sơ có bằng chứng, tìm mối liên hệ giữa các vụ việc bằng cách so sánh từng thành phần của thủ đoạn, rồi giúp analyst chuyển nhận định thành hành động có người chịu trách nhiệm — và kiểm chứng hệ thống bằng chính các kịch bản mô phỏng.
