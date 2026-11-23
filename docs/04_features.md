# 04. Features

Ưu tiên: **P0** = bắt buộc chạy thật trong bản dự thi · **P1** = làm nếu P0 ổn định (chọn theo thứ tự ghi trong `10_mvp_scope.md`) · **P2** = ngoài MVP, chỉ nằm trong slide/hướng phát triển.

`W#` = mã công việc trong `10_mvp_scope.md`.

## 1. Danh sách chức năng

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
| F13 | Simulator: thư viện kịch bản + trình sinh biến thể | 3 họ kịch bản; sinh hard positive/negative synthetic có nhãn | P0 | W12 |
| F14 | Bộ đánh giá + gap report | ~20 cặp có nhãn (viết mù), chạy đánh giá, xuất ma trận nhầm lẫn và gap report | P0 | W13 |
| F15 | Chế độ luyện tập (practice-lite) | Hội thoại với persona kẻ lừa mô phỏng; chấm/giải thích cuối buổi | P1 | W14 |
| F16 | Lookup-lite | Endpoint + panel tra cứu chính xác chỉ báo đã xác nhận (không LLM) | P1 | W15 |
| F17 | Radar dán nguồn | Dán URL/văn bản cảnh báo công khai → Threat Pattern (cùng schema Tactic Profile) | P2 | — |
| F18 | Precheck đầy đủ | API chấm rủi ro trước chuyển tiền + màn chuyển tiền mô phỏng | P2 | — |
| F19 | Backtest quy tắc, dashboard metric | Chạy quy tắc trên dữ liệu có nhãn, thống kê | P2 | — |
| F20 | Merchant workflow, cảnh báo người thân, chia sẻ tín hiệu liên tổ chức | Mở rộng | P2 | — |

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

### F13/F14 Simulator và đánh giá
- Xem chi tiết ở `06_ai_design.md` (mục 6–8).

## 3. Không làm trong MVP (ngoài phạm vi)

- Tích hợp hệ thống thật của MoMo/ngân hàng; dữ liệu giao dịch thật; khóa/chặn tài khoản tự động.
- Phát hiện mule bằng hành vi giao dịch.
- Ứng dụng di động gốc; chặn cuộc gọi/SMS.
- Radar crawler, backtest quy tắc, dashboard, merchant workflow, cảnh báo người thân.
- Thử nghiệm người dùng quy mô (thay bằng mô tả trung thực trong slide).
