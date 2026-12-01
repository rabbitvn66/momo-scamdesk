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

**Staff Security Training – Controlled Blind Simulation (W14)**
- [ ] Chỉ áp dụng cho Staff nội bộ; User Awareness cho khách hàng vẫn nằm ngoài MVP (P2).
- [ ] Có thông báo cấp tổ chức trước chương trình: mục đích đào tạo, phạm vi dữ liệu được ghi nhận, cách sử dụng kết quả và đầu mối liên hệ. Không tiết lộ trước thời điểm hoặc nội dung của từng tình huống.
- [ ] Một buổi luyện tập hoạt động với persona/kịch bản synthetic trong ứng dụng; giới hạn số lượt.
- [ ] Trước khi học viên hoàn tất lựa chọn hoặc chủ động kết thúc lượt, giao diện không hiển thị banner/nhãn tiết lộ đây là mô phỏng. Ngay sau đó phải reveal rõ đây là bài diễn tập và chuyển sang phần giải thích.
- [ ] `Scenario Generator` chỉ chọn/tạo biến thể từ template và thư viện synthetic đã duyệt; `Behavior Evaluator` đối chiếu phản ứng với rubric phiên bản hóa. Hai vai trò có thể là hai bước logic trong cùng pipeline, không yêu cầu hai model độc lập.
- [ ] Điểm cuối do code tính theo rubric đã chốt trước; LLM không tự đặt đáp án chuẩn hoặc tự quyết định kết quả. Feedback nêu dấu hiệu, bằng chứng và hành động an toàn.
- [ ] Ghi phiên bản kịch bản/rubric, phản ứng, kết quả từng tiêu chí và phiên bản model/prompt; chỉ lưu dữ liệu tối thiểu cần thiết cho mục tiêu đào tạo.
- [ ] Không gửi email/SMS giả ra bên ngoài; không dùng thương hiệu/tổ chức/người thật, số điện thoại/tài khoản/link thật; không yêu cầu hoặc thu thập mật khẩu, OTP hay thông tin thanh toán.
- [ ] Kết quả không được dùng để bêu tên, kỷ luật hoặc xếp hạng công khai cá nhân.
- [ ] Có kịch bản mẫu dự phòng khi LLM từ chối/lỗi; tổng kết dựa trên dấu hiệu và rubric có sẵn, không bịa số hotline/quy trình.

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

## 6bis. Transfer Precheck-lite (W16)

- `/precheck` dùng được không cần đăng nhập, có banner mô phỏng và synthetic; không có màn hình "chuyển tiền thành công".
- Điểm và mức do code tính, có unit test; người nhận khớp định danh đã xác nhận -> `high`; LLM không hạ được mức.
- LLM lỗi/hết quota -> vẫn trả kết quả (`degraded: true`) với lời giải thích mẫu.
- Mức cao/vừa có thể chuyển thành ca synthetic trong hàng đợi analyst, có audit; analyst quyết định bằng workflow sẵn có.
- Không có chức năng chặn/khóa/giữ tiền/gửi ra ngoài; không tuyên bố kết nối MoMo; ngưỡng ghi nhãn `illustrative`.
- `typecheck`, `lint`, `test`, `build` qua.

## 6ter. Vòng lặp xác nhận chỉ báo (D21)

- Analyst có thể đưa định danh vào danh sách tra cứu (`promote`) hoặc rút lại (`revoke`) kèm lý do bắt buộc (10–500 ký tự) và ghi audit (`indicators_promoted` / `indicators_revoked`, không lộ định danh thô).
- Chỉ định danh đủ điều kiện (`outcome = 'confirmed_scam'`, `confirmed_by IS NOT NULL`, `needs_confirmation = false`, >= 2 ca phân biệt loại `sim`) mới được đặt `lookup_eligible = true`; đổi `outcome` khỏi `confirmed_scam` tự động thu hồi (`indicators_revoked_auto`).
- Precheck dùng chung điều kiện `entities.lookup_eligible = true` (không phụ thuộc `cases.outcome`).
- Ca seed synthetic giữ `lookup_eligible = true` sẵn với nhãn rõ phục vụ demo.

- [ ] (S1) `POST /api/auth/login` giới hạn 8 lần thất bại/giờ/IP băm (`rate_limits`), fail-closed khi DB lỗi, không khóa tài khoản.
- [ ] (S2) `sanitizeRedirectPath` chặn open redirect sau đăng nhập analyst.
- [ ] (S3) `next.config.ts` tắt `X-Powered-By`, bật security headers (`nosniff`, `DENY`, `HSTS`, `COOP`, `CSP` an toàn) và `no-store` cho `/analyst/*`, `/api/auth/*`.
- [ ] (S4) `extractClientIp` ưu tiên `x-vercel-forwarded-for` -> `x-real-ip` -> `x-forwarded-for[0]` có kiểm tra IPv4/IPv6.
- [ ] (S5) Audit `sec_login_success` / `sec_login_failed` / `sec_login_throttled` (chỉ `ip_hash_prefix` và `reason_code`), chẩn đoán biến môi trường thiếu trong log server.

## 8. Hàng đợi bảo mật hệ thống (W17 / D23)

- [ ] Thu sự kiện bảo mật (`sec_login_*`, `sec_rate_limited`, `sec_upload_rejected`, `sec_injection_suspected`, `sec_unauthorized_access`, `sec_indicator_probe`) không lưu dữ liệu thô, có trần 50 sự kiện/10 phút/IP+code.
- [ ] Luật phát hiện minh họa (`SECURITY_RULES_V1`) gom theo `dedupe_key`, leo thang mức, không tự mở lại ca `closed` trong cùng bucket.
- [ ] Trang `/analyst/security` hiển thị danh sách, bộ lọc, playbook nội bộ, nút tạo ghi chú AI theo yêu cầu (không gọi LLM tự động), cập nhật trạng thái có audit.
- [ ] Không tự chặn IP, không khóa tài khoản, không gửi ra ngoài; `typecheck`, `lint`, `test`, `build` qua.

- [ ] (W16-URL) `/precheck` hỗ trợ ô liên kết tùy chọn và tự trích xuất tối đa 3 URL trong lời nhắn; phân tích xác định không truy cập mạng; hiển thị host dạng defang; trần `+40` cho tín hiệu kỹ thuật URL; khớp domain đã xác nhận ép `high`; `precheck.v2` giải thích từ mã tín hiệu.

## 9. Cổng báo cáo sự cố bảo mật & Threat Model (W18 / D26)

- [ ] `/security-report` công khai, không gọi LLM, có honeypot, chặn nội dung giống bí mật (422), rate limit 3/giờ/IP băm, trần backlog.
- [ ] `/analyst/security/reports` hiển thị mô tả dạng văn bản thuần (không `dangerouslySetInnerHTML`, không link bấm được), cập nhật trạng thái có audit.
- [ ] `docs/14_threat_model.md` hoàn chỉnh theo code thật.

## 10. Củng cố vận hành, khả năng truy cập và di động (046-B / D27)

- [ ] Lookup dùng chung `lookup_eligible = true`, không lộ ca; domain/URL dùng hàm dùng chung, không fetch/DNS; sự kiện chỉ có hash.
- [ ] Practice ghi injection/rate-limit, giữ giới hạn lượt, điểm code và fallback an toàn sau hậu kiểm AI.
- [ ] Health công khai không lộ biến/bảng; details yêu cầu analyst, kiểm tra cấu hình/bảng/số đếm không gọi AI; trang Hệ thống có hướng dẫn.
- [ ] Ma trận lỗi AI/DB/upload/cancel và nộp trùng có bằng chứng test; lỗi pipeline bắt được chuyển degraded; giới hạn serverless bị dừng cưỡng bức được báo rõ.
- [ ] Client xử lý mạng, JSON hỏng, 5xx, 429/Retry-After; không hiện thành công giả; khóa nút lúc gửi.
- [ ] Chín trang có kiểm tra nhãn, focus/live, tương phản và viewport 360/390; honeypot không vào thứ tự Tab; e2e mock riêng chạy được, test DB mặc định bỏ qua.

## 10. Tách không gian User / Staff & Trung tâm vận hành (D27)

- [ ] Trang chủ `/` nhấn mạnh định hướng staff, có hai lối vào (nhân viên nổi bật hơn, người dùng + khách).
- [ ] Hai layout tách biệt (`(public)/layout.tsx` và `analyst/layout.tsx` có sidebar), hai trang đăng nhập riêng (`/login`, `/analyst/login`), middleware `decideAccess` bảo vệ `/analyst/*` và `/me/*`.
- [ ] `/analyst` có dải KPI Trung tâm vận hành, biểu đồ 14 ngày, cụm chiến dịch; lỗi một chỉ số hiển thị "Không khả dụng" không sập trang.

## 11. Bảng tin cảnh báo sống & Advisory Studio (D28)

- [ ] `/analyst/intel` sinh gợi ý từ ca hệ thống (>= 3 ca hoặc >= 2 `confirmed_scam` trong 7 ngày) và bản tin an ninh nội bộ; AI soạn bản nháp qua adapter khi staff bấm.
- [ ] `lintAdvisoryContent` chặn URL, SĐT, mã `DEMO-*`, tên cơ quan, lời hứa hoàn tiền, từ xấu hổ, HTML/markdown.
- [ ] Xuất bản công khai nguồn `system_cases` đòi hỏi `confirmed_count >= 2 && total >= 3` (k-ẩn danh), `review_note >= 10` và `confirm_no_identifiers: true`.
- [ ] `/alerts` hiển thị bảng tin công khai, poll mỗi 60s khi tab hiển thị, hiện nút `"Có cập nhật mới"`.
