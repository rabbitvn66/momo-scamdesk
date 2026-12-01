# 07. System Architecture

## 1. Tổng quan

Kiến trúc mục tiêu là **modular monolith**: một codebase **Next.js (App Router) + TypeScript** gồm giao diện, API và logic AI/matching; dữ liệu trên **Supabase Postgres**; lời gọi AI đi qua một adapter duy nhất. Deploy mục tiêu là Vercel Hobby. Không tách microservices, không worker thường trực, không Redis.

Đây là kiến trúc mục tiêu, không đồng nghĩa mọi luồng đã hoàn thiện. Khi rà soát repo ngày 26/11/2026:

- Đã có khung Next.js, Route Handlers, các module `src/lib/*`, Drizzle schema/client, trang report/analyst/practice/lookup và bộ test Vitest.
- `src/lib/ai/adapter.ts` hiện vẫn trả `degraded`; chưa tích hợp gọi Gemini thật.
- `src/lib/sim/variants.ts` hiện trả mảng rỗng; `src/lib/sim/persona.ts` là stub.
- `POST /api/cases` hiện chỉ sinh UUID, access token và ghi audit; chưa lưu case, chưa lưu access token và chưa chạy pipeline xử lý. `PATCH /api/cases/:id` hiện chỉ trả success; chưa cập nhật dữ liệu.
- `GET /api/cases/:id` hiện chưa kiểm tra session analyst hoặc access token reporter trước khi trả dữ liệu.
- `POST /api/practice` hiện chỉ echo nội dung người dùng; `POST /api/lookup` hiện luôn trả `no_confirmed_match`; cả hai chưa thực hiện nghiệp vụ W14/W15.
- `src/lib/auth/session.ts` hiện dùng chuỗi cookie cố định có tiền tố `valid_analyst_`, chưa ký/xác minh chữ ký bằng `SESSION_SECRET`. Không xem đây là auth an toàn để deploy công khai.
- Chưa có bằng chứng trong repo để kết luận deployment công khai, Supabase production hay kết quả spike W1 đã hoàn tất.

Vì vậy, sơ đồ dưới đây mô tả ranh giới kiến trúc cần đạt; trạng thái triển khai phải được xác nhận riêng bằng smoke test và acceptance criteria.

```text
[Browser]
   │  /report   /analyst   /analyst/cases/[id]   /practice (P1)   /lookup (P1)
   ▼
[Next.js on Vercel]  ── Route handlers (/api/*)  ── Server components
   │
   ├── lib/ai        → adapter ──► Gemini API (free tier)
   ├── lib/matching  (code xác định: normalize, retrieval, scoring)
   ├── lib/db        → Drizzle ──► Supabase Postgres (free)
   ├── lib/sim       (scenarios, variants, persona)
   ├── lib/eval      (cặp đánh giá, chỉ số)
   └── lib/triage    (điểm ưu tiên xử lý hồ sơ; không phải rủi ro tài khoản)

[Scripts (chạy local bằng tsx)]  seed · sim:variants · eval:run · gap:report
```

## 2. Cấu trúc thư mục

```text
project/
├── AGENTS.md
├── README.md
├── docs/
├── scripts/
│   ├── seed.ts
│   ├── sim-variants.ts
│   ├── eval-run.ts
│   └── gap-report.ts
└── src/
    ├── app/
    │   ├── (public)/report/page.tsx
    │   ├── (public)/report/[id]/page.tsx     # xem lại ca
    │   ├── (public)/practice/page.tsx        # P1
    │   ├── (public)/lookup/page.tsx          # P1
    │   ├── analyst/page.tsx                  # hàng đợi
    │   ├── analyst/cases/[id]/page.tsx       # chi tiết ca
    │   ├── analyst/audit/page.tsx            # audit
    │   └── api/
    │       ├── cases/route.ts                # POST tạo ca, GET danh sách (analyst)
    │       ├── cases/[id]/route.ts           # GET/PATCH (xác nhận trường, trạng thái)
    │       ├── cases/[id]/links/route.ts     # GET ứng viên, POST quyết định
    │       ├── cases/[id]/packages/route.ts  # POST tạo bản nháp
    │       ├── cases/[id]/packages/[pid]/route.ts # PATCH duyệt/xuất
    │       ├── auth/login/route.ts
    │       ├── auth/logout/route.ts
    │       ├── practice/route.ts             # P1
    │       ├── lookup/route.ts               # P1
    │       └── health/route.ts
    ├── components/
    ├── lib/
    │   ├── ai/
    │   │   ├── adapter.ts                    # điểm gọi LLM duy nhất
    │   │   ├── prompts/                      # extract.v1, compare.v1, package.v1, persona.v1 ...
    │   │   ├── schemas/                      # Zod: tactic-profile, extraction, link-candidate...
    │   │   ├── extract.ts
    │   │   ├── verify.ts                     # kiểm tra xác định
    │   │   ├── compare.ts                    # LLM đánh giá trường tự do
    │   │   └── package.ts                    # Owner Action Package
    │   ├── matching/
    │   │   ├── normalize.ts
    │   │   ├── retrieve.ts
    │   │   ├── score.ts                      # điểm trọng số độ hiếm
    │   │   └── config.ts                     # matching_config_v1
    │   ├── db/
    │   │   ├── schema.ts                     # Drizzle
    │   │   ├── client.ts
    │   │   └── queries/
    │   ├── auth/session.ts
    │   ├── ratelimit.ts                      # lưu trong DB
    │   ├── sim/
    │   │   ├── scenarios/
    │   │   ├── variants.ts
    │   │   └── persona.ts                    # P1
    │   └── eval/
    │       ├── pairs.ts
    │       └── metrics.ts
    └── tests/                                # Vitest
```

## 3. Thành phần

**Frontend.** Next.js, Tailwind, shadcn/ui, tiếng Việt, responsive. Ảnh nén phía client (giới hạn cạnh/kích thước) trước khi gửi.

**API.** Route handlers mỏng: validate Zod → gọi hàm trong `lib/*` → trả JSON. Không chứa logic nghiệp vụ.

**Xử lý bất đồng bộ.** Luồng mục tiêu: tạo ca trả về `id` với `status = processing`; trình duyệt poll `GET /api/cases/:id`. Phần AI có thể chạy trong request, chạy-sau-phản-hồi bằng cơ chế Next.js được nền tảng hỗ trợ, hoặc chia thành các lời gọi nhỏ. **Chưa chốt cơ chế chạy nền** cho đến khi có kết quả spike W1 về thời gian chờ serverless và độ trễ vision. Không dùng hàng đợi/worker thường trực trong MVP. Không được giả định tác vụ nền sẽ tiếp tục nếu nền tảng kết thúc invocation.

**AI adapter.** Timeout, retry giới hạn, cache (bảng `ai_cache` theo hash), ghi usage, chặn vượt hạn mức, trả `degraded` khi lỗi.

**Matching.** Hàm thuần xác định, test bằng Vitest.

**Auth (thiết kế mục tiêu).** Một tài khoản analyst demo; cookie phiên phải được ký/xác minh bằng secret (httpOnly, secure ở production). Reporter không cần đăng nhập nhưng phải dùng access token ngẫu nhiên đã lưu an toàn và được kiểm tra khi truy cập lại đúng ca. Hai vai trong session: `analyst`, `anonymous`. **Hiện trạng:** `src/lib/auth/session.ts` đang dùng token cố định, chưa ký; route GET chi tiết ca cũng chưa kiểm tra quyền. Đây là khoảng trống bảo mật cần khắc phục trước deploy công khai. Tên biến môi trường và hợp đồng session theo `docs/development/CONTRACT.md`; không tự tạo biến thứ chín.

**Rate limit.** Bảng `rate_limits` theo (hash IP, giờ); không dựa vào bộ nhớ tiến trình (serverless không giữ trạng thái).

**Lưu ảnh.** Ảnh đã nén lưu trong Postgres (`bytea`) với giới hạn kích thước chặt; xóa theo yêu cầu và dọn khi truy cập; không dựa vào cron.

## 4. API (tóm tắt)

| Method | Route | Vai | Mô tả |
|---|---|---|---|
| POST | `/api/cases` | anonymous | **Mục tiêu:** tạo ca (văn bản/ảnh synthetic), lưu và khởi chạy pipeline. **Hiện tại:** chỉ sinh ID/token và ghi audit, chưa persistence. |
| GET | `/api/cases/:id` | anonymous (chỉ ca vừa tạo, token) / analyst | **Mục tiêu:** trả trạng thái/trường đã trích sau khi xác thực quyền. **Hiện tại:** chưa kiểm tra session/access token. |
| PATCH | `/api/cases/:id` | anonymous (xác nhận) / analyst | **Mục tiêu:** sửa/xác nhận trường, owner, trạng thái. **Hiện tại:** chỉ trả success, chưa persistence. |
| GET | `/api/cases` | analyst | Hàng đợi |
| GET | `/api/cases/:id/links` | analyst | Ứng viên liên kết + giải thích |
| POST | `/api/cases/:id/links` | analyst | `confirm` / `reject` / `remove` + lý do |
| POST | `/api/cases/:id/packages` | analyst | Tạo bản nháp gói đề nghị |
| PATCH | `/api/cases/:id/packages/:pid` | analyst | `reviewed` / `exported` |
| POST | `/api/practice` | anonymous | **Mục tiêu:** một lượt hội thoại luyện tập (P1/W14), giới hạn lượt, chỉ synthetic. **Hiện tại:** echo message, chưa có persona/scoring. |
| POST | `/api/lookup` | anonymous | **Mục tiêu:** tra cứu chính xác chỉ báo `lookup_eligible` (P1/W15), không gọi LLM. **Hiện tại:** luôn trả `no_confirmed_match`, chưa query DB. |
| GET | `/api/health` | — | Kiểm tra DB |

Mọi route ghi audit event cho hành động quan trọng và áp rate limit cho các route gọi AI.

## 5. Bảo mật và quyền riêng tư (mức MVP)

- Chỉ dữ liệu synthetic; banner trong UI.
- RBAC hai vai; analyst route cần phiên hợp lệ.
- Che định danh khi hiển thị (`value_masked`); analyst mới xem giá trị đầy đủ.
- Nội dung người dùng là dữ liệu không tin cậy với LLM; không công cụ cho LLM.
- Kiểm tra loại/kích thước tệp; giới hạn số ca/giờ theo IP.
- Key chỉ ở biến môi trường server; không log nội dung nhạy cảm; log audit không chứa toàn văn input.
- Không tự xây quản lý khóa mã hóa; dựa vào mã hóa mặc định của nhà cung cấp. Chính sách xóa ảnh gốc theo thời hạn cấu hình.

## 6. Khả dụng và suy giảm có kiểm soát

- Nếu LLM lỗi/hết hạn mức: ca vẫn lưu, trạng thái `degraded`, cho nhập tay các trường chính; analyst vẫn xem được ca và bằng chứng đã lưu.
- Nếu DB lỗi: trang thông báo rõ ràng, không lộ chi tiết nội bộ.
- Mọi lời gọi LLM có timeout và số lần retry giới hạn.


## 7. Trạng thái triển khai và nguyên tắc cập nhật

| Thành phần | Thiết kế mục tiêu | Trạng thái repo đã rà soát |
|---|---|---|
| Next.js UI/API | Một ứng dụng App Router | Có trang và Route Handler; từng luồng cần kiểm tra acceptance riêng |
| Database | Supabase Postgres + Drizzle | Có client/schema/query modules; chưa xác nhận DB production qua repo |
| AI | Gemini qua `generateStructured` | Adapter đã triển khai (cache, quota, Zod, audit); smoke test Gemini chính thức còn mở |
| Matching | Normalize/retrieve/score xác định + LLM compare | Có module; chưa có bằng chứng pipeline end-to-end/persistence hoàn chỉnh |
| Case API | CRUD và pipeline xử lý | POST chưa lưu case; GET detail thiếu kiểm tra quyền; PATCH chưa cập nhật |
| Auth | Cookie analyst và access token reporter | Cookie hiện là chuỗi cố định, chưa ký; reporter token chưa được kiểm tra ở route detail |
| Simulator | Scenario, variants, persona | Scenario có; variant generator và persona hiện là stub |
| Practice / Lookup | W14/W15 P1 | Practice đang echo message; lookup đang trả kết quả mặc định |
| Evaluation | Script + file kết quả | `eval-run.ts` và `gap-report.ts` còn stub; không có bằng chứng ghi `eval_runs` vào DB |

Khi cập nhật kiến trúc, giữ nguyên nguyên tắc: Route Handler mỏng; logic nghiệp vụ ở `src/lib/*`; truy cập DB trong `src/lib/db/**`; AI chỉ gọi qua adapter; không thêm dịch vụ hạ tầng nếu MVP chưa chứng minh cần thiết.

### Endpoint hàng đợi bảo mật (D23)

- `GET /api/security/alerts` — danh sách cảnh báo bảo mật (chỉ analyst).
- `GET /api/security/alerts/[id]` — chi tiết cảnh báo + playbook checklist.
- `PATCH /api/security/alerts/[id]` — cập nhật trạng thái (`acknowledge`, `close`, `reopen`) có audit.
- `POST /api/security/alerts/[id]/note` — tạo ghi chú AI theo yêu cầu (lưu vào `ai_note`).

- `POST /api/precheck` trả thêm `url_findings: [{ host_defanged, signals }]` (không trả URL gốc).

### Cổng báo cáo sự cố bảo mật (D26)

- `/security-report` — trang công khai gửi báo cáo sự cố bảo mật ScamDesk demo.
- `POST /api/security/reports` — tiếp nhận báo cáo công khai; `GET /api/security/reports` — danh sách cho analyst.
- `GET/PATCH /api/security/reports/[id]` — xem chi tiết và cập nhật trạng thái cho analyst.
- `/analyst/security/reports` — giao diện hàng đợi báo cáo sự cố cho staff.

### Chẩn đoán vận hành (046-B / D27)

- `GET /api/health` — công khai, chỉ `{ status, checked_at }`, `no-store`, kiểm tra DB có timeout và giới hạn nhẹ theo IP băm. HTTP 503 khi không kết nối DB; vượt giới hạn trả trạng thái `degraded` cùng `Retry-After` trong hợp đồng HTTP 200.
- `GET /api/health/details` — yêu cầu phiên analyst; tên biến và boolean hợp lệ, kiểm tra bảng theo schema, số đếm tổng hợp; không hiển thị giá trị biến môi trường, không gọi AI.
- `/analyst/system` — danh sách chẩn đoán và hướng dẫn khắc phục, kiểm tra phiên phòng thủ.
- Lookup gọi điều kiện chỉ báo chung D21 và hàm kiểm tra domain của Precheck; không truy cập URL/DNS. Lookup/Practice gửi sự kiện bảo mật qua lớp bảo vệ lỗi, không lưu ghi chú luyện tập hay định danh thô vào sự kiện.

### Không gian User & Trung tâm vận hành (D27)

- `/login`, `POST /api/auth/user/login` — đăng nhập tài khoản user demo cố định.
- `/me`, `GET /api/me` — không gian người dùng demo (hồ sơ mô phỏng, không lưu DB).
- `/analyst` — bổ sung dải KPI Trung tâm vận hành, biểu đồ 14 ngày và cụm chiến dịch (`src/lib/db/queries/ops.ts`, `src/lib/ops/clusters.ts`).

### Advisory Studio & Live Threat Feed (D28)

- `/analyst/intel`, `/analyst/intel/[id]` — giao diện biên soạn, lint và duyệt xuất bản cảnh báo cho staff.
- `GET/POST /api/advisories`, `GET /api/advisories/suggestions`, `GET/PATCH /api/advisories/[id]`, `POST /api/advisories/[id]/draft|publish|reject|archive`.
- `GET /api/alerts/feed` — bảng tin công khai (published + public + chưa hết hạn, cache 60s).
