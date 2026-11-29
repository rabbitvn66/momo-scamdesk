# 04. Features

Ưu tiên: **P0** = bắt buộc chạy thật trong bản dự thi · **P1** = làm nếu P0 ổn định (chọn theo thứ tự ghi trong `10_mvp_scope.md`) · **P2** = ngoài MVP, chỉ nằm trong slide/hướng phát triển.

`W#` = mã công việc trong `10_mvp_scope.md`.

## 1. Danh sách chức năng

Các chức năng được nhóm theo bốn năng lực sản phẩm và một lớp dashboard hỗ trợ quản trị. **Detection đa tín hiệu từ tài khoản/giao dịch là định hướng phát triển, chưa phải tính năng MVP** vì nhóm không có dữ liệu hoặc tích hợp hệ thống thật.

### A. Threat Intelligence

| ID | Chức năng | Mô tả | Ưu tiên | Việc |
|---|---|---|---|---|
| F1 | Intake báo cáo | Form `/report` nhận văn bản và/hoặc ảnh (nén phía client, giới hạn kích thước/loại tệp). Không cần đăng nhập. Có lưu ý chỉ dùng dữ liệu synthetic | P0 | W9, W3 |
| F2 | Trích xuất có bằng chứng | AI đọc văn bản/ảnh → JSON theo schema: định danh, số tiền, thời gian, mô tả, kèm `evidence_refs` và `provenance` | P0 | W5, W6 |
| F3 | Xác nhận/sửa của reporter | Người báo cáo thấy các trường quan trọng (tài khoản, số tiền) và xác nhận/sửa trước khi lưu | P0 | W9 |
| F4 | Tactic Profile | Hồ sơ chiến thuật có cấu trúc (xem `06_ai_design.md`), kèm lý do và đoạn trích dẫn chứng | P0 | W5 |
| F5 | Kiểm tra xác định | Đoạn trích phải có nguyên văn trong input; chữ số tài khoản/số tiền từ ảnh qua hai lần đọc, lệch thì `needs_confirmation` | P0 | W6 |
| F6 | Case matching | Tìm ứng viên, so từng trường, trọng số theo độ hiếm, giải thích + `counter_evidence`; trùng định danh hiển thị riêng | P0 | W7 |
| F7 | Quản lý liên kết | Analyst xác nhận/từ chối/gỡ liên kết, ghi lý do; trạng thái `suspected_link` / `confirmed_link` / `rejected_link` / `removed_link` | P0 | W10 |
| F8 | Analyst workspace | Hàng đợi ca, chi tiết ca, bằng chứng, ca liên kết, trạng thái, owner, hạn | P0 | W10 |
| F9 | Owner Action Package | AI soạn bản nháp theo người nhận từ 2 mẫu minh họa; liệt kê thông tin còn thiếu và phần cần che; analyst duyệt, xuất bản nháp; **không tự gửi** | P0 | W8, W11 |
| F10 | Audit log | Ghi hành động quan trọng của AI và người (tạo ca, sửa trường, xác nhận liên kết, sinh/duyệt gói) | P0 | W2, W11 |
| F11 | Auth tối giản + giới hạn | Tài khoản analyst demo (cookie phiên), reporter ẩn danh; giới hạn tốc độ theo IP lưu trong DB; giới hạn tệp | P0 | W3 |
| F12 | LLM adapter | Một điểm gọi LLM: timeout, retry, cache, chặn vượt hạn mức, chế độ `degraded` + nhập tay | P0 | W4 |

### B. Detection & Incident Management

| ID | Chức năng | Mô tả | Ưu tiên | Việc |
|---|---|---|---|---|
| F13 | Multi-signal account / transaction detection | Kết hợp threat indicators với tín hiệu đăng nhập, tài khoản và chuỗi giao dịch để đánh giá bất thường; chỉ triển khai khi có dữ liệu và tích hợp được cấp quyền | P2 | — |
| F14 | Incident response orchestration | Quản lý incident, đề xuất hành động, phân công và theo dõi trạng thái; tích hợp can thiệp hệ thống thật cần quyền và đối tác phù hợp | P2 | — |

### C. Response & Prevention

| ID | Chức năng | Mô tả | Ưu tiên | Việc |
|---|---|---|---|---|
| F15 | Lookup-lite | Endpoint + panel tra cứu chính xác chỉ báo đã xác nhận (không LLM) | P1 | W15 |
| F16 | User warning / response guidance | Cung cấp cảnh báo và hướng dẫn đã được tổ chức duyệt; không tự ý thực hiện giao dịch hoặc khóa tài khoản. Ý tưởng: trang hướng dẫn để nạn nhân tự xử lý, thư viện kịch bản công khai (xem D13, D14) | P2 | — |

### D. Security Training & Simulation

| ID | Chức năng | Mô tả | Ưu tiên | Việc |
|---|---|---|---|---|
| F17 | Simulator: thư viện kịch bản + trình sinh biến thể | 3 họ kịch bản; sinh hard positive/negative synthetic có nhãn để kiểm tra matching | P0 | W12 |
| F18 | Bộ đánh giá + gap report | ~20 cặp có nhãn (viết mù), chạy đánh giá, xuất ma trận nhầm lẫn và gap report | P0 | W13 |
| F19 | Staff Security Training (practice-lite) | Nhân viên luyện nhận diện, điều tra và chọn bước phản ứng trong tình huống mô phỏng; chấm/giải thích cuối buổi | P1 | W14 |
| F20 | User Awareness Training | Chiến dịch mô phỏng nhận thức cho người dùng cuối do tổ chức triển khai | P2 | — |

### E. Organization Dashboard

| ID | Chức năng | Mô tả | Ưu tiên | Việc |
|---|---|---|---|---|
| F21 | Organization risk dashboard | Tổng hợp threat trends, alert/incident status và kết quả đào tạo cho quản lý | P2 | — |
| F22 | Radar dán nguồn | Dán URL/văn bản cảnh báo công khai → Threat Pattern (cùng schema Tactic Profile) | P2 | — |
| F23 | Precheck / merchant workflow / chia sẻ liên tổ chức | Các luồng tích hợp và mở rộng theo tổ chức | P2 | — |

## 2. Chi tiết các chức năng cốt lõi

### F2/F4 Trích xuất và Tactic Profile
- Đầu vào: văn bản, ảnh (PNG/JPG, đã nén), lời kể.
- Đầu ra: `ExtractionResult` + `TacticProfile` (schema Zod trong `src/lib/ai/schemas`). Trường không có bằng chứng là `null`/`unknown`.
- Mỗi trường quan trọng có `evidence_refs[]` (file hoặc văn bản + đoạn trích) và `provenance` ∈ `in_material | reporter_statement | inferred`.
- Trạng thái xác nhận: `ai_extracted` → `reporter_confirmed` → `analyst_confirmed`.

### F6 Case matching
- Candidate retrieval: (1) ca có định danh trùng chính xác; (2) ca có cùng họ kịch bản hoặc trùng ≥ 1 trường phân biệt; giới hạn tối đa K=5 để tiết kiệm hạn mức LLM.
- So khớp từng trường → `match | partial_match | different | unknown`.
- Điểm chiến thuật do code tính, có trọng số theo độ hiếm. Định danh trùng hiển thị riêng, không âm thầm cộng điểm.
- Hiển thị: điểm, trường khớp/lệch/không rõ, lý do, `counter_evidence`, `requires_review`.

### F9 Owner Action Package
- Chọn recipient từ danh bạ gồm: Risk lead (nội bộ), Pháp chế (nội bộ). Mẫu gắn nhãn **`illustrative`**.
- Nội dung nháp: tóm tắt sự việc, dữ kiện kèm bằng chứng, ca liên quan đã xác nhận, thông tin còn thiếu, phần cần che, hành động đề nghị.
- Trạng thái: `draft` → `reviewed` → `exported`. Không có chức năng gửi.

### F17/F18 Simulator và đánh giá
- Xem chi tiết ở `06_ai_design.md` (mục 6–8).

### F19 Staff Security Training
- Đối tượng: analyst/CSKH/nhân viên vận hành mới hoặc cần cập nhật kiến thức.
- Dùng tình huống synthetic được xây dựng từ threat intelligence; nhân viên nhận diện dấu hiệu, đặt câu hỏi và chọn bước xử lý.
- Cuối buổi hiển thị giải thích dựa trên rubric/kết quả mong đợi đã định nghĩa; AI không tự đánh giá tùy ý nếu thiếu tiêu chí.
- Không tạo hoặc thực thi hướng dẫn tấn công vào hệ thống thật.

## 3. Không làm trong MVP (ngoài phạm vi)

- Tích hợp hệ thống thật của MoMo/ngân hàng; dữ liệu giao dịch thật; khóa/chặn tài khoản tự động.
- Phát hiện mule bằng hành vi giao dịch.
- Ứng dụng di động gốc; chặn cuộc gọi/SMS.
- Phát hiện bất thường tài khoản/giao dịch thật; tích hợp dữ liệu real-time; tự động can thiệp giao dịch/tài khoản.
- User Awareness Training, dashboard quản trị đầy đủ, Radar crawler, backtest quy tắc, merchant workflow, cảnh báo người thân và chia sẻ tín hiệu liên tổ chức.
- Thử nghiệm người dùng quy mô (thay bằng mô tả trung thực trong slide).
