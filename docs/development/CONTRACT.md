# CONTRACT — Hợp đồng chung giai đoạn 1

> Đọc file này **trước** `TASK_CODER_A.md` / `TASK_CODER_B.md`.
> Đây là những thứ cả 3 người phụ thuộc vào nhau. Giữ đúng hợp đồng thì hai coder làm song song mà không vướng nhau.

| Vai | Định danh | Phụ trách |
|---|---|---|
| Integrator (người tích hợp) | — | Repo, hạ tầng (Vercel, Supabase), `main`, merge PR, `package.json`, `.env.example`, tài liệu nộp bài |
| Coder A | **027** | Lõi AI: schema Zod, adapter Gemini, spike |
| Coder B | **046** | Nền dữ liệu + UI: schema Drizzle, auth, rate limit, upload, layout |

Nguồn sự thật về phạm vi: `docs/10_mvp_scope.md`. Về thiết kế: `docs/06_ai_design.md`, `docs/08_data_design.md`. Quy tắc cho AI agent: `AGENTS.md`. Nếu file này mâu thuẫn với các tài liệu trên, **dừng lại và báo integrator**, không tự chọn.

---

## 0. Quyết định đã chốt (không bàn lại)

| Chủ đề | Quyết định |
|---|---|
| Database | **Supabase Postgres** (đã đổi từ Neon). Chỉ dùng Postgres; **không** dùng Supabase Auth/Storage/Realtime |
| Driver / ORM | `postgres` (postgres-js) + `drizzle-orm`. Kết nối khởi tạo lười ở `src/lib/db/client.ts` |
| Quản lý gói | **npm** (repo có `package-lock.json`). Các tài liệu cũ ghi `pnpm` → đọc là `npm run …` |
| LLM | Gemini qua `@google/genai`, chỉ gọi từ `src/lib/ai/adapter.ts` |
| Phiên đăng nhập | Cookie ký (`jose`), một tài khoản analyst demo |
| Dữ liệu | **100% synthetic**: định danh tiền tố `DEMO`, domain `.example`, `is_synthetic = true` |
| Ngôn ngữ | Giao diện tiếng Việt; code, tên file, commit tiếng Anh |
| Chi phí | 0 đồng. Dịch vụ đòi thẻ tín dụng → dừng và hỏi |

---

## 1. Quyền sở hữu file (chống xung đột)

Mỗi file có **một chủ**. Chỉ chủ sửa; người khác cần sửa thì nhờ chủ hoặc tạo PR nhỏ có sự đồng ý của chủ.

| Đường dẫn | Chủ | Ghi chú |
|---|---|---|
| `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.mjs`, `next.config.ts`, `vitest.config.ts` | Integrator | **Coder không sửa.** Cần gói mới → nhắn integrator (mục 6) |
| `.env.example`, `.gitignore`, `README.md`, `docs/*` (trừ mục được giao), `development/*` | Integrator | 027 chỉ ghi mục "Kết quả spike" trong `docs/09_technical_stack.md` |
| `src/lib/ai/**` (adapter, prompts, schemas, extract, verify, compare, package) | **027** | |
| `src/tests/adapter*.test.ts`, `src/tests/schemas*.test.ts`, `src/tests/injection.test.ts` | **027** | |
| `src/lib/db/schema.ts`, `src/lib/db/client.ts`, `src/lib/db/queries/**`, `drizzle/**`, `scripts/seed.ts` | **046** | `client.ts` đã do integrator sửa; 046 chỉ đổi khi cần và báo trước |
| `src/lib/auth/**`, `src/lib/ratelimit.ts`, `src/lib/config/env.ts`, `src/lib/uploads/**`, `src/lib/http/**`, `src/lib/seed/**` | **046** | |
| `src/middleware.ts`, `src/app/api/auth/**`, `src/app/analyst/login/**` | **046** | |
| `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/app/error.tsx`, `src/app/not-found.tsx`, `src/app/loading.tsx`, `src/components/**` | **046** | |
| `scripts/db-verify.ts`, `scripts/ratelimit-check.ts`, `data/seed/**` | **046** | Ca seed vi phạm schema mới → 027 báo, 046 sửa |
| `scripts/spike-gemini.ts`, `scripts/ai-live-check.ts`, `data/samples/spike/**`, `src/lib/ai/llm-client.ts`, `cache.ts`, `quota.ts` | **027** | Spike chỉ là nhánh tạm; script có thể xóa sau khi ghi kết quả |
| `src/lib/matching/**`, `src/lib/sim/**`, `src/lib/eval/**`, `src/app/api/cases/**`, các trang `/report`, `/analyst` | Chưa giao | Giai đoạn 2. **Không đụng** trong giai đoạn 1 |

Hai người cùng cần sửa một file → dừng, hỏi integrator trước khi code.

---

## 2. Hợp đồng đã đóng băng (sửa = cần cả 3 người đồng ý)

### 2.1. Biến môi trường

Tám biến sau là toàn bộ cấu hình. Không thêm biến mới mà không báo integrator.

| Biến | Dùng cho | Ghi chú |
|---|---|---|
| `DATABASE_URL` | Supabase Postgres | Vercel: transaction pooler (cổng 6543). `db:push`: direct (5432) hoặc session pooler |
| `GEMINI_API_KEY` | Gemini | Server-only. Tuyệt đối không có tiền tố `NEXT_PUBLIC_` |
| `GEMINI_MODEL` | Tên model | **Không hardcode** trong code. Giá trị chốt sau spike (027) |
| `SESSION_SECRET` | Ký cookie | ≥ 32 ký tự |
| `ANALYST_DEMO_EMAIL` | Tài khoản demo | |
| `ANALYST_DEMO_PASSWORD` | Tài khoản demo | ≥ 8 ký tự |
| `RATE_LIMIT_PER_HOUR` | Giới hạn lượt gọi AI / IP / giờ | Số nguyên; mặc định 20 |
| `MAX_UPLOAD_BYTES` | Kích thước tối đa ảnh sau nén | Số nguyên; mặc định 2097152 (2 MB) |

> **Lệch cần xử lý (046-3):** `src/lib/config/env.ts`, `src/app/api/auth/login/route.ts` và `.env.example` hiện còn dùng `ANALYST_PASSWORD` và `NEXT_PUBLIC_*`. Chuẩn là bảng trên. 046 sửa `env.ts` + login route; integrator sửa `.env.example` và Vercel.

Quy tắc: `.env.local` không bao giờ vào git. Key trao đổi qua kênh riêng, không dán vào chat nhóm công khai, issue hay PR.

### 2.2. Adapter LLM (`src/lib/ai/adapter.ts`) — 027 sở hữu, 046 và giai đoạn 2 dùng

```ts
export interface GenerateStructuredOptions<T extends z.ZodTypeAny> {
  schema: T;
  system: string;                       // chỉ chứa chỉ thị của hệ thống
  input: string;                        // nội dung người dùng: LUÔN là dữ liệu không tin cậy
  images?: Array<{ mimeType: string; dataBase64: string }>;
  cacheKey?: string;                    // hash do caller tính; có thể bỏ qua
  timeoutMs?: number;
}

export type DegradedReason =
  | "no_api_key" | "timeout" | "quota" | "invalid_output" | "provider_error";

export type LLMResponse<T> =
  | { success: true;  data: T;    cached: boolean; degraded: false }
  | { success: false; data: null; error: string; reason: DegradedReason; degraded: true };

export function generateStructured<T extends z.ZodTypeAny>(
  options: GenerateStructuredOptions<T>
): Promise<LLMResponse<z.infer<T>>>;
```

Bất biến:

1. `generateStructured` **không bao giờ throw**. Mọi lỗi → `degraded: true`.
2. Đây là **điểm gọi LLM duy nhất**. Không import `@google/genai` ở nơi khác.
3. `input` và ảnh không bao giờ được nối vào `system`.
4. Không ghi toàn văn `input` vào log hay audit.
5. Thêm trường **tùy chọn** vào kết quả được phép (tương thích ngược). Đổi/xóa trường hiện có cần cả 3 đồng ý.

### 2.3. Schema dữ liệu AI (`src/lib/ai/schemas/`)

- `tactic-profile.ts` (`TacticProfileSchema`, `TacticProfile`) và `extraction.ts` (`CaseExtractionResultSchema`) là **hợp đồng dữ liệu** cho W5, W6, W7, W10, W12, W13.
- Trạng thái: **DRAFT** cho đến khi qua cổng đóng băng (mục 4). Sau khi đóng băng: gắn tag `contract/tactic-profile-v1` và hằng `TACTIC_PROFILE_SCHEMA_VERSION = "tactic-profile.v1"`.
- Sau đóng băng, sửa schema cần: PR gắn nhãn `contract-change`, có phê duyệt của **cả 2 người còn lại**, nâng version.
- `link-candidate.ts`, `package.ts`: **chưa** đóng băng; rà soát ở giai đoạn 2.

### 2.4. Truy cập DB

```ts
import { db } from "@/lib/db/client";        // proxy khởi tạo lười, dùng như bình thường
import { getDb } from "@/lib/db/client";     // hoặc gọi hàm trực tiếp
```

- Không tạo kết nối DB ở top-level module nào khác. Không rải SQL thô ngoài `src/lib/db/**` (trừ migration và `sql\`select 1\``).
- Tên bảng/cột theo `docs/08_data_design.md`. Đổi tên bảng/cột đã được tài liệu mô tả = đổi hợp đồng.
- Bảng `ai_cache` và `rate_limits` có cột đúng như `docs/08_data_design.md` mục 3. 027 dùng chúng qua adapter; 046 dùng `rate_limits` qua `checkRateLimit`.

### 2.5. Phiên đăng nhập (`src/lib/auth/session.ts`) — 046 sở hữu

```ts
export interface SessionData { role: "analyst" | "anonymous"; userId?: string }

export function getSession(): Promise<SessionData>;       // đọc + xác minh chữ ký cookie
export function setAnalystSession(): Promise<void>;       // đặt cookie ký, httpOnly, secure ở production
export function clearSession(): Promise<void>;
export function requireAnalyst(): Promise<SessionData>;   // ném lỗi/Response 401 nếu không phải analyst (046 định nghĩa dạng cụ thể, ghi trong PR)
```

Chữ ký hàm giữ nguyên để route giai đoạn 2 gọi được ngay.

### 2.6. Rate limit (`src/lib/ratelimit.ts`) — 046 sở hữu

```ts
export function hashIp(ip: string): string;              // băm có muối (SESSION_SECRET); không lưu IP thô
export function checkRateLimit(
  ipHash: string,
  maxCallsPerHour?: number                               // mặc định lấy RATE_LIMIT_PER_HOUR
): Promise<{ allowed: boolean; remaining: number; resetAt: Date }>;
```

Vượt hạn mức → route trả **HTTP 429** theo dạng lỗi ở mục 2.8.

### 2.7. Kiểm tra tệp tải lên (`src/lib/uploads/validate.ts`) — 046 sở hữu

```ts
export type UploadCheck =
  | { ok: true;  mimeType: "image/png" | "image/jpeg"; sizeBytes: number }
  | { ok: false; code: "bad_type" | "too_large" | "empty" | "mismatch"; message: string };

export function validateImageUpload(input: { declaredMime: string; bytes: Uint8Array }): UploadCheck;
```

Chỉ PNG/JPEG. Kiểm tra **magic bytes**, không tin `Content-Type` do client gửi. `message` bằng tiếng Việt, hiển thị được cho người dùng.

### 2.8. Dạng phản hồi lỗi của API

Mọi route trả lỗi theo một dạng duy nhất:

```json
{ "error": { "code": "rate_limited", "message": "Bạn đã vượt quá số lượt cho phép. Thử lại sau." } }
```

| HTTP | `code` | Khi nào |
|---|---|---|
| 400 | `invalid_input` | Zod validate thất bại |
| 401 | `unauthorized` | Chưa đăng nhập analyst |
| 413 / 415 | `too_large` / `bad_type` | Tệp quá lớn / sai loại |
| 429 | `rate_limited` | Vượt hạn mức |
| 503 | `degraded` / `db_unavailable` | AI hoặc DB không sẵn sàng |

Không trả stack trace, chuỗi kết nối, hay lỗi DB thô ra ngoài.

### 2.9. Component dùng chung

- `SyntheticBanner` (`src/components/common/SyntheticBanner.tsx`): xuất hiện trên **mọi** trang qua `layout.tsx`. Không bao giờ gỡ.
- `MaskedValue`, `StatusBadge`: giữ tên và props hiện có.

---

## 3. Việc integrator làm trước khi giao (điều kiện để hai coder không đụng `package.json`)

Integrator hoàn thành và merge vào `main` **trước** khi coder bắt đầu nhánh:

- [ ] Cài `jose` (ký cookie). Nếu 027 báo cần `zod-to-json-schema` hay gói khác sau spike → cài trên `main` rồi báo.
- [ ] Xác nhận `@google/genai` đúng phiên bản hiện hành (đã nâng lên 3.x).
- [ ] Các script đọc được `.env.local`: `db:seed`, `db:push`, `sim:variants`, `eval:run`, `gap:report` (ví dụ `tsx --env-file=.env.local …`; với `drizzle.config.ts` dùng `loadEnvConfig` của `@next/env` hoặc tương đương).
- [ ] Thêm sẵn các component shadcn/ui cần dùng (button, input, label, card, badge, table, dialog, tabs…) để 046 không cần thêm dependency.
- [ ] `.env.example` đúng 8 biến ở mục 2.1, placeholder Supabase.
- [ ] `AGENTS.md`/docs đã đổi Neon → Supabase (đã xong ở commit gần nhất).
- [ ] Tạo Supabase project và gửi `DATABASE_URL` cho **046** qua kênh riêng; gửi `GEMINI_API_KEY` + `GEMINI_MODEL` (tạm) cho **027**.
- [ ] Cấp quyền Write repo cho hai coder.
- [ ] Bật bảo vệ nhánh `main` (mục 1 của `MERGE_GUIDE.md`).

---

## 4. Cổng kết thúc giai đoạn 1

Chỉ sang giai đoạn 2 khi **đủ cả bốn** điều:

| # | Điều kiện | Người kiểm | Bằng chứng |
|---|---|---|---|
| 1 | URL công khai chạy; `/api/health` trả 200 và đọc được DB | Integrator | Link + ảnh chụp kết quả |
| 2 | Adapter gọi được Gemini thật; có test mock; kết quả spike ghi vào `docs/09_technical_stack.md` mục 6 | 027 làm, Integrator duyệt | PR, log chạy thật (đã che key), mục spike đã điền |
| 3 | Schema Tactic Profile + extraction **đóng băng**: cả 3 người rà soát xong | Cả 3 | PR có 2 phê duyệt + comment của integrator; tag `contract/tactic-profile-v1` |
| 4 | Auth, rate limit, seed chạy được; `typecheck` / `lint` / `test` / `build` xanh trên `main` | 046 làm, Integrator duyệt | Log lệnh; seed chạy trên Supabase |

Mốc: schema Tactic Profile phải chốt **trước 24/11 cuối ngày** (xem `docs/10_mvp_scope.md` mục 6) vì W5, W7, W12 phụ thuộc.

---

## 5. Quy tắc code bắt buộc (rút gọn từ `AGENTS.md`)

1. TypeScript `strict`. **Không `any`** (dùng `unknown` rồi thu hẹp). `@ts-ignore` phải có chú thích lý do.
2. Zod ở mọi ranh giới: đầu vào API, đầu ra LLM, biến môi trường.
3. Không để LLM làm thứ code xác định làm được. Không dùng điểm "confidence" tự khai của LLM; dùng mức `high|medium|low`.
4. Route handler mỏng: validate → gọi `lib/*` → trả JSON. UI không chứa logic nghiệp vụ.
5. Không `console.log` gỡ lỗi, không `TODO` ẩn, không key/dữ liệu thật trong commit.
6. Hàm thuần có unit test (Vitest). Mỗi PR chạy `npm run typecheck && npm run lint && npm run test` — **xanh mới mở PR**. Cảnh báo `no-unused-vars` trong file stub của người khác thì không sửa; trong file **bạn** sở hữu thì phải xóa hết.
7. Không mở rộng phạm vi. Chỉ làm việc có trong task của bạn. P1/P2 không làm.
8. Không tuyên bố quá mức: không ghi "đã xác minh" cho thứ chưa xác minh; mẫu tự viết gắn nhãn `illustrative`.

## 6. Cần gói mới, hoặc cần đổi hợp đồng — làm thế nào

- **Cần gói mới:** nhắn integrator: *tên gói, lý do, phương án không cần gói, ảnh hưởng bundle*. Integrator cài trên `main`, merge, rồi báo; bạn rebase nhánh.
- **Cần đổi hợp đồng ở mục 2:** mở PR riêng, gắn nhãn `contract-change`, mô tả *đổi gì, vì sao, ai bị ảnh hưởng*. Cần **cả 3** đồng ý trên PR. Không gộp thay đổi hợp đồng vào PR tính năng.
- **Phát hiện tài liệu mâu thuẫn nhau:** nêu trong PR/nhắn nhóm, không tự chọn.

## 7. Báo cáo hằng ngày (≤ 15 phút, theo `docs/10_mvp_scope.md`)

Mỗi người gửi vào kênh nhóm: **xong gì / đang vướng gì / cần ai quyết gì**. Việc xong = PR đã mở, không phải "code xong trên máy".
