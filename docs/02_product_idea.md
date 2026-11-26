# 02. Product Idea

## 1. Một câu

**ScamDesk là nền tảng AI Threat Intelligence & Prevention lấy tổ chức làm trung tâm, hỗ trợ đội Risk/Security thu thập và phân tích thông tin đe dọa, liên kết các vụ việc theo thủ đoạn, điều phối xử lý và nâng cao năng lực phòng vệ.**

Định vị: **AI Threat Intelligence & Prevention Platform.** Người dùng vận hành chính là đội Risk/Security và các nhóm được phân quyền trong tổ chức; người dùng cuối là đối tượng được bảo vệ, không phải trung tâm vận hành sản phẩm.

ScamDesk **không** phải: chatbot kiểm tra link đơn thuần, công cụ tra cứu tài khoản đáng ngờ đơn thuần, ứng dụng cam kết thu hồi tiền, hệ thống tự động chặn tài khoản hoặc nền tảng giám sát giao dịch thời gian thực trong MVP.

## 2. Bốn năng lực sản phẩm

| Năng lực | Mục tiêu | Trạng thái trong dự án |
|---|---|---|
| **Threat Intelligence** | Thu thập, chuẩn hóa và liên kết thông tin về thủ đoạn/chiến dịch | Trọng tâm MVP |
| **Detection** | Kết hợp threat intelligence với tín hiệu rủi ro để nhận diện dấu hiệu đáng ngờ sớm | Định hướng sản phẩm; MVP hiện chỉ đánh giá liên kết giữa các báo cáo, chưa phân tích giao dịch thật |
| **Response & Prevention** | Hỗ trợ analyst ưu tiên, điều tra, đề xuất và theo dõi hành động | Workflow analyst là MVP; hành động can thiệp hệ thống thật ngoài phạm vi |
| **Security Training & Simulation** | Dùng kịch bản threat intelligence để đào tạo nhân viên và đánh giá năng lực phòng vệ | Sinh biến thể/đánh giá là P0; Staff Security Training là P1 |

## 3. Bốn câu hỏi analyst cần trả lời

| Câu hỏi | ScamDesk giúp bằng |
|---|---|
| Chuyện gì đã xảy ra, bằng chứng đâu? | Trích xuất + Tactic Profile kèm bằng chứng và nguồn gốc (`in_material` / `reporter_statement` / `inferred`) |
| Ca này liên quan đến ca nào? | Matching theo từng trường, có lý do và phản bằng chứng; trùng định danh là tín hiệu riêng |
| Việc tiếp theo là gì, ai làm? | Đề xuất ưu tiên, bước tiếp theo, Owner Action Package và workflow theo dõi |
| Ta học được gì? | Kết quả đóng ca có nhãn → bộ đánh giá, gap report và kịch bản đào tạo analyst/CSKH |

## 4. Tactic Intelligence cốt lõi

### A. Tactic Profile (lớp tri thức dùng chung)
Mỗi ca được biểu diễn bằng một hồ sơ chiến thuật có cấu trúc: vector tiếp cận, vai/tổ chức bị giả danh, hành động bị yêu cầu (và công cụ/app được yêu cầu cài), kênh thanh toán, các bước kịch bản, mẫu URL, dấu hiệu đặc trưng. Định danh cụ thể (số tài khoản, SĐT, domain) lưu riêng.

### B. Cross-case matching có thể giải thích và đánh giá
So khớp **từng trường**; trọng số **theo độ hiếm** (giá trị phổ biến như "giả công an" đóng góp ít, dấu hiệu hiếm đóng góp nhiều). Điểm do **code** tính; LLM chỉ đánh giá các trường văn bản tự do và viết giải thích. Analyst xác nhận/từ chối/gỡ.

### C. Issue-to-Resolution qua Owner Action Package
AI soạn **bản nháp** gói đề nghị theo từng người nhận (mặc định: nhóm nội bộ Risk lead/pháp chế), gồm dữ kiện, bằng chứng, thông tin còn thiếu, phần cần che. Analyst kiểm tra và tự gửi qua kênh chính thức. Workflow (owner, trạng thái, hạn) chỉ để theo dõi gói đó, không phải điểm khác biệt.

## 5. Simulator — AI đóng vai kẻ lừa đảo (synthetic)

Một thư viện kịch bản (persona) dùng chung cho hai mục đích, với nội dung mô phỏng an toàn và không sử dụng định danh/hạ tầng thật:

1. **Trình sinh biến thể (P0):** từ chiến dịch gốc, sinh ca *cùng chiến dịch nhưng khác định danh/câu chữ* (hard positive) và ca *cùng họ kịch bản nhưng khác chiến dịch* (hard negative). Dùng để tạo bộ đánh giá viết mù và dữ liệu nền. Kết quả chạy qua pipeline cho ra **gap report**: loại biến thể nào qua mặt được matching, loại nào bị gộp nhầm.
2. **Staff Security Training (P1):** nhân viên Risk/CSKH luyện nhận diện dấu hiệu, đặt câu hỏi điều tra và chọn bước xử lý trong tình huống mô phỏng; cuối buổi nhận giải thích và đánh giá. Đây là ưu tiên P1 được chọn vì tái sử dụng simulator hiện có.
3. **User Awareness Training (roadmap):** tổ chức có thể triển khai chiến dịch nhận thức cho người dùng cuối trong giai đoạn sau. Không nằm trong MVP hiện tại.

**"Test xem MoMo có lỗi gì" được hiểu và giới hạn như sau:** chạy biến thể synthetic qua **pipeline của ScamDesk** và xuất gap report. **Không** thử nghiệm bảo mật lên hệ thống hay ứng dụng thật của MoMo hoặc bên thứ ba.

## 6. Cầu nối bảo vệ người dùng (P1): Lookup-lite

Sau khi analyst xác nhận một định danh thuộc chiến dịch và bật chia sẻ, người dùng có thể tra cứu chính xác (không dùng LLM) và nhận cảnh báo đã duyệt. `no_confirmed_match` **không** có nghĩa là an toàn. Chỉ làm sau khi P0 ổn định.

## 7. Nguyên tắc sản phẩm

1. **Analyst-first.** Intake chỉ là điểm vào.
2. **AI đề xuất, con người quyết định.**
3. **Bằng chứng trước kết luận.** Mọi trường quan trọng truy ngược được về nguồn (file + đoạn trích).
4. **Không chắc chắn phải hiển thị.** "Có báo cáo" ≠ "đã xác nhận lừa đảo".
5. **Quyết định đảo ngược được.** Sửa, từ chối, gỡ liên kết; mọi thay đổi có audit.
6. **Riêng tư từ thiết kế.** Chỉ dữ liệu cần thiết, che thông tin nhạy cảm, giới hạn quyền xem và thời gian lưu.
7. **Không hứa suông.** Không thu hồi tiền, không thay thế ngân hàng/cơ quan chức năng, không tự khóa tài khoản.

## 8. Điều ScamDesk không tuyên bố

- Không xác định chắc chắn một cá nhân/tài khoản là tội phạm.
- Không chứng minh biên lai là giả chỉ bằng hình ảnh.
- Không cam kết ngăn chặn mọi vụ lừa đảo hoặc thu hồi tiền.
- Không thay thế quy trình xác minh của ngân hàng, ví điện tử hoặc cơ quan chức năng.
- Không dùng số lượng ca synthetic để tuyên bố hiệu quả ngoài thực tế.
- Không coi nội dung từ nguồn công khai là quy tắc đã xác thực.

## 9. Thông điệp demo

> ScamDesk giúp tổ chức biến báo cáo rời rạc thành threat intelligence có bằng chứng, liên kết các vụ việc theo thủ đoạn, hỗ trợ analyst điều phối xử lý và dùng kịch bản mô phỏng để đánh giá, nâng cao năng lực phòng vệ. MVP tập trung chứng minh workflow intelligence-to-response trên dữ liệu synthetic; phát hiện bất thường tài khoản/giao dịch và tích hợp phản ứng thời gian thực là hướng phát triển, không phải năng lực đã triển khai.
