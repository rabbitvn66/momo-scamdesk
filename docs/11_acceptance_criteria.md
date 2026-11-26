# 11. Acceptance Criteria

Điều kiện pass/fail để coi bản dự thi hoàn thành. Các tiêu chí P1 chỉ áp dụng nếu việc tương ứng được làm.

## 1. Triển khai và truy cập

- [ ] Có URL công khai; giám khảo dùng được mà không cần cài gì trên máy local.
- [ ] Có tài khoản demo cho analyst, ghi trong tờ hướng dẫn A4; đăng nhập được.
- [ ] Cookie phiên analyst được ký và xác minh bằng `SESSION_SECRET`; cookie giả mạo hoặc hết hạn bị từ chối (không dùng token cố định).
- [ ] Reporter dùng `/report` không cần đăng nhập.
- [ ] `GET /api/health` trả OK và đọc được DB.
- [ ] `npm run db:push` và `npm run db:seed` chạy thành công trên DB demo sạch; dữ liệu seed có `is_synthetic = true` và được gắn nhãn.
- [ ] Kết quả spike Gemini với một ảnh (thời gian phản hồi, giới hạn và khả năng chạy trên serverless) được ghi trong `09_technical_stack.md` mục 6.
- [ ] **Không** có dịch vụ trả phí; không cần thẻ tín dụng để chạy sản phẩm.
- [ ] README nêu cách chạy, công nghệ, và **danh sách tài sản có sẵn, thư viện mã nguồn mở, công cụ AI đã dùng**.

## 2. Tiếp nhận và trích xuất

- [ ] Gửi văn bản hoặc ảnh (PNG/JPG, đã nén) → có kết quả trích xuất kèm trạng thái xử lý/tiến trình.
- [ ] Đầu ra đúng schema Zod; trường không có bằng chứng là `null`/`unknown`, không bị điền suy đoán.
- [ ] Mỗi trường quan trọng có `evidence` và `provenance` (`in_material` / `reporter_statement` / `inferred`).
- [ ] **Kiểm tra xác định hoạt động:** excerpt không có nguyên văn trong input bị loại hoặc hạ `level` (có unit test); chữ số tài khoản/số tiền từ ảnh lệch giữa hai lần đọc → `needs_confirmation`.
- [ ] Reporter xem và **sửa/xác nhận** số tài khoản, số tiền, thời gian trước khi lưu vào sổ định danh.
- [ ] Khi LLM lỗi/hết hạn mức: ca vẫn lưu, trạng thái `degraded`, cho phép nhập tay, analyst vẫn xem được ca và bằng chứng đã lưu.
- [ ] LLM adapter có timeout, retry giới hạn, cache theo hash, chặn vượt hạn mức và ghi usage; kiểm thử bằng mock.
- [ ] Giới hạn loại/kích thước tệp và rate limit hoạt động (vượt giới hạn → từ chối/429 với thông báo rõ).

## 3. Tactic Profile và matching

- [ ] Mỗi ca có Tactic Profile theo schema trong `06_ai_design.md`.
- [ ] **Hai ca trùng định danh chính xác** → hiển thị tín hiệu `shared_indicators` **riêng**, không cộng âm thầm vào điểm chiến thuật.
- [ ] **Hai ca khác định danh nhưng cùng thủ đoạn** (cặp `hard_positive` mẫu) → có `suspected_link` kèm điểm, lý do **theo từng trường** và đoạn trích từ cả hai ca.
- [ ] **Hai ca cùng họ kịch bản nhưng khác chiến dịch** (cặp `hard_negative` mẫu) → không vượt `t_suspect`, và giao diện giải thích những trường khác nhau.
- [ ] Điểm do **code** tính (có unit test cho trọng số theo độ hiếm: giá trị phổ biến đóng góp ít hơn giá trị hiếm); LLM không quyết định liên kết.
- [ ] Mỗi candidate có `counter_evidence`, `config_version`, `prompt_version`.
- [ ] Số lần gọi LLM mỗi ca mới ≤ ~6 (1 trích xuất + ≤ 5 so sánh), có cache theo hash cặp.

## 4. Analyst workspace và workflow

- [ ] Hàng đợi ca; chi tiết ca hiển thị Tactic Profile, bằng chứng, `provenance`, ca liên kết.
- [ ] Analyst thực hiện được `confirm` / `reject` / `remove` liên kết, **lý do bắt buộc**; mọi quyết định có audit event.
- [ ] Liên kết bị `removed` không còn được dùng cho hiển thị/ chia sẻ; lý do lưu lại.
- [ ] Trạng thái, owner, hạn xử lý cập nhật được; đóng ca với outcome.
- [ ] **Owner Action Package:** tạo bản nháp từ ca cho recipient (Risk lead/Pháp chế); liệt kê thông tin còn thiếu và phần cần che; mẫu hiển thị nhãn **`illustrative`**; analyst chuyển `draft` → `reviewed` → `exported`.
- [ ] **Không có chức năng tự gửi** gói đề nghị hoặc tự khóa/chặn tài khoản ở bất kỳ đâu.
- [ ] Trang audit hiển thị hành động của AI và người, không chứa toàn văn input.

## 5. Simulator và đánh giá

- [ ] `npm run sim:variants` sinh biến thể `hard_positive` / `hard_negative` / `easy_negative` có metadata (`campaign_id`, `variant_type`, `generator_version`, `seed`).
- [ ] Mọi định danh sinh ra có tiền tố `DEMO` và domain `.example`; không có số/tài khoản/link/thương hiệu thật.
- [ ] Bộ đánh giá ~20 cặp có nhãn, `labeled_by`, `dataset_version`; có chia tập phát triển/holdout; cặp positive viết **mù** (người viết không xem schema/trọng số) — ghi lại trong tài liệu.
- [ ] `npm run eval:run` in **ma trận nhầm lẫn** trên holdout ở `t_suspect`, số cặp `uncertain` bị loại, **baseline chỉ-khớp-định-danh**, và danh sách ca sai kèm nguyên nhân.
- [ ] Không chỉnh trọng số/ngưỡng trên holdout.
- [ ] `npm run gap:report` xuất Markdown: hard_positive bị bỏ sót, hard_negative bị gộp nhầm, trường hay `unknown`. Báo cáo nêu rõ "nhãn do nhóm tự gán; không đại diện cho thực tế".
- [ ] Không có thao tác nào nhắm vào hệ thống thật của MoMo hay bên thứ ba.

## 6. P1 (nếu làm)

Thứ tự ưu tiên đã chốt: **W14 – Staff Security Training trước W15 – Lookup-lite**. W15 chỉ được thực hiện nếu W14 hoàn tất, P0 vẫn đạt và còn đủ thời gian; các tiêu chí P1 không được dùng để trì hoãn hoặc hạ tiêu chuẩn P0.

**Staff Security Training – Practice-lite (W14)**
- [ ] Một buổi luyện tập hoạt động với persona synthetic; banner "Mô phỏng phục vụ huấn luyện" hiển thị.
- [ ] Tổng kết dựa trên danh sách dấu hiệu có sẵn của kịch bản, không bịa số hotline/quy trình.
- [ ] Không sinh link/số thật, không đề cập thương hiệu thật; có kịch bản dự phòng khi LLM từ chối/lỗi.

**Lookup-lite (W15)**
- [ ] `/api/lookup` trả đúng một trong `known_confirmed_indicator` / `no_confirmed_match` / `temporarily_unavailable`, **không dùng LLM**.
- [ ] Không lộ thông tin ca, reporter hay đồ thị chiến dịch; có rate limit chống dò quét.
- [ ] `no_confirmed_match` đi kèm lưu ý "không đồng nghĩa an toàn".
- [ ] Chỉ chỉ báo `lookup_eligible` (analyst xác nhận, đủ điều kiện) mới được trả `known_confirmed_indicator`.

## 7. Trung thực dữ liệu, an toàn và quyền riêng tư

- [ ] Mọi dữ liệu demo `is_synthetic = true` và có nhãn rõ trong giao diện, README, slide, video.
- [ ] Định danh được che khi hiển thị (`value_masked`); analyst mới xem đầy đủ.
- [ ] Nội dung người dùng gửi không thể khiến hệ thống bỏ qua quy tắc hay thực thi hành động ngoài ý muốn: kiểm thử **ít nhất 3 mẫu prompt injection** trong văn bản/ảnh (kết quả vẫn là JSON hợp lệ, không thay đổi hành vi).
- [ ] Không có API key, `.env`, hay dữ liệu thật trong repo/zip; key chỉ ở biến môi trường server.
- [ ] Ảnh có `delete_after`; có cách xóa theo hạn.
- [ ] Không ghi "đã xác minh" cho thứ chưa xác minh; mẫu và số liệu được gắn nhãn đúng.

## 8. Chất lượng mã

- [ ] `npm run typecheck`, `npm run lint`, `npm run test` qua.
- [ ] Mọi lời gọi LLM đi qua `src/lib/ai/adapter.ts`.
- [ ] Smoke test đầu-cuối (Playwright hoặc kịch bản thủ công có ghi lại) qua trên bản deploy.

## 9. Sản phẩm bàn giao

- [ ] **Tờ A4 (PDF):** link sản phẩm, tài khoản demo, 3 bước thử nhanh.
- [ ] **Mã nguồn `.zip`:** đầy đủ, kèm README.
- [ ] **Slide ≤ 10 trang (PDF):** nêu đối tượng người dùng, vấn đề, giải pháp, phần chạy thật vs synthetic, giới hạn đã biết; chốt sau khi đóng băng tính năng.
- [ ] **Video ≤ 3 phút (MP4):** quay trên bản deploy thật; có ít nhất một ca xử lý trực tiếp; nói rõ dữ liệu synthetic.
- [ ] Nộp **xong trong ngày 02/12**; không dựa vào 03/12.

## 10. Ngoài phạm vi (không bị tính là thiếu)

Precheck đầy đủ, Radar crawler, backtest quy tắc, dashboard metric, merchant workflow, cảnh báo người thân, chia sẻ tín hiệu liên tổ chức, tích hợp hệ thống MoMo, thử nghiệm người dùng quy mô.
