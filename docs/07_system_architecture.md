# 07. System Architecture

## 1. Tổng quan

Kiến trúc mục tiêu là **modular monolith**: một codebase **Next.js (App Router) + TypeScript** gồm giao diện, API và logic AI/matching; dữ liệu trên **Supabase Postgres**; lời gọi AI đi qua một adapter duy nhất. Deploy mục tiêu là Vercel Hobby. Không tách microservices, không worker thường trực, không Redis.

Đây là kiến trúc mục tiêu, không đồng nghĩa mọi luồng đã hoàn thiện. Khi rà soát repo ngày 26/11/2026:

- Đã có khung Next.js, Route Handlers, các module `src/lib/*`, Drizzle schema/client, trang report/analyst/practice/lookup và bộ test Vitest.
- `src/lib/ai/adapter.ts` hiện vẫn trả `degraded`; chưa tích hợp gọi Gemini thật.
- `src/lib/sim/variants.ts` hiện trả mảng rỗng; `src/lib/sim/persona.ts` là stub.
- Một số Route Handler (đặc biệt tạo/cập nhật case, practice, lookup) chưa thực hiện đầy đủ nghiệp vụ và persistence.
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

**Auth.** Một tài khoản analyst demo; cookie phiên có chữ ký (httpOnly, secure). Reporter không cần đăng nhập nhưng phải dùng access token ngẫu nhiên để truy cập lại đúng ca của mình. Hai vai trong session: `analyst`, `anonymous`. Tên biến môi trường và hợp đồng session theo `docs/development/CONTRACT.md`; không tự tạo biến thứ chín.

**Rate limit.** Bảng `rate_limits` theo (hash IP, giờ); không dựa vào bộ nhớ tiến trình (serverless không giữ trạng thái).

**Lưu ảnh.** Ảnh đã nén lưu trong Postgres (`bytea`) với giới hạn kích thước chặt; xóa theo yêu cầu và dọn khi truy cập; không dựa vào cron.

## 4. API (tóm tắt)

| Method | Route | Vai | Mô tả |
|---|---|---|---|
| POST | `/api/cases` | anonymous | Tạo ca (văn bản/ảnh) |
| GET | `/api/cases/:id` | anonymous (chỉ ca vừa tạo, token) / analyst | Trạng thái, trường đã trích |
| PATCH | `/api/cases/:id` | anonymous (xác nhận) / analyst | Sửa/xác nhận trường, owner, trạng thái |
| GET | `/api/cases` | analyst | Hàng đợi |
| GET | `/api/cases/:id/links` | analyst | Ứng viên liên kết + giải thích |
| POST | `/api/cases/:id/links` | analyst | `confirm` / `reject` / `remove` + lý do |
| POST | `/api/cases/:id/packages` | analyst | Tạo bản nháp gói đề nghị |
| PATCH | `/api/cases/:id/packages/:pid` | analyst | `reviewed` / `exported` |
| POST | `/api/practice` | anonymous | Một lượt hội thoại luyện tập (P1/W14); giới hạn số lượt, chỉ synthetic |
| POST | `/api/lookup` | anonymous | Tra cứu chính xác chỉ báo `lookup_eligible` (P1/W15); không gọi LLM |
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
| AI | Gemini qua `generateStructured` | Adapter hiện degraded stub, chưa gọi provider thật |
| Matching | Normalize/retrieve/score xác định + LLM compare | Có các module; cần kiểm tra pipeline end-to-end và persistence |
| Simulator | Scenario, variants, persona | Scenario có; variant generator và persona hiện là stub |
| Practice / Lookup | W14/W15 P1 | Route tồn tại nhưng hiện chưa hoàn thiện nghiệp vụ |
| Evaluation | Script + file kết quả | Script còn stub; không có bằng chứng ghi `eval_runs` vào DB |

Khi cập nhật kiến trúc, giữ nguyên nguyên tắc: Route Handler mỏng; logic nghiệp vụ ở `src/lib/*`; truy cập DB trong `src/lib/db/**`; AI chỉ gọi qua adapter; không thêm dịch vụ hạ tầng nếu MVP chưa chứng minh cần thiết.
