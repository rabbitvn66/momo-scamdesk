# TASK 046 — Coder B: Nền dữ liệu + UI (giai đoạn 1)

> Người nhận: **Coder 046**. Đọc trước: `development/CONTRACT.md`, `AGENTS.md`, `docs/07_system_architecture.md`, `docs/08_data_design.md`, `docs/10_mvp_scope.md`, `docs/11_acceptance_criteria.md` và `docs/12_source_code_audit.md` (đặc biệt các phát hiện về Auth, DB schema, rate limit và seed).
> Người duyệt và merge: **Integrator**.

## Tổng quan

| Mã | Việc | Ứng với | Ước tính | Nhánh | Phụ thuộc |
|---|---|---|---|---|---|
| **046-1** | Layout gốc + `SyntheticBanner` + trang lỗi | UI nền | ~1 giờ | `feat/046-1-layout-banner` | Không |
| **046-2** | Đối chiếu/hoàn thiện schema Drizzle hiện có, index, CHECK, RLS, migration | W2 (phần 1) | ~2 giờ | `feat/046-2-drizzle-schema` | Không (chỉ `db:push` cần DB) |
| **046-3** | Auth analyst demo: cookie ký, đăng nhập/đăng xuất, bảo vệ `/analyst`, `env.ts` | W3 (phần 1) | ~1,5 giờ | `feat/046-3-auth` | `jose` đã cài (integrator) |
| **046-4** | Rate limit lưu DB + kiểm tra loại/kích thước tệp + helper lỗi HTTP | W3 (phần 2) | ~1,5 giờ | `feat/046-4-ratelimit-upload` | 046-2 đã merge (bảng `rate_limits`), 046-3 (login) |
| **046-5** | Script seed synthetic + script kiểm tra DB | W2 (phần 2) | ~1,5 giờ | `feat/046-5-seed` | 046-2 đã `db:push` lên Supabase |

**Thứ tự gợi ý sau audit 26/11:** 046-2 chỉ rà soát/hoàn thiện schema và xác nhận không thêm bảng ngoài scope → 046-3 Auth → 046-5 seed (sau khi schema đã được integrator duyệt/push) → 046-4 rate limit + upload. 046-1 layout có thể làm song song nếu không làm chậm các blocker P0. Mở PR **ngay khi một việc xong**, đừng gom. Ưu tiên Phase 1 (Foundation/Auth/Seed) trước; không tự chuyển sang AI/API/frontend của phase sau khi chưa được xác nhận.

Quy ước chung: mỗi việc **một nhánh** từ `main` mới nhất, PR về `main`, **không tự merge**. Không sửa `package.json` / lockfile. Xem `development/MERGE_GUIDE.md`.

### Thiết lập

```bash
git clone https://github.com/rabbitvn66/momo-scamdesk.git && cd momo-scamdesk
npm install
cp .env.example .env.local   # DATABASE_URL, SESSION_SECRET, ANALYST_DEMO_EMAIL/PASSWORD do integrator gửi riêng
npm run typecheck && npm run lint && npm run test   # xanh trước khi bắt đầu
```

> **Quy tắc DB dùng chung:** cả nhóm dùng **một** Supabase project. Chỉ chạy `npm run db:push` lên DB chung **sau khi integrator nói "push đi"** (thường là khi PR schema đã được duyệt). Dữ liệu ở giai đoạn này đều là synthetic, nhưng đẩy lên khi chưa duyệt có thể làm lệch cấu trúc của người khác. Dùng **direct connection** (cổng 5432) hoặc session pooler cho `db:push`; ứng dụng chạy dùng transaction pooler (6543).

---

## 046-1 — Layout gốc + `SyntheticBanner`

### Mục tiêu

Khung giao diện dùng cho mọi trang, luôn hiển thị nhãn dữ liệu synthetic (quy tắc bất biến số 3 của `AGENTS.md`, tiêu chí `docs/11` mục 7).

### File bạn sở hữu

`src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/components/**`, và mới: `src/app/error.tsx`, `src/app/not-found.tsx`, `src/app/loading.tsx`.

### Hiện trạng

`layout.tsx` đã được integrator sửa lỗi lint (dùng `next/link`, `&ldquo;/&rdquo;`) và có header + banner + footer. `SyntheticBanner` đã có nội dung. Việc của bạn là **hoàn thiện, không viết lại từ đầu**.

### Việc phải làm

1. **Rà soát banner.** `SyntheticBanner` phải hiện ở **mọi** trang (qua `layout.tsx`), không thể đóng/ẩn, đọc được trên điện thoại (xuống dòng gọn, không tràn ngang), tương phản đủ. Có `role="note"` hoặc tương đương để trợ năng. Nội dung tiếng Việt, nêu rõ: dữ liệu giả lập, định danh `DEMO`/`.example`.
2. **Điều hướng.** Mục "Luyện tập (P1)" dẫn tới trang chưa làm → **gỡ khỏi thanh điều hướng** (thêm lại nếu P1 được làm). Tương tự thẻ "3. Phòng luyện tập" ở `src/app/page.tsx`: ẩn/gỡ. Giữ "Báo cáo" và "Analyst Workspace". Làm nổi mục đang chọn nếu dễ (`usePathname` trong một client component nhỏ; giữ `layout.tsx` là server component).
3. **Trang lỗi tiếng Việt, không lộ chi tiết nội bộ:**
   - `error.tsx` (client component, có nút "Thử lại"): "Có lỗi xảy ra. Vui lòng thử lại." — **không** hiển thị `error.message`/stack.
   - `not-found.tsx`: thông báo + link về trang chủ.
   - `loading.tsx`: khung chờ đơn giản.
   - Thông báo riêng cho tình huống "cơ sở dữ liệu tạm thời không sẵn sàng" (dùng lại ở giai đoạn 2).
4. **Responsive:** kiểm tra ở rộng 360px, 768px, 1280px. Thanh điều hướng không vỡ.
5. **Màu/token:** dùng biến sẵn có trong `globals.css`/`tailwind.config.ts` (`primary`…). Không thêm dependency, không thêm font tải ngoài (giữ chi phí và độ trễ).
6. Metadata `lang="vi"`, `title`, `description` giữ đúng.

### Test / kiểm tra

- `npm run typecheck && npm run lint && npm run build` xanh.
- Kiểm tra tay 3 kích thước màn hình; đính **ảnh chụp** vào PR (mobile + desktop).
- Nếu muốn, một test Vitest thuần (không DOM) cho hàm tiện ích bạn thêm; không bắt buộc.

### Xong khi

- [ ] Banner hiển thị trên `/`, `/report`, `/analyst`, trang 404, trang lỗi.
- [ ] Không còn liên kết tới trang P1 trong header và trang chủ.
- [ ] Không còn cảnh báo lint trong file bạn sở hữu.
- [ ] Trang lỗi không lộ stack/chi tiết kết nối.
- [ ] Ảnh chụp mobile + desktop trong PR.

---

## 046-2 — Schema Drizzle các bảng lõi (W2, phần 1)

### Mục tiêu

`src/lib/db/schema.ts` khớp **đầy đủ** `docs/08_data_design.md` mục 3, có index, ràng buộc, và bảo mật đúng cho Supabase; `npm run db:push` tạo được bảng trên Supabase.

### File bạn sở hữu

`src/lib/db/schema.ts`, `src/lib/db/queries/**` (chỉ khi cần cho khớp schema), `drizzle/**`, `drizzle.config.ts`, mới: `scripts/db-verify.ts`, `src/tests/schema.test.ts`.

### Hiện trạng và khoảng trống đã phát hiện (đối chiếu audit 26/11/2026)

Audit xác nhận `src/lib/db/schema.ts` hiện có **12 bảng**: `cases`, `case_files`, `entities`, `evidence_refs`, `case_links`, `owner_action_packages`, `audit_events`, `ai_cache`, `rate_limits`, `sim_campaigns`, `sim_variants`, `eval_pairs`. Không được mô tả scaffold là 14 bảng.

Trong phạm vi MVP hiện tại:
- **Không thêm `eval_runs`** cho task này. W13 xuất kết quả ra `reports/eval-results.json`; lưu lịch sử evaluation vào DB là thay đổi riêng, chỉ thực hiện khi có quyết định và cập nhật contract.
- **Không thêm `practice_sessions`** (P1). W14 practice-lite có thể giữ trạng thái trong client cho một buổi giới hạn lượt; persistence không bắt buộc.
- Không tạo bảng mới hoặc đổi tên/cột hợp đồng chỉ để làm test pass.

Rà soát và xử lý các điểm sau dựa trên `docs/08_data_design.md` và source thực tế:

| # | Khoảng trống cần xác minh | Việc cần làm |
|---|---|---|
| 1 | Index `entities (type, value_normalized)` | Kiểm tra đã tồn tại đúng chưa; bổ sung nếu thiếu — phục vụ khớp định danh chính xác |
| 2 | `UNIQUE (LEAST(case_a, case_b), GREATEST(case_a, case_b))` trên `case_links` | Kiểm tra đã tồn tại; nếu thiếu, thêm migration SQL nếu Drizzle không biểu diễn được index biểu thức |
| 3 | Ràng buộc `case_a <> case_b` | Kiểm tra và thêm `CHECK` nếu thiếu |
| 4 | Các `CHECK (... IN (...))` trong tài liệu | Quyết định **D-B1** bên dưới; chỉ bổ sung ràng buộc tương thích dữ liệu hiện có |
| 5 | `updated_at` không tự cập nhật | Kiểm tra; dùng `$onUpdate(() => new Date())` hoặc ghi rõ cập nhật ở tầng query |
| 6 | Các cột JSONB | Giữ `jsonb` thuần trong giai đoạn này. **Không** import kiểu từ `src/lib/ai/schemas/*` khi schema AI chưa đóng băng |
| 7 | `evidence_refs.file_id`, khóa ngoại và `onDelete` | Đối chiếu từng bảng với `docs/08`; tránh bản ghi mồ côi và chỉ dùng `cascade` đúng quan hệ đã chốt |
| 8 | RLS | Kiểm tra RLS bật cho tất cả bảng; không tạo policy mở cho `anon`/`authenticated` |

**D-B1. Ràng buộc `CHECK` cho enum.** `AGENTS.md` mục 7 quy định trạng thái liên kết chỉ có 4 giá trị. Đề xuất thêm `CHECK` ở DB cho: `cases.status`, `case_links.status`, `owner_action_packages.status`, `evidence_refs.provenance`, `entities.type`. Quyết định có làm không (chi phí thấp, giá trị cao) và ghi lý do.

### Bảo mật Supabase — **bắt buộc**

Mọi bảng trong schema `public` của Supabase có thể bị truy cập qua **Data API** (PostgREST) nếu không bật RLS. Ứng dụng của ta **không** dùng Data API (chỉ kết nối Postgres trực tiếp bằng role có quyền cao), nên:

- Bật **Row Level Security** cho **tất cả** bảng, **không** tạo policy nào cho `anon`/`authenticated` → Data API không đọc/ghi được gì.
  - Dùng `.enableRLS()` nếu phiên bản `drizzle-orm` đã cài hỗ trợ; nếu không, thêm câu `ALTER TABLE … ENABLE ROW LEVEL SECURITY` vào SQL migration.
- Bảng `case_files` chứa ảnh (`bytea`), `audit_events` chứa nhật ký: đặc biệt không được để mở.
- Báo integrator xem xét tắt Data API trong cài đặt Supabase (việc của integrator, không phải của bạn).
- Xác nhận ứng dụng vẫn đọc/ghi bình thường qua `DATABASE_URL` sau khi bật RLS (role kết nối của Supabase vượt qua RLS; kiểm tra thật bằng `/api/health` và `db-verify`).

### Việc phải làm

1. Đối chiếu từng bảng trong `schema.ts` với `docs/08` mục 3 (tên bảng, tên cột, kiểu, `NOT NULL`, mặc định, khóa ngoại). Lập bảng lệch trong PR.
2. Sửa theo bảng khoảng trống ở trên.
3. `npx drizzle-kit generate` → commit SQL sinh ra trong `drizzle/` (làm hồ sơ để rà soát). Xác nhận SQL đúng kỳ vọng (index, CHECK, RLS).
4. `scripts/db-verify.ts`: kết nối DB, liệt kê bảng hiện có, so với danh sách bảng kỳ vọng; kiểm tra các index quan trọng và RLS bật; in **PASS/FAIL** từng mục, thoát mã ≠ 0 nếu lỗi. (Thêm vào lệnh chạy bằng `npx tsx --env-file=.env.local scripts/db-verify.ts`; integrator có thể thêm alias `npm run db:verify` sau.)
5. Xin integrator "push đi" → chạy `db:push` bằng direct connection → chạy `db-verify` → đính kết quả vào PR.
6. Xác nhận `npm run dev` + `/api/health` vẫn trả 200 `connected`.

### Test (không cần DB) — `src/tests/schema.test.ts`

Dùng `getTableName` / `getTableColumns` của `drizzle-orm`:
- Tập tên bảng export **đúng bằng 12 bảng hiện có trong MVP**: `cases`, `case_files`, `entities`, `evidence_refs`, `case_links`, `owner_action_packages`, `audit_events`, `ai_cache`, `rate_limits`, `sim_campaigns`, `sim_variants`, `eval_pairs`. Không thêm `eval_runs` hoặc `practice_sessions` trong task này.
- Các cột bắt buộc có mặt cho từng bảng quan trọng (ít nhất: `cases`, `entities`, `case_links`, `rate_limits`, `ai_cache`).
- `cases.is_synthetic` mặc định `true`, `NOT NULL`.
- Khóa chính của `rate_limits` là cặp `(key, window_start)`.

### Xong khi

- [ ] 12 bảng hiện có được đối chiếu với phần schema MVP trong `docs/08`; mọi sai lệch được giải thích trong PR; không thêm `eval_runs`/`practice_sessions`.
- [ ] Đủ index, `CHECK`, RLS bật cho **mọi** bảng; có SQL trong `drizzle/`.
- [ ] `db:push` chạy thành công lên Supabase; `db-verify` PASS toàn bộ (đính kết quả).
- [ ] `/api/health` vẫn 200 sau khi push.
- [ ] `typecheck` / `lint` / `test` xanh; test schema ở trên có mặt.
- [ ] Không import từ `src/lib/ai/schemas/*` trong schema DB.

---

## 046-3 — Auth analyst demo (W3, phần 1)

### Mục tiêu

`/analyst` yêu cầu đăng nhập thật bằng cookie **có chữ ký**; reporter ẩn danh dùng được `/report` không cần đăng nhập. Chữ ký hàm theo `CONTRACT.md` mục 2.5.

### File bạn sở hữu

`src/lib/auth/session.ts`, mới: `src/lib/auth/token.ts`, `src/lib/auth/credentials.ts`, `src/middleware.ts`; `src/lib/config/env.ts`; `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts`; `src/app/analyst/login/page.tsx`; test `src/tests/auth.test.ts`.

### Hiện trạng và lỗ hổng phải sửa

- `session.ts` hiện coi **bất kỳ** cookie nào bắt đầu bằng `valid_analyst_` là analyst hợp lệ, và đặt giá trị cookie **cố định**. Bất kỳ ai tự đặt cookie đó đều vào được → **không an toàn, phải thay hoàn toàn**.
- `login/route.ts` có **mật khẩu mặc định cứng trong code** (`demo_analyst_password_2026`) và so sánh bằng `===`. Phải bỏ mặc định, so sánh thời gian hằng.
- `env.ts` gọi `getEnv()` ngay khi import (`export const env = getEnv()`) → làm build phụ thuộc biến môi trường; và khi cấu hình sai thì **nuốt lỗi** rồi trả `process.env`. Phải sửa.
- Tên biến lệch hợp đồng (`ANALYST_PASSWORD`, `NEXT_PUBLIC_*`).
- Trang đăng nhập chỉ là khung tĩnh, chưa gửi gì.

### Việc phải làm

**A. Token ký (`token.ts`, hàm thuần, dễ test)**
- Dùng `jose` (`SignJWT` / `jwtVerify`), thuật toán **HS256**, khóa từ `SESSION_SECRET`, hết hạn 8 giờ.
- `signSession(payload, secret, now?)`, `verifySessionToken(token, secret, now?)` → `SessionData | null`. Chỉ chấp nhận HS256 (từ chối `alg: none` và thuật toán khác). Token sai/hết hạn/sai khóa/rỗng → `null`, **không throw**.
- Payload tối thiểu: `role`, `userId`, `iat`, `exp`. Không nhét dữ liệu nhạy cảm.

**B. Session (`session.ts`)**
- `getSession()` đọc cookie, `verifySessionToken`, trả `{ role: "analyst", userId }` hoặc `{ role: "anonymous" }`.
- `setAnalystSession()` đặt cookie `httpOnly`, `sameSite: "lax"`, `secure` ở production, `path: "/"`, `maxAge` 8 giờ, giá trị là token ký.
- `clearSession()` xóa cookie. `requireAnalyst()` theo hợp đồng (nêu dạng trả lỗi cụ thể trong PR).

**C. Kiểm tra thông tin đăng nhập (`credentials.ts`)**
- `verifyCredentials(email, password, env)`: so sánh với `ANALYST_DEMO_EMAIL` / `ANALYST_DEMO_PASSWORD` bằng so sánh **thời gian hằng** (`crypto.timingSafeEqual` trên băm cùng độ dài). Không so sánh bằng `===`. Không báo cho người dùng biết sai email hay sai mật khẩu (thông báo chung).

**D. `env.ts`**
- Schema Zod đúng 8 biến ở `CONTRACT.md` 2.1. `RATE_LIMIT_PER_HOUR` và `MAX_UPLOAD_BYTES` là số (`coerce`) có mặc định (20 và 2097152). `GEMINI_API_KEY` và `GEMINI_MODEL` **tùy chọn** (thiếu key thì ứng dụng vẫn chạy, adapter trả `degraded`).
- Bỏ `NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_IS_DEMO` nếu không có chỗ nào dùng (`grep` để chắc). Báo integrator để cập nhật `.env.example`; file `.env.example`, package files và Vercel env thuộc Integrator.
- Xuất hàm `getEnv()` có **ghi nhớ** (memoize), **gọi lúc chạy** trong handler; **bỏ** `export const env = getEnv()` ở top-level. Cấu hình không hợp lệ → ném lỗi rõ ràng (tên biến thiếu, không in giá trị).

**E. Đăng nhập / đăng xuất**
- `POST /api/auth/login`: body `{ email, password }` kiểm bằng Zod → `verifyCredentials` → `setAnalystSession`. Sai → HTTP 401 theo dạng lỗi `CONTRACT.md` 2.8 (`unauthorized`). Thiếu cấu hình → 503, không lộ tên biến. **Bỏ mật khẩu mặc định.**
- `POST /api/auth/logout`: xóa cookie.
- Giới hạn số lần đăng nhập thử gắn vào ở 046-4.
- `analyst/login/page.tsx`: form hoạt động (client component): email + mật khẩu, trạng thái đang gửi, thông báo lỗi tiếng Việt, chuyển tới `/analyst` khi thành công. Nút Đăng xuất trong layout/khu analyst.

**F. Bảo vệ `/analyst/**`**
- `src/middleware.ts` với `matcher` cho `/analyst/:path*`, **loại trừ** `/analyst/login`: chưa đăng nhập → chuyển hướng `/analyst/login`. Middleware chạy ở Edge, chỉ kiểm tra chữ ký token (không truy DB).
- **Phòng thủ nhiều lớp:** không dựa chỉ vào middleware. Các route `GET/POST` dành cho analyst vẫn gọi `getSession()`/`requireAnalyst()` (giai đoạn 2 sẽ dùng).

### Test (`src/tests/auth.test.ts`, không cần mạng/DB)

- Token hợp lệ → `analyst`. Token bị sửa 1 ký tự → `null`. Token hết hạn (tiêm `now`) → `null`. Token ký bằng khóa khác → `null`. Token `alg: none` → `null`. Chuỗi rỗng/rác → `null`.
- `verifyCredentials`: đúng cặp → true; sai email, sai mật khẩu, rỗng → false; độ dài khác nhau không gây lỗi.
- `getEnv()`: thiếu `SESSION_SECRET` hoặc < 32 ký tự → ném lỗi; thiếu `GEMINI_API_KEY` → **không** lỗi; giá trị mặc định đúng.

### Kiểm tra tay (đính kết quả vào PR)

1. Chưa đăng nhập, mở `/analyst` → chuyển sang `/analyst/login`.
2. Tự đặt cookie giả `scamdesk_analyst_session=valid_analyst_x` bằng DevTools → **vẫn bị từ chối**.
3. Đăng nhập đúng → vào được `/analyst`; đăng xuất → bị chặn lại.
4. Cookie hiển thị đúng cờ `HttpOnly`, `SameSite=Lax`.

### Xong khi

- [ ] Cookie giả không qua được; token ký + hết hạn hoạt động; test trên xanh.
- [ ] Không còn mật khẩu mặc định trong code; so sánh thời gian hằng.
- [ ] `/analyst` yêu cầu đăng nhập; `/report` không yêu cầu.
- [ ] `env.ts` không còn khởi tạo ở top-level; build không cần biến môi trường để qua (`npm run build` xanh khi **không** có `.env.local`).
- [ ] Không có key/mật khẩu thật trong commit; lệnh `grep -rn "demo_analyst_password" src` rỗng.

---

## 046-4 — Rate limit lưu DB + kiểm tra tệp + helper lỗi HTTP (W3, phần 2)

### Mục tiêu

Vượt hạn mức → HTTP 429 rõ ràng; tệp sai loại/quá lớn bị từ chối. Cả hai là **thư viện** để các route giai đoạn 2 gọi; riêng đăng nhập được gắn ngay. Chữ ký theo `CONTRACT.md` mục 2.6–2.8.

### File bạn sở hữu

`src/lib/ratelimit.ts`, mới: `src/lib/uploads/validate.ts`, `src/lib/http/errors.ts`, `src/lib/http/client-ip.ts`; test `src/tests/ratelimit.test.ts`, `src/tests/uploads.test.ts`, `src/tests/http-errors.test.ts`; script `scripts/ratelimit-check.ts`.

### Hiện trạng

`checkRateLimit` là **stub luôn cho phép** (còn `TODO`), tính đầu giờ theo múi giờ máy chủ. Cần cài thật.

### Việc phải làm

**A. Rate limit (`ratelimit.ts`)**
- **Nguyên tử trong một câu SQL:** `INSERT … ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1 RETURNING count`. Không đọc-rồi-ghi (hai request đồng thời sẽ vượt hạn mức). Lấy đầu giờ bằng `date_trunc('hour', now())` **theo UTC phía DB**, không dùng giờ của máy chủ ứng dụng.
- `allowed = count <= max`; `remaining = max(0, max - count)`; `resetAt = window_start + 1 giờ`.
- Giá trị `max` mặc định lấy từ `getEnv().RATE_LIMIT_PER_HOUR`.
- **Phạm vi:** khóa gồm tiền tố phạm vi, ví dụ `ai:<ipHash>`, `login:<ipHash>` (helper `rateLimitKey(scope, ipHash)`), để đăng nhập và gọi AI không dùng chung hạn mức. Chữ ký `checkRateLimit(ipHash, max?)` giữ nguyên: truyền khóa đã có tiền tố vào tham số đầu.
- `hashIp(ip)`: băm SHA-256 có **muối** (từ `SESSION_SECRET`), cắt ngắn; **không lưu IP thô**.
- Dọn dữ liệu cũ **khi truy cập** (không cron): thỉnh thoảng xóa dòng `window_start` cũ hơn 24 giờ (ví dụ ngẫu nhiên ~2% số lần gọi, hoặc mỗi lần nếu rẻ). Ghi lựa chọn trong PR.
- **Lỗi DB:** `checkRateLimit` **ném lỗi** (không nuốt, không mặc định cho qua); caller trả 503 `db_unavailable`.
- Thiết kế tiêm phụ thuộc: `createRateLimiter({ store, now })` với `RateLimitStore` (bản bộ nhớ cho test, bản DB mặc định) để test không cần DB.

**B. Lấy IP (`client-ip.ts`)**
- `getClientIp(req)`: phần tử đầu của `x-forwarded-for` (trên Vercel do nền tảng gắn), dự phòng `x-real-ip`; không có → hằng `"unknown"` (cùng một nhóm, nghiêm ngặt). Ghi chú giới hạn trong comment (header có thể giả khi chạy ngoài Vercel).

**C. Helper lỗi HTTP (`errors.ts`)**
- `errorResponse(code, message, status, headers?)` trả JSON đúng `CONTRACT.md` 2.8. Thêm `Retry-After` (giây) cho 429.
- `enforceRateLimit(req, scope, max?)` → `Response | null`: `null` nếu được phép; `Response` 429 nếu vượt; 503 nếu DB lỗi. Thông báo tiếng Việt, không lộ chi tiết nội bộ.

**D. Kiểm tra tệp (`uploads/validate.ts`)**
- `validateImageUpload({ declaredMime, bytes })` theo `CONTRACT.md` 2.7. Chỉ PNG/JPEG. Kiểm tra **magic bytes** (PNG: `89 50 4E 47 0D 0A 1A 0A`; JPEG: `FF D8 FF`).
- Mã lỗi: `empty` (0 byte), `bad_type` (không phải PNG/JPEG — gồm GIF, WebP, SVG, PDF), `too_large` (> `MAX_UPLOAD_BYTES`), `mismatch` (nội dung PNG nhưng khai báo JPEG và ngược lại, hoặc khai báo kiểu khác với nội dung).
- `message` tiếng Việt, dùng được trực tiếp trên UI.
- Hàm bọc `validateImageFile(file: File)` cho route (đọc `arrayBuffer`).
- Giới hạn kích thước lấy từ `getEnv().MAX_UPLOAD_BYTES`; không hardcode.

**E. Gắn vào đăng nhập**
- `POST /api/auth/login`: trước khi kiểm tra mật khẩu, gọi `enforceRateLimit(req, "login", 10)` (10 lần/giờ/IP; chốt trong PR). Vượt → 429.

### Test (không cần DB)

`ratelimit.test.ts` (dùng store bộ nhớ + `now` giả):
- Cho phép đúng `max` lần, lần `max+1` bị từ chối; `remaining` giảm đúng.
- Sang giờ mới → đếm lại từ đầu.
- Hai khóa/phạm vi khác nhau độc lập (`login:` vs `ai:`).
- `hashIp` ổn định cùng đầu vào, khác nhau với IP khác, không chứa IP thô.
- Store ném lỗi → `checkRateLimit` ném lỗi.

`uploads.test.ts`: PNG hợp lệ ✔, JPEG hợp lệ ✔, GIF/WebP/SVG/PDF → `bad_type`, rỗng → `empty`, đúng bằng giới hạn ✔, giới hạn+1 → `too_large`, PNG khai báo JPEG → `mismatch`, `Content-Type: text/plain` nhưng byte là PNG → `mismatch`.

`http-errors.test.ts`: dạng JSON đúng hợp đồng; 429 có `Retry-After`.

### Kiểm tra với DB thật (đính kết quả vào PR)

`scripts/ratelimit-check.ts`: gọi `checkRateLimit` liên tiếp `max+1` lần với khóa thử, in `allowed` từng lần, rồi **xóa dòng thử** để không để rác. Và thử bắn nhiều lần `POST /api/auth/login` sai mật khẩu → lần vượt nhận **HTTP 429** với `Retry-After`.

### Xong khi

- [ ] Vượt hạn mức → 429 (đã chứng minh ở đăng nhập); `Retry-After` có mặt.
- [ ] Tệp sai loại/quá lớn/giả loại bị từ chối với mã và thông báo tiếng Việt.
- [ ] Rate limit nguyên tử (một câu SQL), không dựa bộ nhớ tiến trình, không lưu IP thô.
- [ ] Không còn `TODO`, biến chưa dùng, `console.log` trong file bạn sở hữu (hiện có cảnh báo trong `ratelimit.ts`).
- [ ] `typecheck` / `lint` / `test` xanh.

---

## 046-5 — Seed synthetic + kiểm tra DB (W2, phần 2)

### Mục tiêu

`npm run db:seed` nạp được các ca nền synthetic lên Supabase, **chạy lại nhiều lần không lỗi, không nhân đôi**, và **từ chối** mọi định danh trông như thật.

### File bạn sở hữu

`scripts/seed.ts`, `data/seed/**`, mới: `src/lib/seed/synthetic-check.ts`, `src/tests/seed.test.ts`.

### Hiện trạng

`seed.ts` chỉ in thông báo (`runSeed` chưa chèn gì). `data/seed/cases.seed.json` có **2 ca** (`police_impersonation`, `investment_or_job`), định danh nhúng trong từng ca (`type`, `value_normalized`, `value_masked`, `bank`), `evidence` trong `tactic_profile` còn rỗng. `recipients.json` có 2 mục (dùng cho gói đề nghị ở giai đoạn 2).

> Mở rộng bộ ca nền (để điểm "độ hiếm" ở W7 có ý nghĩa) thuộc **W12/W13, giai đoạn sau**. Việc của bạn là **bộ khung chạy được** với dữ liệu hiện có và cho phép thêm ca mới chỉ bằng cách sửa JSON.

### Việc phải làm

1. **Kiểm tra tính synthetic (`synthetic-check.ts`, hàm thuần):** nhận một ca seed, trả danh sách vi phạm. Quy tắc:
   - `is_synthetic === true` và `source === "seed"`.
   - Mỗi định danh: `account`/`phone` phải bắt đầu bằng `DEMO-`; `domain`/`url` phải kết thúc bằng `.example` (hoặc host `.example`).
   - Không chứa chuỗi giống số điện thoại/tài khoản thật (chuỗi 9–16 chữ số liên tục không có tiền tố `DEMO`) trong `raw_text`/`summary`.
   - Có vi phạm → **seed dừng**, in lý do, không ghi gì vào DB.
2. **`runSeed()`** (trong một **transaction**):
   - Đọc `cases.seed.json`; kiểm tra bằng Zod ở ranh giới.
   - Chèn `cases` (dùng đúng `id` trong JSON, `source: "seed"`, `is_synthetic: true`), `entities` (kèm `value_normalized`, `value_masked` từ JSON), `evidence_refs` nếu JSON có.
   - **Idempotent:** chèn bằng `onConflictDoNothing` trên khóa `id` (hoặc upsert). Chạy hai lần liên tiếp phải cho cùng số bản ghi.
   - Cờ `--reset`: xóa **chỉ** các ca `source = 'seed'` (và bản ghi liên quan) rồi nạp lại. **Không bao giờ xóa** ca do reporter/simulator tạo.
   - Ghi một `audit_events` (`actor: "system"`, `action: "seed_database"`, `detail`: **chỉ số lượng**, không chép nội dung).
   - `recipients.json`: chỉ **kiểm tra đọc/parse được** (không có bảng tương ứng); gói đề nghị dùng nó ở giai đoạn 2. Không tạo bảng mới.
3. **Kết nối:** dùng `getDb()` từ `src/lib/db/client.ts`; script phải đóng kết nối khi xong để tiến trình thoát. Biến môi trường nạp bằng `--env-file=.env.local` (integrator xử lý `package.json`; trong lúc chờ chạy `npx tsx --env-file=.env.local scripts/seed.ts`).
4. **Kiểm tra DB (`db-verify.ts`, từ 046-2):** mở rộng thêm: số ca seed, mọi bản ghi `is_synthetic = true`, số entity, không có ca seed mồ côi.
5. In tóm tắt rõ ràng: đã chèn X ca, Y entity, bỏ qua Z (đã có).

### Test (`seed.test.ts`, không cần DB)

- `synthetic-check`: ca seed hiện có → **0 vi phạm**.
- Ca có `account` không tiền tố `DEMO` → vi phạm; domain `.com` → vi phạm; `is_synthetic: false` → vi phạm; chuỗi 10 chữ số trần trong `raw_text` → vi phạm.
- File `cases.seed.json` thật qua Zod ở ranh giới.
- Mọi `tactic_profile` trong seed qua `TacticProfileSchema` **sau khi 027-1 được merge** (nếu 027 báo ca nào vi phạm, **bạn** sửa dữ liệu seed theo thống nhất với 027; 027 không tự sửa).

### Kiểm tra với DB thật (đính kết quả vào PR)

```bash
npx tsx --env-file=.env.local scripts/seed.ts            # lần 1: chèn
npx tsx --env-file=.env.local scripts/seed.ts            # lần 2: bỏ qua, không nhân đôi
npx tsx --env-file=.env.local scripts/db-verify.ts       # PASS
```

Và trong Supabase **Table Editor**: ca có `is_synthetic = true`, `source = seed`.

### Xong khi

- [ ] `db:seed` chạy được trên Supabase; chạy lại không nhân đôi; `--reset` chỉ xóa ca `seed`.
- [ ] Ca có định danh "thật" bị từ chối **trước** khi ghi DB (có test).
- [ ] `is_synthetic = true` ở **mọi** bản ghi seed.
- [ ] Có audit event `seed_database` (chỉ số lượng).
- [ ] Script thoát sạch (không treo kết nối).
- [ ] `typecheck` / `lint` / `test` xanh; không còn cảnh báo trong `seed.ts`.

---

## Việc **không** thuộc phần của bạn (đừng làm)

- Cài thêm gói, sửa `package.json`, đổi cấu hình lint/TS, sửa `.env.example` (Integrator; báo nếu cần).
- Schema Zod AI, adapter Gemini, spike (Coder 027).
- Các route `/api/cases/**`, trang `/report`, `/analyst` (nội dung), matching, simulator, eval, gói đề nghị — giai đoạn 2.
- Bảng `eval_runs` (trừ khi có contract-change được cả nhóm duyệt), `practice_sessions`, lookup, practice (P1).
- Chạy `db:push` lên DB chung khi chưa được integrator đồng ý.

## Mẫu mô tả PR

```
## Việc
046-<n>: <tên>

## Đã làm
- ...

## Cách kiểm tra
- npm run typecheck && npm run lint && npm run test
- (lệnh/ảnh chụp/kết quả DB nếu có)

## Quyết định (nếu có)
| Mã | Quyết định | Lý do |

## Chưa làm / rủi ro
- ...

## Checklist
- [ ] Nhánh tạo từ main mới nhất, không sửa package.json
- [ ] Không có key/.env/mật khẩu/dữ liệu thật
- [ ] Không đụng file ngoài danh sách sở hữu
- [ ] File tôi sở hữu không còn cảnh báo lint
```

## Khi bị kẹt

Dừng và nhắn integrator: *đang làm gì, đã thử gì, giả định nào, 2–3 lựa chọn kèm hệ quả* (theo `AGENTS.md` mục 11). Hai người cần cùng sửa một file → hỏi trước khi code.
