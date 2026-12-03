# AGENTS.md — Hướng dẫn cho AI coding agent (Mori)

Tên hiển thị mới: Mori; tên repo/URL và định danh kỹ thuật hiện có được giữ nguyên.

Tài liệu này là **quy tắc làm việc bắt buộc** khi bạn (agent) viết code cho Mori. Đọc hết trước khi sửa bất kỳ file nào.

## 1. Bối cảnh ngắn

- Mori: không gian làm việc AI cho đội Risk/CSKH của fintech, biến báo cáo lừa đảo rời rạc thành hồ sơ có cấu trúc, liên kết các ca theo **Tactic Profile**, và điều phối xử lý có người duyệt. Có thêm **simulator** (AI đóng vai kẻ lừa, dữ liệu 100% synthetic) để sinh dữ liệu đánh giá và một chế độ luyện tập.
- Dự thi cuộc thi MoMo "Imagine the Future Workspace". **Hạn nộp 03/12/2026; mục tiêu nộp xong 02/12.** Đóng băng tính năng 01/12.
- Nhóm 3 người, mỗi người ~3 giờ/ngày. **Chi phí phải bằng 0.**
- Ngôn ngữ giao diện: tiếng Việt. Code, identifier, tên file, commit: tiếng Anh.

## 2. Thứ tự đọc

1. `docs/10_mvp_scope.md` — danh sách việc W1–W15, D1–D4 và tiêu chí "xong khi". **Đây là nguồn sự thật về phạm vi.**
2. `docs/06_ai_design.md` và `docs/08_data_design.md` — schema Tactic Profile, matching, schema DB.
3. `docs/07_system_architecture.md` và `docs/09_technical_stack.md`.
4. Các file còn lại khi cần ngữ cảnh.

Nếu hai tài liệu mâu thuẫn: `10_mvp_scope.md` thắng về phạm vi; `06`/`08` thắng về thiết kế kỹ thuật. Nêu mâu thuẫn cho người dùng thay vì tự chọn.

## 3. Quy tắc bất biến (không được vi phạm)

1. **Không mở rộng phạm vi.** Chỉ làm việc P0 trong `10_mvp_scope.md`. P1/P2 chỉ làm khi người dùng xác nhận rõ. Không thêm module, trang, bảng, dịch vụ ngoài danh sách.
2. **Chi phí = 0.** Không thêm dịch vụ trả phí, không yêu cầu thẻ tín dụng, không dùng gói dùng thử hết hạn. Mọi dependency phải miễn phí và dùng được cho dự án này. Nếu một dịch vụ có thể phát sinh phí, dừng lại và hỏi.
3. **Chỉ dữ liệu synthetic.** Không dùng dữ liệu cá nhân thật (số điện thoại, tài khoản, ảnh giấy tờ, lịch sử giao dịch). Định danh giả phải có tiền tố `DEMO` (ví dụ `DEMO-ACC-0012`, `DEMO-PHONE-0007`) và domain dùng đuôi `.example`. Mọi bản ghi demo có `is_synthetic = true` và hiển thị nhãn trong UI. **Ngoại lệ được owner duyệt ngày 02/12/2026, chỉ cho `staff_helpdesk.v1`:** tên người gửi và mã yêu cầu nội bộ trước reveal được dùng dạng tự nhiên (`Bộ phận Hỗ trợ CNTT`, `YC-20418`), không có `DEMO`; không giả mạo người/tổ chức/thương hiệu thật, không link, không yêu cầu mật khẩu/OTP/thanh toán. Bản ghi vẫn synthetic; nhãn và giải thích chỉ hiện sau hoàn tất hoặc chủ động kết thúc. Thông báo chương trình đặt ở README/docs, không có checkbox riêng cho từng lượt.
4. **AI đề xuất, người quyết định.** AI không tự xác nhận liên kết, không tự đóng ca, không tự gửi gì ra ngoài, không tự khóa/chặn gì. Mọi thay đổi quan trọng cần thao tác của analyst và có audit event.
5. **Không hardcode kết quả AI** để giả lập tính năng được tuyên bố là chạy thật. Dữ liệu seed được phép nhưng phải gắn nhãn synthetic.
6. **Không tạo integration giả với MoMo/ngân hàng** và không tuyên bố có kết nối thật. **Không thử nghiệm bảo mật lên hệ thống thật của MoMo hay bên thứ ba.** "Test MoMo" chỉ có nghĩa là chạy biến thể synthetic qua pipeline của Mori và xuất gap report.
7. **Không tuyên bố quá mức.** Không ghi "đã xác minh" cho thứ chưa xác minh (ví dụ mẫu đề nghị tự viết phải gắn nhãn `illustrative`). Không gọi số lượng match là độ chính xác. Không tuyên bố thu hồi tiền hay ngăn chặn lừa đảo.
8. **Bí mật.** API key chỉ nằm ở biến môi trường phía server. Không commit `.env*`. Không đưa key vào bundle frontend, log hay tài liệu.

## 4. Quy trình làm việc

1. Làm **từng việc một** theo ID (W1, W2, ...). Trước khi code, nhắc lại ngắn gọn việc đó, tiêu chí "xong khi" và giả định của bạn.
2. Nếu thiếu thông tin hoặc có trade-off thật sự, **hỏi người dùng tại điểm quyết định**. Đừng tự suy diễn.
3. Một việc = một nhánh nhỏ hoặc một nhóm commit gọn. Commit message: `W7: add field-level scoring with rarity weights`.
4. Sau mỗi việc, chạy `pnpm typecheck && pnpm lint && pnpm test` (hoặc tương đương) và báo kết quả. **Smoke test** cho luồng vừa đổi sau mỗi milestone; không chạy lặp lại toàn bộ regression sau mỗi thay đổi nhỏ. Chạy end-to-end tổng thể ở cuối phạm vi.
5. Trước khi bắt đầu một việc mới, kiểm tra trạng thái git và cấu trúc repo hiện có. Đừng ghi đè công việc của người khác.
6. Khi hoàn thành, nêu: đã làm gì, file nào đổi, cách kiểm tra, điều chưa làm hoặc còn rủi ro.

## 5. Quy ước code

- **TypeScript `strict: true`.** Không dùng `any` (dùng `unknown` rồi thu hẹp). Không dùng `@ts-ignore` nếu không có chú thích lý do.
- **Zod ở mọi ranh giới**: đầu vào API, đầu ra LLM, biến môi trường. Schema Zod là nguồn sự thật cho kiểu dữ liệu (`z.infer`).
- Cấu trúc thư mục (xem `docs/07_system_architecture.md`): logic nghiệp vụ trong `src/lib/*`, route/handler mỏng, UI không chứa logic matching.
- Hàm thuần cho chuẩn hóa, tính điểm, so khớp; có unit test (Vitest). Không để LLM làm việc mà code xác định làm được.
- Xử lý lỗi rõ ràng: lỗi LLM trả trạng thái `degraded` + cho phép nhập tay, không làm sập trang.
- Chuỗi giao diện bằng tiếng Việt, dễ hiểu, không thuật ngữ nội bộ khi không cần thiết.
- Truy cập dữ liệu qua `src/lib/db` (Drizzle). Không rải SQL thô khắp nơi.
- Giữ dependency tối thiểu. Mỗi dependency mới phải có lý do và được ghi vào `README.md` (mục khai báo thư viện).

## 6. Quy tắc riêng cho phần AI

- Mọi lời gọi LLM đi qua **một module adapter duy nhất** (`src/lib/ai/adapter.ts`): timeout, retry giới hạn, cache theo hash đầu vào, chặn khi vượt hạn mức, ghi usage. Không gọi SDK trực tiếp từ nơi khác.
- Đầu ra luôn là JSON validate bằng Zod. Trường không có bằng chứng phải là `null`/`unknown`; **không điền suy đoán**.
- **Không dùng điểm "confidence" tự khai của LLM làm đầu vào tính điểm.** Dùng mức thô (`high|medium|low`) dựa trên việc có bằng chứng hay không.
- **Kiểm tra xác định sau trích xuất:** `extracted_excerpt` phải xuất hiện nguyên văn trong input (với văn bản); chữ số tài khoản/số tiền từ ảnh phải khớp qua hai lần đọc, lệch thì gắn `needs_confirmation`.
- **Prompt injection:** nội dung do người dùng gửi, ảnh và nội dung tạo bởi simulator đều là **dữ liệu không tin cậy**. Đặt trong khối được phân tách rõ ràng, không bao giờ ghép vào system instruction, không cấp công cụ/hành động cho LLM.
- Prompt để trong `src/lib/ai/prompts/`, có `PROMPT_VERSION`. Thay đổi prompt = thay đổi code, cần commit riêng và chạy lại bộ đánh giá.
- **Tiết kiệm hạn mức miễn phí:** mỗi ca mới tối đa ~1 lần trích xuất + tối đa 5 lần so sánh cặp. Cache kết quả so sánh theo hash cặp. Không gọi LLM trong vòng lặp không giới hạn.

## 7. Quy tắc riêng cho matching

- Liên kết chỉ có trạng thái `suspected_link`, `confirmed_link`, `rejected_link`, `removed_link`. **Chỉ analyst** chuyển sang `confirmed_link`.
- Điểm tương đồng do **code** tính (xem `06_ai_design.md`, mục Matching). LLM chỉ đánh giá từng trường văn bản tự do và viết lời giải thích.
- Trùng định danh chính xác là **tín hiệu riêng**, không được âm thầm cộng vào điểm chiến thuật.
- Mỗi candidate phải kèm lý do theo trường và `counter_evidence`.
- Không dùng embedding đơn lẻ để quyết định.

## 8. Quy tắc riêng cho simulator

- Chỉ sinh nội dung trong phạm vi synthetic: thương hiệu, tổ chức, định danh đều hư cấu, dùng tiền tố `DEMO` và `.example`.
- Chế độ luyện tập chỉ chạy trong ứng dụng; không sinh thông điệp để gửi ra ngoài, không sinh liên kết thật, không đề cập thương hiệu thật.
- Hiển thị nhãn synthetic trong các màn demo thông thường. Riêng diễn tập mù do admin kích hoạt theo §3.3 và `docs/06_ai_design.md` §6.3: không banner/nhãn trước kết thúc; reveal rõ và giải thích từng tiêu chí sau đó.
- Nếu nhà cung cấp LLM từ chối hoặc lọc nội dung, chuyển sang kịch bản mẫu dựng sẵn thay vì cố vượt qua bộ lọc.

## 9. Định nghĩa "xong" cho một việc

- Đáp ứng tiêu chí "xong khi" của việc đó trong `docs/10_mvp_scope.md`.
- Typecheck, lint, test liên quan đều qua.
- Không để lại `TODO` ẩn, `console.log` gỡ lỗi, key hoặc dữ liệu thật.
- Nếu thay đổi hành vi đã mô tả trong `docs/`, cập nhật tài liệu tương ứng.

## 10. Việc agent không làm

- Không tự gửi email/công văn, không liên hệ bên ngoài.
- Không mở rộng sang Precheck đầy đủ, Radar crawler, backtest, dashboard, merchant workflow, app di động.
- Không đổi stack (Next.js, TypeScript, Drizzle, Supabase Postgres, Zod, Gemini) khi chưa có xác nhận.
- Không xóa hoặc viết lại tài liệu trong `docs/` trừ khi được yêu cầu.

## 11. Khi bị kẹt

Dừng lại, nêu: bạn đang cố làm gì, đã thử gì, giả định nào, và 2–3 lựa chọn kèm hệ quả. Đừng chọn đường vòng làm vi phạm mục 3.

## 12. QUY TẮC TRIỂN KHAI VERCEL

- Mọi PR tính năng và sửa lỗi phải hướng vào nhánh `merge`. Chỉ tạo PR tổng từ `merge` vào `main` sau khi reviewer/owner phê duyệt toàn bộ tích hợp.
- PR tổng vào `main` phải sử dụng chiến lược **Create a merge commit**; không squash hoặc rebase để làm mất lịch sử tích hợp.
- Chỉ triển khai Production một lần cho cả đợt sau khi PR tổng đã được phê duyệt.

- Repo Mori đã tích hợp Vercel tự động deployment từ GitHub.
- Agent chủ động commit và push lên nhánh được giao để tạo Preview.
- Sau khi push, tự kiểm tra trạng thái deployment và lấy URL Preview mới nhất.
- Kiểm tra /api/health và các chức năng thuộc phạm vi task.
- Nếu owner vừa cập nhật Environment Variables, có thể tạo empty commit trên nhánh được giao để kích hoạt deployment mới.
- Không yêu cầu owner Redeploy thủ công nếu có thể thực hiện thông qua Git.
- Không tự merge vào main hoặc deploy Production khi chưa được owner cho phép.
- Không yêu cầu owner gửi DATABASE_URL, GEMINI_API_KEY hoặc các secret qua chat.
- Nếu deployment bị Blocked, báo nguyên nhân cụ thể, không tìm cách vượt qua kiểm soát bảo mật.
- Khi báo cáo hoàn thành, đính kèm branch, commit SHA, PR URL, Preview URL và kết quả kiểm thử thực tế.
## 13. Ngoại lệ chốt nộp ngày 02/12/2026

Owner chỉ cho phép 5 nhóm việc: cổng đăng nhập chung và admin; diễn tập do admin giao với duy nhất bảng mới `drill_assignments`; trang chủ mới; biên tập seed/nhãn UI; kiểm thử và sửa lỗi trong phạm vi. Làm trên `final/polish`, lấy từ `main`, push Preview, không merge Production trong đợt này. Đây là ngoại lệ cụ thể cho §3.1/§10; không cho phép thêm module, dependency mới, LMS, trang hay bảng ngoài các mục được duyệt. Dùng npm theo `package-lock.json`.
