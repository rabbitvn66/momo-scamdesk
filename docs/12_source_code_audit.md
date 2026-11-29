# 12. ScamDesk Source Code Audit Report

> **Cập nhật 29/11/2026:** `src/lib/ai/adapter.ts` đã được triển khai (cache, quota, Gemini, Zod, audit); DB có bản ghi cache và audit từ ngày 28/11. Smoke test Gemini chính thức vẫn mở (xem `docs/decisions/DECISIONS.md`, D09). Các phát hiện khác trong báo cáo này chưa được kiểm tra lại.


**Thời điểm thực hiện:** 26/11/2026  
**Mục tiêu:** Đánh giá toàn diện mã nguồn hiện tại của ScamDesk, đối chiếu hiện trạng triển khai so với yêu cầu sản phẩm (`docs/01`–`11`, `CONTRACT.md`), phát hiện khoảng cách (gaps), phân loại mức độ sẵn sàng và kiến nghị lộ trình thực hiện tiếp theo.  
**Nguyên tắc thực hiện:** Chỉ kiểm toán mã nguồn; không sửa đổi code, không đổi cấu hình, không thay đổi dependencies, không chạy thao tác phá hủy DB.

---

## 1. Executive Summary

### 1.1. Mức độ trưởng thành tổng thể (Overall Implementation Maturity)
Mã nguồn hiện tại của ScamDesk đang ở trạng thái **Khung sườn kiến trúc (Architectural Skeleton / Scaffolding)**:
- **Ưu điểm:** Cấu trúc dự án Next.js 15 App Router, TypeScript strict, Drizzle ORM, Zod schemas, quy ước bảo mật, bảng dữ liệu và các route API đã được dựng đúng chuẩn theo thiết kế kiến trúc (`docs/07`, `docs/08`). Hệ thống build (`npm run build`), kiểm tra kiểu (`npm run typecheck`), linting (`npm run lint`), và 6 bộ unit test cơ bản (`npm run test`) đều **PASS 100%**.
- **Khoảng cách thực tế:** Hầu hết logic nghiệp vụ thực chất (AI integration, persistent database CRUD, session signing, rate limiting, matching pipeline, simulator, frontend interactivity) hiện đang là **Stub / Mock / Placeholder**.
  - `src/lib/ai/adapter.ts` chưa gọi Gemini SDK thật mà luôn trả về `degraded: true`.
  - `src/app/api/cases/route.ts` sinh UUID ngẫu nhiên mà không insert vào cơ sở dữ liệu.
  - `src/lib/auth/session.ts` dùng chuỗi cố định `valid_analyst_token_2026` thay vì ký bằng `jose` và `SESSION_SECRET`.
  - Toàn bộ giao diện frontend (Report form, Analyst Queue, Case Detail) là tĩnh, chưa gắn state và chưa gọi API thực tế.

### 1.2. Khả năng hỗ trợ Online MVP hoạt động thật (Online MVP Feasibility)
**Hiện tại: CHƯA THỂ hỗ trợ một buổi chấm thi trực tuyến.**  
Nếu Ban giám khảo truy cập ngay lúc này:
- Nộp báo cáo không lưu vào DB, không kích hoạt phân tích AI.
- Đăng nhập Analyst chỉ kiểm tra mật khẩu cứng và đặt cookie tĩnh; trang `/analyst` chỉ hiển thị 1 dòng bảng mẫu cứng (hardcoded HTML).
- Trang chi tiết ca `/analyst/cases/[id]` không hiển thị Tactic Profile hay danh sách đối soát.
- Không thể đánh giá liên kết ca, không thể xuất Owner Action Package.

### 1.3. Các nút thắt nghiêm trọng nhất (Top 5 Critical Blockers)
1. **AI Adapter & Extraction Pipeline chưa hoạt động thật:** `src/lib/ai/adapter.ts` chỉ là stub, chưa kết nối `@google/genai`, dẫn đến toàn bộ luồng đọc văn bản/ảnh và tạo Tactic Profile (W4, W5) bị chặn.
2. **Persistence Layer bị ngắt kết nối trong API routes:** API `POST /api/cases`, `PATCH /api/cases/[id]`, `POST /api/cases/[id]/links` chỉ trả về mock JSON mà không thực hiện insert/update vào Supabase qua Drizzle.
3. **Frontend hoàn toàn tĩnh (chưa tích hợp API & State):** Nút "Gửi thông tin" ở `/report` có `type="button"` và không có handler; `/analyst` và `/analyst/cases/[id]` không tải dữ liệu từ API.
4. **Cơ chế xác thực phiên (Session) chỉ mô phỏng, thiếu Middleware bảo vệ:** Cookie không được ký cryptographic; không có `src/middleware.ts` để chặn truy cập trực tiếp vào các route `/analyst/*`.
5. **Matching Retrieval & Pipeline chưa hoàn thiện:** `src/lib/matching/retrieve.ts` trả về mảng rỗng `[]`, khiến chức năng đối soát liên kết ca (W7) không sinh ra ứng viên.

### 1.4. Đánh giá tính khả thi trước hạn Đóng băng tính năng (01/12/2026)
- **Thời gian còn lại:** Từ tối 26/11 đến 01/12 là **5 ngày**.
- **Đánh giá:** **HOÀN TOÀN KHẢ THI** để đạt một MVP P0 chạy trực tuyến hoàn chỉnh nếu tập trung tối đa vào luồng lõi (Happy Path), không lan man sang P1/P2:
  - Khung sườn, kiểu dữ liệu, DB schema, Zod schema và cấu hình Next.js đã hoàn chỉnh và build sạch sẽ.
  - Đội ngũ không phải sửa lỗi xung đột hay refactor kiến trúc mà chỉ cần **lấp đầy phần ruột** (implement function bodies) theo đúng hợp đồng đã định sẵn trong `docs/development/CONTRACT.md`.

---

## 2. Module Audit Matrix

| Module | Actual Status | Evidence (file/function) | Main Gap | Recommendation | Priority |
|---|---|---|---|---|---|
| **A. Cấu hình & Hạ tầng** | Implemented | `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs` | Tên biến môi trường giữa `CONTRACT.md` (`ANALYST_DEMO_PASSWORD`) và code (`ANALYST_PASSWORD`) chưa thống nhất. | FIX | P0 |
| **B. Auth & Session** | Stub/Mock | `src/lib/auth/session.ts` (`setAnalystSession`), `src/app/api/auth/login/route.ts` | Cookie dùng token cố định, chưa dùng `jose` ký bằng `SESSION_SECRET`; thiếu `src/middleware.ts` bảo vệ route `/analyst`. | REWRITE / EXTEND | P0 |
| **C. Database & Schema** | Partially Implemented | `src/lib/db/schema.ts`, `src/lib/db/client.ts`, `src/app/api/health/route.ts` | Schema 12 bảng đã chuẩn. `health/route.ts` đã test kết nối DB thật. Tuy nhiên `scripts/seed.ts` chưa nạp dữ liệu thật vào DB. | EXTEND | P0 |
| **D. Case APIs** | Stub/Mock | `src/app/api/cases/route.ts`, `src/app/api/cases/[id]/route.ts` | `POST /api/cases` chỉ sinh UUID và log audit mà không insert ca vào bảng `cases` & `entities`. `PATCH` chưa cập nhật DB. | REWRITE | P0 |
| **E. AI Adapter & Extraction** | Stub/Mock | `src/lib/ai/adapter.ts`, `src/lib/ai/extract.ts` | `generateStructured` luôn trả về `degraded: true`, chưa gọi Google GenAI SDK, chưa đọc ảnh, chưa lưu `ai_cache`. | REWRITE | P0 |
| **F. Xác định & Định danh** | Implemented | `src/lib/ai/verify.ts`, `src/lib/matching/normalize.ts` | Các hàm thuần chuẩn hóa và kiểm tra excerpt nguyên văn đã có unit test qua; chưa tích hợp vào luồng POST ca. | EXTEND | P0 |
| **G. Matching & Scoring** | Partially Implemented | `src/lib/matching/score.ts`, `retrieve.ts`, `pipeline.ts` | Thuật toán tính điểm độ hiếm `score.ts` đã xong; `retrieve.ts` trả `[]`; `pipeline.ts` chưa gọi `caseLinks` insert DB. | EXTEND | P0 |
| **H. Action Package** | Stub/Mock | `src/lib/ai/package.ts`, `src/app/api/cases/[id]/packages/route.ts` | Endpoint chỉ trả về mock UUID với `status: 'draft'`, chưa sinh nội dung từ `templates.ts` và chưa lưu DB. | EXTEND | P0 |
| **I. Rate Limiting** | Stub/Mock | `src/lib/ratelimit.ts` (`checkRateLimit`) | Luôn trả về `{ allowed: true }`, chưa băm IP có muối và chưa lưu bảng `rate_limits`. | FIX / EXTEND | P0 |
| **J. Frontend Report** | Stub/Mock | `src/app/(public)/report/page.tsx` | Nút submit không có `onClick`/action; chưa có client-side image compression; chưa chuyển hướng sang `/report/[id]`. | REWRITE | P0 |
| **K. Frontend Analyst** | Stub/Mock | `src/app/analyst/page.tsx`, `src/app/analyst/cases/[id]/page.tsx` | Dữ liệu bảng là HTML cứng; trang chi tiết ca chưa load dữ liệu ca, chưa có giao diện đối soát và duyệt package. | REWRITE | P0 |
| **L. Simulator & Eval** | Stub/Mock | `scripts/sim-variants.ts`, `scripts/eval-run.ts`, `scripts/gap-report.ts` | Script chỉ in console log, chưa sinh dữ liệu vào DB hay tính ma trận nhầm lẫn từ `data/eval/`. | EXTEND | P0 |
| **M. P1: Practice-lite** | Stub/Mock | `src/app/api/practice/route.ts`, `src/lib/sim/persona.ts` | Endpoint chỉ echo lại chuỗi văn bản người dùng nhập, chưa quản lý lượt (N<=5) hay persona LLM. | EXTEND | P1 |
| **N. P1: Lookup-lite** | Stub/Mock | `src/app/api/lookup/route.ts` | Trả về kết quả cố định `no_confirmed_match`, chưa truy vấn bảng `entities` với `lookup_eligible = true`. | EXTEND | P1 |

---

## 3. Critical Issues

### 3.1. Nhóm vấn đề P0 (Bắt buộc để có MVP nộp bài)

#### Issue P0-1: AI Adapter trả dữ liệu giả lập (Stub), không kích hoạt mô hình Gemini
- **Hiện trạng:** Trong `src/lib/ai/adapter.ts`, hàm `generateStructured` chỉ log độ dài tham số rồi trả về:
  ```ts
  return {
    success: false,
    data: null,
    error: "Chưa cấu hình API Key thật hoặc đang trong chế độ degraded",
    degraded: true,
  };
  ```
- **Hệ quả:** Toàn bộ tính năng AI (trích xuất Tactic Profile, đối soát trường tự do, soạn thảo Action Package) không chạy được thật.
- **Giải pháp:** Hiện thực hóa SDK `@google/genai` với `apiKey = process.env.GEMINI_API_KEY`, mô hình `process.env.GEMINI_MODEL`, cơ chế retry (tối đa 2 lần), timeout (15s), tra cứu/ghi bảng `ai_cache`.

#### Issue P0-2: API tạo ca (`POST /api/cases`) không lưu vào Database
- **Hiện trạng:** `src/app/api/cases/route.ts` nhận request, sinh `newCaseId = crypto.randomUUID()`, ghi một audit event rồi trả thẳng HTTP 200:
  ```ts
  return NextResponse.json({ id: newCaseId, access_token: accessToken, status: "processing" });
  ```
  Không có lệnh `db.insert(cases)` nào được thực thi.
- **Hệ quả:** Khi người dùng nộp đơn, không có ca nào xuất hiện trong cơ sở dữ liệu Supabase hay hàng đợi Analyst.
- **Giải pháp:** Gọi `db.insert(cases)` lưu thông tin ban đầu, lưu ảnh vào `caseFiles` (nếu có), gọi module trích xuất AI nền hoặc xử lý tuần tự, cập nhật `field_state` và `urgency_score`.

#### Issue P0-3: Xác thực Analyst không bảo mật (Fake Session) & Thiếu Middleware
- **Hiện trạng:** 
  - `src/lib/auth/session.ts` đặt cookie có giá trị tĩnh `valid_analyst_token_2026`. Bất kỳ ai sửa cookie trên trình duyệt thành chuỗi này đều qua mặt được kiểm tra.
  - Chưa có `src/middleware.ts`. Các trang `/analyst`, `/analyst/cases/[id]`, `/analyst/audit` có thể được truy cập trực tiếp bằng URL mà không cần đăng nhập.
  - Tên biến môi trường trong code (`ANALYST_PASSWORD`) lệch so với hợp đồng `CONTRACT.md` (`ANALYST_DEMO_PASSWORD`).
- **Hệ quả:** Vi phạm tiêu chí nghiệm thu mục 1 trong `11_acceptance_criteria.md`: *"Cookie phiên analyst được ký và xác minh bằng SESSION_SECRET... cookie giả mạo bị từ chối"*.
- **Giải pháp:** Dùng thư viện `jose` ký JWT token có hạn sử dụng với `SESSION_SECRET`. Tạo `src/middleware.ts` kiểm tra cookie cho toàn bộ đường dẫn `/analyst/*` (trừ `/analyst/login`).

#### Issue P0-4: Giao diện người dùng hoàn toàn tĩnh (UI Stubs)
- **Hiện trạng:**
  - `src/app/(public)/report/page.tsx`: Nút gửi là `<button type="button">` không gắn sự kiện. Không có logic tải ảnh, không nén ảnh phía client.
  - `src/app/analyst/page.tsx`: Dữ liệu bảng là 1 dòng HTML cố định `#c0000001`. Không gọi `GET /api/cases`.
  - `src/app/analyst/cases/[id]/page.tsx`: Chỉ hiển thị tiêu đề và 2 khối rỗng.
- **Hệ quả:** Giám khảo không thể tương tác được với quy trình sản phẩm qua trình duyệt.
- **Giải pháp:** Viết Form handling với React state / Server Actions, gọi API `POST /api/cases`, điều hướng sau khi nộp; nạp dữ liệu thật từ DB cho các trang của Analyst.

#### Issue P0-5: Thuật toán Matching Retrieval rỗng & Pipeline chưa lưu Link
- **Hiện trạng:** `src/lib/matching/retrieve.ts` trả về `[]`. `src/lib/matching/pipeline.ts` có vòng lặp rỗng `for (const candidate of candidates) {}` không tính điểm và không lưu kết quả vào bảng `case_links`.
- **Hệ quả:** Dù nộp ca trùng định danh hay trùng thủ đoạn, hàng đợi Analyst không bao giờ gợi ý liên kết.
- **Giải pháp:** Truy vấn DB tìm các ca trùng định danh (`entities`) hoặc cùng `scenario_family`; gọi `calculateTacticScore` và insert vào `case_links` với status `suspected_link`.

---

### 3.2. Nhóm vấn đề P1 (Dành cho tính năng tùy chọn: W14, W15)
- **Issue P1-1 (Staff Security Training - W14):** `src/app/api/practice/route.ts` chỉ trả về câu lặp lại (echo), `src/lib/sim/persona.ts` chưa gọi LLM đóng vai kẻ lừa đảo, chưa đếm số lượt hội thoại và chưa đưa ra bảng tổng kết dấu hiệu nhận biết.
- **Issue P1-2 (Lookup-lite - W15):** `src/app/api/lookup/route.ts` trả về `no_confirmed_match` tĩnh, chưa kết nối truy vấn DB vào bảng `entities` có cờ `lookup_eligible = true`.

---

### 3.3. Nhóm vấn đề P2 (Ngoài phạm vi MVP - Cấm làm)
- Xác thực người dùng nâng cao qua OAuth/SMS OTP.
- Tích hợp cổng thanh toán MoMo thật hoặc crawler radar cào dữ liệu mạng xã hội.
- Tự động khóa tài khoản/chặn giao dịch (Vi phạm quy tắc "AI đề xuất, người quyết định").

---

## 4. Dependency Map (Sơ đồ phụ thuộc & Thứ tự thực thi)

Để tránh tình trạng viết frontend khi backend chưa lưu được dữ liệu, hoặc viết matching khi AI chưa trích xuất được profile, thứ tự phụ thuộc bắt buộc như sau:

```mermaid
flowchart TD
    Config["1. Config & Env Fix<br/>(ANALYST_DEMO_PASSWORD)"] --> Auth["2. Auth (jose JWT)<br/>+ Middleware.ts"]
    Config --> DBSeed["3. Seed Script<br/>(Nạp ca seed synthetic vào DB)"]
    Config --> AIAdapter["4. AI Adapter<br/>(Gemini SDK + ai_cache)"]
    
    AIAdapter --> AIExtract["5. Extract & Verify<br/>(Tactic Profile + Zod)"]
    DBSeed --> CaseAPI["6. Case APIs CRUD<br/>(POST /api/cases & DB insert)"]
    AIExtract --> CaseAPI
    
    CaseAPI --> Matching["7. Matching Retrieval & Pipeline<br/>(retrieve + score + case_links)"]
    
    CaseAPI --> UIReport["8. UI Report Flow<br/>(/report & /report/[id])"]
    Auth --> UIAnalyst["9. UI Analyst Workspace<br/>(Queue + Case Detail + Links + Package)"]
    Matching --> UIAnalyst
    
    Matching --> EvalSim["10. Eval Run & Gap Report<br/>(eval-run.ts & sim-variants.ts)"]
```

---

## 5. Recommended Execution Plan (Kế hoạch thực thi 5 ngày: 27/11 – 01/12)

Tổng thời gian còn lại: ~45–50 giờ làm việc nhóm (3 người × 3h/ngày × 5 ngày).  
Mục tiêu: Đóng băng toàn bộ tính năng P0 vào 23:59 ngày 01/12/2026.

| Giai đoạn | Nhiệm vụ chính | Files ảnh hưởng | Phụ thuộc | Giờ ước tính | Phân loại |
|---|---|---|---|---|---|
| **Giai đoạn 1** (27/11) | **Hoàn thiện Nền tảng, Auth & Seed DB**<br>- Chuẩn hóa biến môi trường theo CONTRACT<br>- Cài `jose`, tạo JWT session & `middleware.ts`<br>- Hoàn thiện `scripts/seed.ts` nạp 10 ca synthetic vào DB | `src/lib/config/env.ts`<br>`src/lib/auth/session.ts`<br>`src/middleware.ts`<br>`scripts/seed.ts` | Không | 6h | P0 |
| **Giai đoạn 2** (28/11) | **Kích hoạt AI Adapter & Trích xuất Tactic Profile**<br>- Hiện thực hóa `src/lib/ai/adapter.ts` với `@google/genai`<br>- Bổ sung timeout, retry, cache vào bảng `ai_cache`<br>- Tích hợp `extract.ts` & `verify.ts` | `src/lib/ai/adapter.ts`<br>`src/lib/ai/extract.ts`<br>`src/lib/ai/verify.ts` | Giai đoạn 1 | 8h | P0 |
| **Giai đoạn 3** (29/11) | **Hoàn thiện Case CRUD & Matching Pipeline**<br>- API `POST /api/cases` lưu vào DB và gọi trích xuất<br>- API `GET /api/cases` trả danh sách thật cho Analyst<br>- Hiện thực `retrieve.ts` & `pipeline.ts` tạo `case_links` | `src/app/api/cases/route.ts`<br>`src/app/api/cases/[id]/route.ts`<br>`src/lib/matching/retrieve.ts`<br>`src/lib/matching/pipeline.ts` | Giai đoạn 2 | 10h | P0 |
| **Giai đoạn 4** (30/11) | **Hoàn thiện Giao diện người dùng (UI Interactivity)**<br>- Form `/report` gửi dữ liệu thật, nén ảnh client-side<br>- Trang `/analyst` hiển thị hàng đợi ca thật từ DB<br>- Trang `/analyst/cases/[id]` hiển thị Tactic Profile, danh sách liên kết, nút confirm/reject, soạn Action Package | `src/app/(public)/report/page.tsx`<br>`src/app/analyst/page.tsx`<br>`src/app/analyst/cases/[id]/page.tsx` | Giai đoạn 3 | 12h | P0 |
| **Giai đoạn 5** (01/12) | **Evaluation Scripts, Smoke Test & Đóng băng**<br>- Viết logic `scripts/eval-run.ts` xuất `eval-results.json`<br>- Chạy Playwright smoke test đầu-cuối<br>- Rà soát tiêu chí `docs/11_acceptance_criteria.md`<br>- **ĐÓNG BĂNG TÍNH NĂNG** | `scripts/eval-run.ts`<br>`scripts/gap-report.ts`<br>`e2e/smoke.spec.ts` | Giai đoạn 4 | 8h | P0 |
| **Giai đoạn 6** (02/12) | **Quay Video, Viết Slide, Tờ A4 & Nộp bài** | `docs/*`, slide PDF, video MP4, nén zip | Đóng băng | 10h | D1–D4 |

---

## 6. Demo Readiness (Mức độ sẵn sàng cho Giám khảo dùng thử)

| Hành động của Giám khảo | Hiện trạng mã nguồn | Mức độ sẵn sàng |
|---|---|---|
| **1. Mở ứng dụng đã deploy** | Build sạch sẽ, layout hiển thị SyntheticBanner, các trang load nhanh. | **Ready** |
| **2. Đăng nhập bằng tài khoản Demo** | Route `/api/auth/login` kiểm tra mật khẩu, nhưng cookie chỉ là chuỗi tĩnh; route `/analyst` chưa có middleware bảo vệ. | **Partially Ready** |
| **3. Tạo và kiểm tra ca lừa đảo** | Form `/report` không gửi dữ liệu; API không lưu DB; AI không phân tích. | **Not Ready** |
| **4. Xem và thao tác Threat Intelligence (Matching)** | Hàng đợi ca hiển thị bảng cứng; không có candidate retrieval thực tế; không xem được liên kết giữa các ca. | **Not Ready** |
| **5. Trải nghiệm tính năng AI cốt lõi** | AI Adapter luôn trả về trạng thái lỗi/suy giảm; chưa gọi Gemini thật. | **Not Ready** |
| **6. Chế độ luyện tập (P1: Staff Training)** | Trang `/practice` chỉ có giao diện tĩnh; API chỉ lặp lại chuỗi đầu vào. | **Not Ready** |
| **7. Tra cứu nhanh (P1: Lookup-lite)** | Trang `/lookup` chỉ có giao diện tĩnh; API trả kết quả cứng không tra DB. | **Not Ready** |

---

## 7. Kết quả kiểm tra xác minh thực tế (Verification Checks Performed)

Tại thời điểm kiểm toán, các lệnh kiểm tra không phá hủy đã được thực thi trên môi trường local:

1. **TypeScript Typecheck (`npm run typecheck`):**
   - **Kết quả: PASSED.**
   - Mã nguồn tuân thủ nghiêm ngặt `strict: true`, không có lỗi kiểu dữ liệu.

2. **ESLint (`npm run lint`):**
   - **Kết quả: PASSED (với 19 warnings).**
   - Không có error vi phạm quy tắc. 19 cảnh báo đều là các biến chưa sử dụng (unused variables/imports) trong các tệp skeleton (`pipeline.ts`, `retrieve.ts`, `ratelimit.ts`, `persona.ts`).

3. **Unit Tests Vitest (`npm run test`):**
   - **Kết quả: PASSED.**
   - 6 test files, 10 tests passed (kiểm tra chuẩn hóa định danh, kiểm tra xác định excerpt nguyên văn, kiểm tra suy giảm degraded của AI adapter, kiểm tra schema Zod).

4. **Production Build (`npm run build`):**
   - **Kết quả: PASSED.**
   - Biên dịch thành công toàn bộ 15 routes tĩnh và động của Next.js App Router mà không gặp lỗi cấu hình hay lỗi cú pháp.


---

## 8. Addendum — Quyết định thiết kế sau kiểm toán (26/11/2026)

> Phần này ghi nhận quyết định sản phẩm được chốt sau khi lập audit. Đây **không phải** kết quả kiểm tra code mới và không thay đổi các phát hiện lịch sử ở các mục 1–7.

### 8.1 Staff Security Training P1 — Controlled Blind Simulation

- Nhân viên được thông báo ở cấp tổ chức rằng có chương trình đào tạo/diễn tập an ninh định kỳ, nhưng không biết trước thời điểm và nội dung của từng tình huống.
- Tình huống chỉ chạy trong ứng dụng bằng dữ liệu synthetic. Không gửi email/SMS giả ra ngoài, không dùng thương hiệu/định danh thật, không yêu cầu mật khẩu, OTP hoặc thông tin thanh toán.
- Không hiển thị nhãn mô phỏng trước khi người tham gia hoàn tất lựa chọn hoặc kết thúc lượt; sau đó phải reveal rõ và cung cấp giải thích/đào tạo.
- User Awareness cho khách hàng vẫn là P2; không triển khai Blind Simulation trên người dùng tài chính thực tế trong MVP.

### 8.2 AI Dual-Agent — hai vai trò logic

- `Scenario Generator`: tạo/chọn biến thể từ template và thư viện synthetic đã được duyệt, theo schema giới hạn.
- `Behavior Evaluator`: đánh giá phản ứng theo rubric phiên bản hóa; điểm cuối do code xác định, LLM chỉ hỗ trợ diễn giải/feedback.
- Hai vai trò không bắt buộc là hai model hoặc hai agent độc lập. Không được mô tả là đã triển khai nếu code chưa hiện thực.

### 8.3 Tác động đến audit và implementation

- Các phát hiện về code stub, database persistence, authentication, matching, simulator và UI tại thời điểm kiểm toán vẫn giữ nguyên cho đến khi được kiểm tra lại bằng code.
- W14 vẫn là P1 tùy chọn, giữ giới hạn 5 giờ và chỉ được thực hiện sau khi P0 ổn định. Không mở rộng sang delivery ngoài ứng dụng, campaign automation hoặc adaptive learning nâng cao.
- Cần kiểm tra implementation riêng cho: thông báo cấp tổ chức, trạng thái reveal sau tương tác, rubric/code scoring, lưu metadata phục vụ giải thích và giới hạn dữ liệu. Không coi việc cập nhật tài liệu là bằng chứng các tiêu chí này đã được triển khai.
