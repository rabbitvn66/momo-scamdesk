# 14. Audit nghiệm thu theo bằng chứng

Ngày 01/12/2026. Phạm vi: commit của nhánh feat/027-demo-data-e2e từ origin/main 8f20d5a. Kết luận chỉ theo code và lệnh chạy trong worktree; chưa chứng nhận môi trường deploy. P1 chỉ tính nếu nhóm quyết định triển khai.

| Mã docs/11 | Tiêu chí | Kết luận | Bằng chứng / giới hạn |
|---|---|---|---|
| C7 | Có URL công khai; giám khảo dùng được mà không cần cài gì trên máy local. | Không kiểm chứng được | Không có URL deploy được cung cấp |
| C8 | Có tài khoản demo cho analyst, ghi trong tờ hướng dẫn A4; đăng nhập được. | Không kiểm chứng được | Không có tờ A4/tài khoản deploy được thử |
| C9 | Cookie phiên analyst được ký và xác minh bằng `SESSION_SECRET`; cookie giả mạo hoặc hết hạn bị từ chối (không dùng token cố định). | Đạt | src/lib/auth/session.ts:40-74; src/tests/auth.test.ts:10-63. |
| C10 | Reporter dùng `/report` không cần đăng nhập. | Đạt | e2e/smoke.spec.ts; trang report công khai |
| C11 | `GET /api/health` trả OK và đọc được DB. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:11 |
| C12 | `npm run db:push` và `npm run db:seed` chạy thành công trên DB demo sạch; dữ liệu seed có `is_synthetic = true` và được gắn nhãn. | Không kiểm chứng được | Không có DATABASE_URL local/dev; db:push và db:seed chưa chạy |
| C13 | Kết quả spike Gemini với một ảnh (thời gian phản hồi, giới hạn và khả năng chạy trên serverless) được ghi trong `09_technical_stack.md` mục 6. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:13 |
| C14 | **Không** có dịch vụ trả phí; không cần thẻ tín dụng để chạy sản phẩm. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:14 |
| C15 | README nêu cách chạy, công nghệ, và **danh sách tài sản có sẵn, thư viện mã nguồn mở, công cụ AI đã dùng**. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:15 |
| C19 | Gửi văn bản hoặc ảnh (PNG/JPG, đã nén) → có kết quả trích xuất kèm trạng thái xử lý/tiến trình. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:19 |
| C20 | Đầu ra đúng schema Zod; trường không có bằng chứng là `null`/`unknown`, không bị điền suy đoán. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:20 |
| C21 | Mỗi trường quan trọng có `evidence` và `provenance` (`in_material` / `reporter_statement` / `inferred`). | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:21 |
| C22 | **Kiểm tra xác định hoạt động:** excerpt không có nguyên văn trong input bị loại hoặc hạ `level` (có unit test); chữ số tài khoản/số tiền từ ảnh lệch giữa hai lần đọc → `needs_confirmation`. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:22 |
| C23 | Reporter xem và **sửa/xác nhận** số tài khoản, số tiền, thời gian trước khi lưu vào sổ định danh. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:23 |
| C24 | Khi LLM lỗi/hết hạn mức: ca vẫn lưu, trạng thái `degraded`, cho phép nhập tay, analyst vẫn xem được ca và bằng chứng đã lưu. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:24 |
| C25 | LLM adapter có timeout, retry giới hạn, cache theo hash, chặn vượt hạn mức và ghi usage; kiểm thử bằng mock. | Đạt | src/lib/ai/adapter.ts; src/tests/adapter.test.ts |
| C26 | Giới hạn loại/kích thước tệp và rate limit hoạt động (vượt giới hạn → từ chối/429 với thông báo rõ). | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:26 |
| C30 | Mỗi ca có Tactic Profile theo schema trong `06_ai_design.md`. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:30 |
| C31 | **Hai ca trùng định danh chính xác** → hiển thị tín hiệu `shared_indicators` **riêng**, không cộng âm thầm vào điểm chiến thuật. | Đạt | src/tests/matching.test.ts; src/lib/matching/score.ts |
| C32 | **Hai ca khác định danh nhưng cùng thủ đoạn** (cặp `hard_positive` mẫu) → có `suspected_link` kèm điểm, lý do **theo từng trường** và đoạn trích từ cả hai ca. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:32 |
| C33 | **Hai ca cùng họ kịch bản nhưng khác chiến dịch** (cặp `hard_negative` mẫu) → không vượt `t_suspect`, và giao diện giải thích những trường khác nhau. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:33 |
| C34 | Điểm do **code** tính (có unit test cho trọng số theo độ hiếm: giá trị phổ biến đóng góp ít hơn giá trị hiếm); LLM không quyết định liên kết. | Đạt | src/tests/matching.test.ts |
| C35 | Mỗi candidate có `counter_evidence`, `config_version`, `prompt_version`. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:35 |
| C36 | Số lần gọi LLM mỗi ca mới ≤ ~6 (1 trích xuất + ≤ 5 so sánh), có cache theo hash cặp. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:36 |
| C40 | Hàng đợi ca; chi tiết ca hiển thị Tactic Profile, bằng chứng, `provenance`, ca liên kết. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:40 |
| C41 | Analyst thực hiện được `confirm` / `reject` / `remove` liên kết, **lý do bắt buộc**; mọi quyết định có audit event. | Không kiểm chứng được | Chưa chạy luồng analyst trên DB; code chưa đủ chứng minh toàn bộ thao tác. |
| C42 | Liên kết bị `removed` không còn được dùng cho hiển thị/ chia sẻ; lý do lưu lại. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:42 |
| C43 | Trạng thái, owner, hạn xử lý cập nhật được; đóng ca với outcome. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:43 |
| C44 | **Owner Action Package:** tạo bản nháp từ ca cho recipient (Risk lead/Pháp chế); liệt kê thông tin còn thiếu và phần cần che; mẫu hiển thị nhãn **`illustrative`**; analyst chuyển `draft` → `reviewed` → `exported`. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:44 |
| C45 | **Không có chức năng tự gửi** gói đề nghị hoặc tự khóa/chặn tài khoản ở bất kỳ đâu. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:45 |
| C46 | Trang audit hiển thị hành động của AI và người, không chứa toàn văn input. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:46 |
| C50 | `npm run sim:variants` sinh biến thể `hard_positive` / `hard_negative` / `easy_negative` có metadata (`campaign_id`, `variant_type`, `generator_version`, `seed`). | Đạt | src/tests/sim-variants.test.ts |
| C51 | Mọi định danh sinh ra có tiền tố `DEMO` và domain `.example`; không có số/tài khoản/link/thương hiệu thật. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:51 |
| C52 | Bộ đánh giá ~20 cặp có nhãn, `labeled_by`, `dataset_version`; có chia tập phát triển/holdout; cặp positive viết **mù** (người viết không xem schema/trọng số) — ghi lại trong tài liệu. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:52 |
| C53 | `npm run eval:run` in **ma trận nhầm lẫn** trên holdout ở `t_suspect`, số cặp `uncertain` bị loại, **baseline chỉ-khớp-định-danh**, và danh sách ca sai kèm nguyên nhân. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:53 |
| C54 | Không chỉnh trọng số/ngưỡng trên holdout. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:54 |
| C55 | `npm run gap:report` xuất Markdown: hard_positive bị bỏ sót, hard_negative bị gộp nhầm, trường hay `unknown`. Báo cáo nêu rõ "nhãn do nhóm tự gán; không đại diện cho thực tế". | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:55 |
| C56 | Không có thao tác nào nhắm vào hệ thống thật của MoMo hay bên thứ ba. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:56 |
| C63 | Chỉ áp dụng cho Staff nội bộ; User Awareness cho khách hàng vẫn nằm ngoài MVP (P2). | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:63 |
| C64 | Có thông báo cấp tổ chức trước chương trình: mục đích đào tạo, phạm vi dữ liệu được ghi nhận, cách sử dụng kết quả và đầu mối liên hệ. Không tiết lộ trước thời điểm hoặc nội dung của từng tình huống. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:64 |
| C65 | Một buổi luyện tập hoạt động với persona/kịch bản synthetic trong ứng dụng; giới hạn số lượt. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:65 |
| C66 | Trước khi học viên hoàn tất lựa chọn hoặc chủ động kết thúc lượt, giao diện không hiển thị banner/nhãn tiết lộ đây là mô phỏng. Ngay sau đó phải reveal rõ đây là bài diễn tập và chuyển sang phần giải thích. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:66 |
| C67 | `Scenario Generator` chỉ chọn/tạo biến thể từ template và thư viện synthetic đã duyệt; `Behavior Evaluator` đối chiếu phản ứng với rubric phiên bản hóa. Hai vai trò có thể là hai bước logic trong cùng pipeline, không yêu cầu hai model độc lập. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:67 |
| C68 | Điểm cuối do code tính theo rubric đã chốt trước; LLM không tự đặt đáp án chuẩn hoặc tự quyết định kết quả. Feedback nêu dấu hiệu, bằng chứng và hành động an toàn. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:68 |
| C69 | Ghi phiên bản kịch bản/rubric, phản ứng, kết quả từng tiêu chí và phiên bản model/prompt; chỉ lưu dữ liệu tối thiểu cần thiết cho mục tiêu đào tạo. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:69 |
| C70 | Không gửi email/SMS giả ra bên ngoài; không dùng thương hiệu/tổ chức/người thật, số điện thoại/tài khoản/link thật; không yêu cầu hoặc thu thập mật khẩu, OTP hay thông tin thanh toán. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:70 |
| C71 | Kết quả không được dùng để bêu tên, kỷ luật hoặc xếp hạng công khai cá nhân. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:71 |
| C72 | Có kịch bản mẫu dự phòng khi LLM từ chối/lỗi; tổng kết dựa trên dấu hiệu và rubric có sẵn, không bịa số hotline/quy trình. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:72 |
| C75 | `/api/lookup` trả đúng một trong `known_confirmed_indicator` / `no_confirmed_match` / `temporarily_unavailable`, **không dùng LLM**. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:75 |
| C76 | Không lộ thông tin ca, reporter hay đồ thị chiến dịch; có rate limit chống dò quét. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:76 |
| C77 | `no_confirmed_match` đi kèm lưu ý "không đồng nghĩa an toàn". | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:77 |
| C78 | Chỉ chỉ báo `lookup_eligible` (analyst xác nhận, đủ điều kiện) mới được trả `known_confirmed_indicator`. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:78 |
| C82 | Mọi dữ liệu demo `is_synthetic = true` và có nhãn rõ trong giao diện, README, slide, video. | Không kiểm chứng được | Seed/UI có test và nhãn; README, slide, video chưa kiểm tra đủ. |
| C83 | Định danh được che khi hiển thị (`value_masked`); analyst mới xem đầy đủ. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:83 |
| C84 | Nội dung người dùng gửi không thể khiến hệ thống bỏ qua quy tắc hay thực thi hành động ngoài ý muốn: kiểm thử **ít nhất 3 mẫu prompt injection** trong văn bản/ảnh (kết quả vẫn là JSON hợp lệ, không thay đổi hành vi). | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:84 |
| C85 | Không có API key, `.env`, hay dữ liệu thật trong repo/zip; key chỉ ở biến môi trường server. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:85 |
| C86 | Ảnh có `delete_after`; có cách xóa theo hạn. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:86 |
| C87 | Không ghi "đã xác minh" cho thứ chưa xác minh; mẫu và số liệu được gắn nhãn đúng. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:87 |
| C91 | `npm run typecheck`, `npm run lint`, `npm run test` qua. | Đạt | npm run typecheck, lint, test: xem đầu ra lệnh bên dưới |
| C92 | Mọi lời gọi LLM đi qua `src/lib/ai/adapter.ts`. | Đạt | src/lib/ai/adapter.ts; kiểm tra import ở mục D3 |
| C93 | Smoke test đầu-cuối (Playwright hoặc kịch bản thủ công có ghi lại) qua trên bản deploy. | Không kiểm chứng được | Chưa chạy smoke trên deploy |
| C97 | **Tờ A4 (PDF):** link sản phẩm, tài khoản demo, 3 bước thử nhanh. | Không kiểm chứng được | Không thấy tờ A4 trong repo |
| C98 | **Mã nguồn `.zip`:** đầy đủ, kèm README. | Không kiểm chứng được | Chưa tạo bản zip bàn giao |
| C99 | **Slide ≤ 10 trang (PDF):** nêu đối tượng người dùng, vấn đề, giải pháp, phần chạy thật vs synthetic, giới hạn đã biết; chốt sau khi đóng băng tính năng. | Không kiểm chứng được | Chưa thấy slide PDF bàn giao |
| C100 | **Video ≤ 3 phút (MP4):** quay trên bản deploy thật; có ít nhất một ca xử lý trực tiếp; nói rõ dữ liệu synthetic. | Không kiểm chứng được | Chưa thấy video MP4 bàn giao |
| C101 | Nộp **xong trong ngày 02/12**; không dựa vào 03/12. | Không kiểm chứng được | Chưa đến hạn, chưa có bằng chứng nộp |
| C109 | `/precheck` dùng được không cần đăng nhập, có banner mô phỏng và synthetic; không có màn hình "chuyển tiền thành công". | Đạt | src/components/precheck/PrecheckClient.tsx:213; e2e/precheck.spec.ts @mock |
| C110 | Điểm và mức do code tính, có unit test; người nhận khớp định danh đã xác nhận -> `high`; LLM không hạ được mức. | Đạt | src/lib/precheck/score.ts:93; src/tests/precheck-score.test.ts |
| C111 | LLM lỗi/hết quota -> vẫn trả kết quả (`degraded: true`) với lời giải thích mẫu. | Đạt | src/lib/precheck/explain.ts; src/tests/precheck-explain.test.ts |
| C112 | Mức cao/vừa có thể chuyển thành ca synthetic trong hàng đợi analyst, có audit; analyst quyết định bằng workflow sẵn có. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:112 |
| C113 | Không có chức năng chặn/khóa/giữ tiền/gửi ra ngoài; không tuyên bố kết nối MoMo; ngưỡng ghi nhãn `illustrative`. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:113 |
| C114 | `typecheck`, `lint`, `test`, `build` qua. | Không đạt | Build thất bại khi next/font tải Be Vietnam Pro: EACCES; xem log bên dưới |
| C118 | Analyst có thể đưa định danh vào danh sách tra cứu (`promote`) hoặc rút lại (`revoke`) kèm lý do bắt buộc (10–500 ký tự) và ghi audit (`indicators_promoted` / `indicators_revoked`, không lộ định danh thô). | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:118 |
| C119 | Chỉ định danh đủ điều kiện (`outcome = 'confirmed_scam'`, `confirmed_by IS NOT NULL`, `needs_confirmation = false`, >= 2 ca phân biệt loại `sim`) mới được đặt `lookup_eligible = true`; đổi `outcome` khỏi `confirmed_scam` tự động thu hồi (`indicators_revoked_auto`). | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:119 |
| C120 | Precheck dùng chung điều kiện `entities.lookup_eligible = true` (không phụ thuộc `cases.outcome`). | Đạt | src/lib/db/queries/precheck.ts; src/tests/precheck-api.test.ts |
| C121 | Ca seed synthetic giữ `lookup_eligible = true` sẵn với nhãn rõ phục vụ demo. | Đạt | data/seed/DEMO_MANIFEST.md; src/tests/seed-demo.test.ts |
| C123 | (S1) `POST /api/auth/login` giới hạn 8 lần thất bại/giờ/IP băm (`rate_limits`), fail-closed khi DB lỗi, không khóa tài khoản. | Đạt | src/app/api/auth/login/route.ts; src/tests/login-security.test.ts |
| C124 | (S2) `sanitizeRedirectPath` chặn open redirect sau đăng nhập analyst. | Đạt | src/lib/auth/redirect.ts; src/tests/redirect.test.ts; e2e/analyst-security.spec.ts @mock |
| C125 | (S3) `next.config.ts` tắt `X-Powered-By`, bật security headers (`nosniff`, `DENY`, `HSTS`, `COOP`, `CSP` an toàn) và `no-store` cho `/analyst/*`, `/api/auth/*`. | Đạt | next.config.ts; src/tests/security-headers.test.ts |
| C126 | (S4) `extractClientIp` ưu tiên `x-vercel-forwarded-for` -> `x-real-ip` -> `x-forwarded-for[0]` có kiểm tra IPv4/IPv6. | Đạt | src/lib/http/ip.ts:34; src/tests/ip.test.ts |
| C127 | (S5) Audit `sec_login_success` / `sec_login_failed` / `sec_login_throttled` (chỉ `ip_hash_prefix` và `reason_code`), chẩn đoán biến môi trường thiếu trong log server. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:127 |
| C131 | Thu sự kiện bảo mật (`sec_login_*`, `sec_rate_limited`, `sec_upload_rejected`, `sec_injection_suspected`, `sec_unauthorized_access`, `sec_indicator_probe`) không lưu dữ liệu thô, có trần 50 sự kiện/10 phút/IP+code. | Đạt | src/lib/security/events.ts; src/tests/security-events.test.ts |
| C132 | Luật phát hiện minh họa (`SECURITY_RULES_V1`) gom theo `dedupe_key`, leo thang mức, không tự mở lại ca `closed` trong cùng bucket. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:132 |
| C133 | Trang `/analyst/security` hiển thị danh sách, bộ lọc, playbook nội bộ, nút tạo ghi chú AI theo yêu cầu (không gọi LLM tự động), cập nhật trạng thái có audit. | Không kiểm chứng được | Chưa có kiểm chứng chạy thật đủ cho toàn bộ mệnh đề; xem docs/11_acceptance_criteria.md:133 |
| C134 | Không tự chặn IP, không khóa tài khoản, không gửi ra ngoài; `typecheck`, `lint`, `test`, `build` qua. | Không đạt | Build thất bại khi tải Google font; các điều kiện khác có code/test nhưng chưa chứng minh toàn bộ. |
| C136 | (W16-URL) `/precheck` hỗ trợ ô liên kết tùy chọn và tự trích xuất tối đa 3 URL trong lời nhắn; phân tích xác định không truy cập mạng; hiển thị host dạng defang; trần `+40` cho tín hiệu kỹ thuật URL; khớp domain đã xác nhận ép `high`; `precheck.v2` giải thích từ mã tín hiệu. | Đạt | src/lib/precheck/url-check.ts; src/tests/precheck-url.test.ts; e2e/precheck.spec.ts @mock |

## Kiểm tra riêng D3

1. **LLM qua adapter — Đạt ở phạm vi mã nguồn đã quét.** `rg '@google/genai|GoogleGenAI' src` chỉ thấy `src/lib/ai/llm-client.ts`, được adapter sử dụng; không thấy import SDK khác. `src/tests/adapter.test.ts` chạy.
2. **Không tự gửi/chặn/khóa — Đạt ở phạm vi route đã quét.** `rg 'fetch\(|axios|nodemailer|webhook|block|ban|lock' src/app/api` không thấy lệnh gửi ra ngoài hoặc khóa; hai kết quả `bank` chỉ là tên trường. Cần rà triển khai thực tế trước khi công bố.
3. **HTML/link từ input — Đạt ở phạm vi trang đã quét.** `rg 'dangerouslySetInnerHTML|<a[[:space:]]+href=' src/app src/components` không có kết quả. Precheck hiển thị `host_defanged` trong `<span>` tại `src/components/precheck/PrecheckClient.tsx:447`; E2E `@mock` kiểm tra không có `<a>`.
4. **Bí mật — Không kiểm chứng được toàn bộ.** `.gitignore` chặn `.env*`; quét mẫu khóa thấy chuỗi giả trong `src/tests/env.test.ts:6-7` (`TestApiKeyForTesting`, DB `postgres.demo:secret`) và không thấy khóa rõ là thật. Không thể chứng minh âm tính với mọi dạng bí mật; chưa kiểm tra zip bàn giao.
5. **Auth analyst/security — Đạt ở phạm vi code.** `src/middleware.ts:33` bảo vệ `/analyst/:path*`; các handler `src/app/api/security/alerts/**` gọi `requireAnalyst` trước đọc/ghi.
6. **Rate limit route công khai — Không kiểm chứng được toàn bộ.** `/api/alerts`, `/api/precheck`, `/api/precheck/refer`, `/api/cases`, `/api/auth/login` có rate limit trong code. `/api/health` không giới hạn; cần chốt liệu health có thuộc yêu cầu "mọi route công khai". `/api/security/reports` chưa tồn tại.
7. **Che định danh nơi công khai — Đạt ở phạm vi trang đã quét.** `/alerts` chỉ xuất tổng hợp tại `src/app/(public)/alerts/page.tsx`; `/precheck` chỉ hiển thị host defang và input người dùng vừa nhập. Chưa kiểm chứng bản deploy.
8. **Nhãn synthetic — Đạt ở phạm vi trang hiện có.** `/alerts`: `src/app/(public)/alerts/page.tsx:132`; `/precheck`: `src/components/precheck/PrecheckClient.tsx:213`; `/report`: `src/app/(public)/report/page.tsx:232`. `/security-report` chưa có.
9. **Illustrative — Không kiểm chứng được toàn bộ.** Precheck tại `PrecheckClient.tsx:394`, security tại `src/app/analyst/security/page.tsx:20` ghi rõ minh họa; chưa kiểm tra toàn bộ tài liệu và slide.
10. **Retrieval sim — Đạt theo code.** `src/lib/matching/retrieve.ts:81-82,149` loại `source=sim` khi target là reporter. `eval:run` so sánh cặp trực tiếp (`reports/eval-results.json:10`), vì vậy không đo retrieval K; không dùng số eval hiện có để kết luận độ phủ candidate ngoài thực tế.
11. **Nguồn hai báo cáo cũ — Không kiểm chứng được lần chạy gốc.** Commit `fbd7a22` đồng thời thêm `scripts/eval-run.ts`, `scripts/gap-report.ts` và hai file báo cáo, timestamp khớp trong nội dung. Script có `writeFileSync` cho cả hai. Không có log gốc chứng minh lệnh đã chạy, nhưng cũng không có bằng chứng số viết tay. Giữ file và gắn giới hạn nguồn gốc này.

## Hồi quy và E2E

`npm run regression:rules` kiểm tra nhãn synthetic đã commit ở `3475c5e` trước lần chạy đầu. Kết quả 60/60 Precheck, 45/46 URL, 29/29 luật bảo mật. U30 là câu hỏi đặc tả/nhãn URL dấu `\\`: parser trả `safe.example` và không có `url_userinfo`; không sửa nhãn v1. Đây là hồi quy so với đặc tả, không phải độ chính xác thực tế. `reports/rules-regression.md` và `.json` do script xuất.

Playwright Chromium local: 6 `@mock` pass, 1 skip vì `/security-report` chưa có. `@db` chưa chạy vì không có `DATABASE_URL`/môi trường seed. `/alerts` là Server Component truy vấn DB trực tiếp, nên không thể mock nó qua `/api/alerts` mà vẫn kiểm tra đúng trang; test hiện kiểm banner, chưa kiểm lỗi/429 của API. Login redirect mock chỉ kiểm browser ở cùng origin; unit test `redirect.test.ts` kiểm hàm sanitize. Chưa có E2E cho luồng promote D21 hoặc login brute force trên DB; phải cô lập và dọn counter trước khi chạy trên môi trường dev. Cách chạy: khởi động `npm run dev` với `.env.local` dev, sau đó `npm run e2e:new -- --grep '@mock'`; riêng DB dùng `E2E_WITH_DB=1`, `DATABASE_URL`, `SESSION_SECRET` và tài khoản analyst demo trên DB dev cô lập. Gemini không cần cho `@mock`; `@db` Precheck chấp nhận trạng thái dự phòng.

## Phát hiện cần quyết định

- **Cao:** `origin/main` thiếu `/security-report` và `/api/security/reports`; C của task không thể hoàn thành cho module này. Người giao task đã chọn hoàn tất phần còn lại và ghi thiếu module.
- **Trung bình:** Seed và matching chưa chạy trên DB local/dev, nên các cụm và luồng promote mới chỉ có test JSON/pure code. Không tuyên bố matching đúng ngoài dữ liệu seed.
- **Trung bình:** `src/components/precheck/PrecheckClient.tsx:61` có hàm `handleRefer` lồng sai trong `useEffect` không được dùng, cùng cảnh báo dependency; do thuộc logic UI lớn hơn sửa nhỏ D4 nên ghi nhận, chưa sửa.
- **Cao:** `npm ci` báo 12 lỗ hổng dependency (5 moderate, 3 high, 4 critical), riêng Next 15.5.7 có cảnh báo bảo mật. Task cấm đổi dependency; cần người sở hữu stack đánh giá và cập nhật trước khi deploy công khai.
- **Thấp:** URL U30 nhãn kỳ vọng không khớp parser; cần quyết định đặc tả trước khi bump dataset version.
- **Môi trường:** `npm ci` lần đầu bị Windows khóa thư mục `node_modules/.vite/vitest` (`EPERM`); sau khi dọn đúng `node_modules` của worktree, lần chạy lại exit 0. `npm run build` trong sandbox exit 1 do Google font bị chặn (`EACCES`); lần thử có quyền mạng treo và đã dừng, nên build vẫn chưa pass.

## Điều CHƯA kiểm chứng được

Hành vi deploy, quota Gemini, header trên Vercel, chi tiết `npm audit`, DB demo sạch, luồng analyst thực, provenance báo cáo eval cũ, và toàn bộ tài sản bàn giao. Lệnh build và log kiểm tra nằm ở mục dưới.

## Việc người thật cần làm

Chuẩn bị DB dev và biến môi trường, chạy `npm run db:push`, `npm run db:seed` hai lần rồi kiểm số ca; chạy matching và luồng promote; cung cấp nhánh có `/security-report`; quay smoke trên deploy; rà kết quả, A4, slide, video, zip và nộp trước hạn. Chỉ chạy `E2E_WITH_DB=1 npm run e2e:new` trên DB dev cô lập vì các test bảo mật có thể tạo counter/alert.

## Đầu ra lệnh

Đầu ra sau đây là log thực tế của worktree này; các lệnh không chạy được được ghi nguyên nhân, không suy diễn pass.


### npm ci (exit 0, lần chạy lại sau EPERM)

```text
npm warn deprecated node-domexception@1.0.0: Use your platform's native DOMException instead
npm warn deprecated @esbuild-kit/core-utils@3.3.2: Merged into tsx: https://tsx.hirok.io
npm warn deprecated @esbuild-kit/esm-loader@2.6.5: Merged into tsx: https://tsx.hirok.io
npm warn deprecated eslint@9.39.5: This version is no longer supported. Please see https://eslint.org/version-support for other options.
npm warn deprecated next@15.5.7: This version has a security vulnerability. Please upgrade to a patched version. See https://nextjs.org/blog/security-update-2025-12-11 for more details.

added 472 packages, and audited 473 packages in 50s

173 packages are looking for funding
  run `npm fund` for details

12 vulnerabilities (5 moderate, 3 high, 4 critical)

To address issues that do not require attention, run:
  npm audit fix

To address all issues (including breaking changes), run:
  npm audit fix --force

Run `npm audit` for details.
npm warn install-scripts 6 packages have install scripts not yet covered by allowScripts:
npm warn install-scripts   esbuild@0.18.20 (postinstall: node install.js)
npm warn install-scripts   esbuild@0.19.12 (postinstall: node install.js)
npm warn install-scripts   protobufjs@7.6.6 (postinstall: node scripts/postinstall)
npm warn install-scripts   sharp@0.34.5 (install: node install/check.js || npm run build)
npm warn install-scripts   esbuild@0.28.2 (postinstall: node install.js)
npm warn install-scripts   esbuild@0.28.2 (postinstall: node install.js)
npm warn install-scripts
npm warn install-scripts Run `npm install-scripts ls` to review, or `npm install-scripts approve <pkg>` to allow.
```

### npm run typecheck (exit 0)

```text

> scamdesk@0.1.0 typecheck
> tsc --noEmit

```

### npm run lint (exit 0)

```text

> scamdesk@0.1.0 lint
> eslint . --ignore-pattern next-env.d.ts


D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\scripts\crawl\check-cache-keys.ts
  3:10  warning  'EXTRACT_PROMPT_V2' is defined but never used  @typescript-eslint/no-unused-vars

D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\scripts\crawl\collect.ts
  26:10  warning  'decodeEntities' is defined but never used  @typescript-eslint/no-unused-vars

D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\components\precheck\PrecheckClient.tsx
   61:20  warning  'handleRefer' is defined but never used                                                                                                                                                                                  @typescript-eslint/no-unused-vars
  101:6   warning  React Hook useEffect has missing dependencies: 'amountStr', 'firstTime', 'guidedByThirdParty', 'link', 'memo', 'recipient', 'recipientBank', and 'typicalAmountStr'. Either include them or remove the dependency array  react-hooks/exhaustive-deps

D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\sim\persona.ts
  6:48  warning  'message' is defined but never used. Allowed unused args must match /^_/u  @typescript-eslint/no-unused-vars
  6:65  warning  'history' is defined but never used. Allowed unused args must match /^_/u  @typescript-eslint/no-unused-vars

D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\schemas.test.ts
  9:18  warning  'SLUG_REGEX' is defined but never used  @typescript-eslint/no-unused-vars

✖ 7 problems (0 errors, 7 warnings)

```

### npm run test (exit 0)

```text

> scamdesk@0.1.0 test
> vitest run


 RUN  v3.2.7 D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e

 ✓ src/tests/schemas.test.ts (13 tests) 23ms
 ✓ src/tests/seed.test.ts (11 tests) 82ms
 ✓ src/tests/packages.test.ts (11 tests) 85ms
 ✓ src/tests/matching.test.ts (20 tests) 75ms
 ✓ src/tests/adapter.test.ts (15 tests) 28ms
 ✓ src/tests/extract.test.ts (7 tests) 15ms
stderr | src/tests/cases.test.ts > T2: Case Ingestion & Lifecycle API > POST /api/cases > trả về 429 khi rate limit bị vượt quá
[SecurityEvent Record Error]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at recordSecurityEvent (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\events.ts:37:8)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\cases\route.ts:46:11)
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\cases.test.ts:87:19
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20
[SecurityRule Evaluate Error:rate_limit_abuse]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at evaluateSecurityRules (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\rules.ts:63:10)
    at recordSecurityEvent (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\events.ts:68:11)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\cases\route.ts:46:11)
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\cases.test.ts:87:19
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20

stderr | src/tests/cases.test.ts > T2: Case Ingestion & Lifecycle API > POST /api/cases > trả về 415 khi file ảnh có magic bytes không hợp lệ
[SecurityEvent Record Error]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at recordSecurityEvent (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\events.ts:37:8)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\cases\route.ts:93:13)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\cases.test.ts:130:19
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20
[SecurityRule Evaluate Error:upload_abuse]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at evaluateSecurityRules (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\rules.ts:63:10)
    at recordSecurityEvent (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\events.ts:68:11)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\cases\route.ts:93:13)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\cases.test.ts:130:19
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20

stderr | src/tests/cases.test.ts > T2: Case Ingestion & Lifecycle API > POST /api/cases > trả về 413 khi file ảnh vượt quá dung lượng cho phép
[SecurityEvent Record Error]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at recordSecurityEvent (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\events.ts:37:8)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\cases\route.ts:93:13)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\cases.test.ts:157:19
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20
[SecurityRule Evaluate Error:upload_abuse]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at evaluateSecurityRules (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\rules.ts:63:10)
    at recordSecurityEvent (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\events.ts:68:11)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\cases\route.ts:93:13)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\cases.test.ts:157:19
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20

 ✓ src/tests/cases.test.ts (19 tests) 103ms
 ✓ src/tests/verify.test.ts (6 tests) 7ms
 ✓ src/tests/indicators-api.test.ts (5 tests) 40ms
 ✓ src/tests/alerts.test.ts (5 tests) 31ms
 ✓ src/tests/normalize.test.ts (9 tests) 12ms
 ✓ src/tests/precheck-url.test.ts (11 tests) 30ms
 ✓ src/tests/precheck-score.test.ts (7 tests) 14ms
 ✓ src/tests/process.test.ts (2 tests) 15ms
 ✓ src/tests/compare.test.ts (6 tests) 32ms
 ✓ src/tests/seed-demo.test.ts (4 tests) 57ms
 ✓ src/tests/security-api.test.ts (5 tests) 32ms
stderr | src/tests/login-security.test.ts > POST /api/auth/login security (S1 & S5) > (1) vượt hạn mức thất bại -> 429 có Retry-After; đăng nhập đúng khi chưa vượt vẫn thành công
[SecurityRule Evaluate Error:login_brute_force]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at evaluateSecurityRules (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\rules.ts:63:10)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\auth\login\route.ts:97:11)
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\login-security.test.ts:68:26
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20

stderr | src/tests/login-security.test.ts > POST /api/auth/login security (S1 & S5) > (2) thông tin sai không tiết lộ trường nào sai
[SecurityRule Evaluate Error:login_brute_force]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at evaluateSecurityRules (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\rules.ts:63:10)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\auth\login\route.ts:111:11)
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\login-security.test.ts:76:17
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20

stderr | src/tests/login-security.test.ts > POST /api/auth/login security (S1 & S5) > (3) audit được ghi cho success/failed/throttled và detail không chứa email/mật khẩu
[SecurityRule Evaluate Error:login_brute_force]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at evaluateSecurityRules (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\rules.ts:63:10)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\auth\login\route.ts:111:11)
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\login-security.test.ts:86:5
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20

stderr | src/tests/login-security.test.ts > POST /api/auth/login security (S1 & S5) > (3) audit được ghi cho success/failed/throttled và detail không chứa email/mật khẩu
[SecurityRule Evaluate Error:login_brute_force]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at evaluateSecurityRules (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\rules.ts:63:10)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\auth\login\route.ts:97:11)
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\login-security.test.ts:108:5
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20

 ✓ src/tests/login-security.test.ts (6 tests) 51ms
 ✓ src/tests/uploads.test.ts (8 tests) 7ms
 ✓ src/tests/env.test.ts (7 tests) 20ms
 ✓ src/tests/analyst-panels.test.ts (14 tests) 58ms
 ✓ src/tests/reporter-client.test.ts (5 tests) 10ms
 ✓ src/tests/injection.test.ts (3 tests) 14ms
stderr | src/tests/precheck-api.test.ts > POST /api/precheck/refer (Stage 3) > trả về 429 khi vượt rate limit
[SecurityEvent Record Error]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at recordSecurityEvent (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\events.ts:37:8)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\precheck\refer\route.ts:42:11)
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\precheck-api.test.ts:62:17
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20
[SecurityRule Evaluate Error:rate_limit_abuse]: Error: Thiếu DATABASE_URL kết nối Supabase Postgres
    at getDb (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:20:21)
    at Object.get (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\db\client.ts:32:22)
    at evaluateSecurityRules (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\rules.ts:63:10)
    at recordSecurityEvent (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\lib\security\events.ts:68:11)
    at Module.POST (D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\app\api\precheck\refer\route.ts:42:11)
    at processTicksAndRejections (node:internal/process/task_queues:104:5)
    at D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\src\tests\precheck-api.test.ts:62:17
    at file:///D:/Project/momo-scamdesk/.worktrees/027-demo-data-e2e/node_modules/@vitest/runner/dist/chunk-hooks.js:752:20

 ✓ src/tests/precheck-api.test.ts (3 tests) 80ms
 ✓ src/tests/indicators-eligibility.test.ts (4 tests) 7ms
 ✓ src/tests/auth.test.ts (6 tests) 30ms
 ✓ src/tests/analyst-audit-page.test.ts (3 tests) 84ms
 ✓ src/tests/precheck-explain.test.ts (6 tests) 11ms
 ✓ src/tests/analyst-packages-client.test.ts (7 tests) 30ms
 ✓ src/tests/security-headers.test.ts (1 test) 6ms
 ✓ src/tests/security-events.test.ts (4 tests) 27ms
 ✓ src/tests/sim-variants.test.ts (1 test) 50ms
 ✓ src/tests/score.test.ts (2 tests) 6ms
 ✓ src/tests/http-errors.test.ts (2 tests) 17ms
 ✓ src/tests/analyst-audit-query.test.ts (3 tests) 18ms
 ✓ src/tests/ip.test.ts (4 tests) 10ms
 ✓ src/tests/security-injection.test.ts (7 tests) 12ms
 ✓ src/tests/security-rules.test.ts (3 tests) 7ms
 ✓ src/tests/redirect.test.ts (13 tests) 11ms
 ✓ src/tests/eval-metrics.test.ts (2 tests) 6ms
 ✓ src/tests/normalize-synthetic.test.ts (3 tests) 8ms
 ✓ src/tests/ratelimit.test.ts (4 tests) 10ms
 ✓ src/tests/regression-rules.test.ts (1 test) 18ms
 ✓ src/tests/extract-v3.test.ts (2 tests) 2ms

 Test Files  44 passed (44)
      Tests  280 passed (280)
   Start at  17:13:25
   Duration  11.33s (transform 2.87s, setup 0ms, collect 38.82s, tests 1.29s, environment 13ms, prepare 13.59s)

```

### npm run build (exit 1)

```text

> scamdesk@0.1.0 build
> next build

 ⚠ Warning: Next.js inferred your workspace root, but it may not be correct.
 We detected multiple lockfiles and selected the directory of D:\Project\momo-scamdesk\package-lock.json as the root directory.
 To silence this warning, set `outputFileTracingRoot` in your Next.js config, or consider removing one of the lockfiles if it's not needed.
   See https://nextjs.org/docs/app/api-reference/config/next-config-js/output#caveats for more information.
 Detected additional lockfiles: 
   * D:\Project\momo-scamdesk\.worktrees\027-demo-data-e2e\package-lock.json

   ▲ Next.js 15.5.7

   Creating an optimized production build ...


Retrying 1/3...


Retrying 2/3...


Retrying 3/3...
[AggregateError: ] { code: 'EACCES' }
Failed to compile.

src\app\layout.tsx
`next/font` error:
Failed to fetch `Be Vietnam Pro` from Google Fonts.


> Build failed because of webpack errors
```

### npm run regression:rules (exit 0)

```text

> scamdesk@0.1.0 regression:rules
> tsx scripts/regression-rules.ts

HỒI QUY SO VỚI ĐẶC TẢ, KHÔNG PHẢI ĐỘ CHÍNH XÁC THỰC TẾ
precheck: 60/60 khớp; 0 không khớp
url: 45/46 khớp; 1 không khớp
security: 29/29 khớp; 0 không khớp
Ma trận Precheck (kỳ vọng → thực tế):
{"low":{"low":27,"medium":0,"high":0},"medium":{"low":0,"medium":14,"high":0},"high":{"low":0,"medium":0,"high":19}}
url/U30: expected={"host":"demo-user.example","signals":["url_userinfo"]} actual={"host":"safe.example","signals":[]}
```



### Tóm tắt đầu ra npm run e2e:new -- --grep '@mock' --workers=1 --reporter=line (exit 0)

```text
> scamdesk@0.1.0 e2e:new
> playwright test e2e/alerts.spec.ts e2e/precheck.spec.ts e2e/security-report.spec.ts e2e/analyst-security.spec.ts --grep @mock --workers=1 --reporter=line

Running 7 tests using 1 worker
[1/7] [chromium] › e2e\alerts.spec.ts:3:1 › @mock alerts displays synthetic notice and no personal identifiers
[2/7] [chromium] › e2e\analyst-security.spec.ts:4:3 › @mock login rejects external redirect https://evil.example
[3/7] [chromium] › e2e\analyst-security.spec.ts:4:3 › @mock login rejects external redirect //evil.example
[4/7] [chromium] › e2e\precheck.spec.ts:4:1 › @mock precheck high requires second confirmation and defangs URL
[5/7] [chromium] › e2e\precheck.spec.ts:18:1 › @mock precheck medium has countdown
[6/7] [chromium] › e2e\precheck.spec.ts:25:1 › @mock precheck handles 429
[7/7] [chromium] › e2e\security-report.spec.ts:3:1 › @mock security report route pending upstream implementation
  1 skipped
  6 passed (5.8s)
```

### DB/matching demo

Không chạy được `npm run db:seed` và matching trên DB: worktree không có `.env.local` hoặc `DATABASE_URL`; không có khóa Gemini. Không suy diễn kết quả liên kết/hard negative từ seed JSON.

