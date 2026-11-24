# MERGE GUIDE — Quy trình nhánh, PR, rà soát và merge

> Dành cho cả nhóm. Người **merge duy nhất**: Integrator. Đọc cùng `CONTRACT.md`.
> Mục tiêu: `main` **luôn xanh và luôn deploy được**; mỗi việc một nhánh, một PR, một commit sạch trên `main`.

---

## 1. Thiết lập một lần (Integrator)

### 1.1. Bảo vệ `main`

GitHub → repo `rabbitvn66/momo-scamdesk` → **Settings → Branches → Add branch protection rule** (tên nhánh `main`):

- [x] Require a pull request before merging
- [x] Require status checks to pass before merging → chọn job `check` (sau khi có CI ở 1.2)
- [x] Require branches to be up to date before merging
- [ ] Không bật "Do not allow bypassing" (để Integrator xử lý sự cố khẩn)

> **Kiểm tra trước:** với repo **private** trên gói miễn phí, GitHub có thể không cho bật branch protection. Nếu mục này không khả dụng, vẫn áp dụng toàn bộ quy trình dưới đây **bằng quy ước** (không ai push thẳng `main` ngoài Integrator) và nhắc lại ở buổi họp ngày đầu. Nếu cần bảo vệ cứng, cân nhắc để repo public cho tới khi nộp (khi đó phải chắc chắn lịch sử git không có key/dữ liệu thật).

### 1.2. CI tối thiểu (`.github/workflows/ci.yml`)

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [main]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm run test
      - run: npm run build
```

Lưu ý:
- Kiểm tra phiên bản action và Node hiện hành khi tạo file (đừng sao chép mù). Chọn cùng phiên bản Node với cấu hình Vercel của dự án.
- **`build` phải qua mà không cần biến môi trường nào.** Đây cũng là phép thử cho việc khởi tạo lười của DB và `env.ts` (046-3). Nếu build cần biến → coi là lỗi.
- Không đưa secret vào CI. Test không gọi mạng/DB.
- Cảnh báo lint (`warning`) **không** làm CI fail; `error` thì có.

### 1.3. Mẫu PR (`.github/pull_request_template.md`)

```markdown
## Việc
<mã việc>: <tên>

## Đã làm
-

## Cách kiểm tra
- [ ] npm run typecheck && npm run lint && npm run test

## Quyết định / giả định
-

## Chưa làm / rủi ro
-

## Checklist
- [ ] Nhánh tạo từ main mới nhất
- [ ] Không sửa package.json / package-lock.json
- [ ] Không có key, .env, mật khẩu, dữ liệu thật
- [ ] Chỉ đụng file trong danh sách sở hữu (CONTRACT.md mục 1)
- [ ] File tôi sở hữu không còn cảnh báo lint
```

### 1.4. Nhãn (labels)

`contract-change` (đổi hợp đồng, cần 3 người đồng ý) · `docs` · `blocked` · `needs-rebase` · `hotfix`.

### 1.5. Vercel

- **Production Branch = `main`**; mỗi PR/nhánh tự có bản **Preview**.
- Biến môi trường đặt ở cả **Production** và **Preview** (xem 8.2). Preview dùng chung Supabase với Production: dữ liệu chỉ là synthetic, nhưng nhớ là chúng **ghi vào cùng một DB**.
- Preview có thể bị chặn bởi bảo vệ triển khai (yêu cầu đăng nhập Vercel). Nếu 027 cần đo bằng Preview (task 027-2), tạm điều chỉnh cho phù hợp và bật lại sau.

---

## 2. Quy ước nhánh và commit

### 2.1. Nhánh

Mỗi việc **một nhánh**, tạo từ **`main` mới nhất**:

| Loại | Mẫu | Ví dụ |
|---|---|---|
| Tính năng | `feat/<mã-việc>-<mô-tả-ngắn>` | `feat/027-3-llm-adapter`, `feat/046-2-drizzle-schema` |
| Sửa lỗi | `fix/<mã-việc>-<mô-tả>` | `fix/046-3-cookie-flags` |
| Tài liệu | `docs/<mã-việc>-<mô-tả>` | `docs/027-2-spike-results` |
| Spike (không merge) | `spike/<mã-việc>-<mô-tả>` | `spike/027-2-gemini` |

Nhánh tạo từ **commit scaffold / `main` hiện tại**, **không** tạo từ nhánh của người khác. Cần phần của người khác → chờ họ merge, rồi rebase.

```bash
git switch main && git pull origin main
git switch -c feat/027-1-tactic-schema
```

### 2.2. Commit

Dạng: `<mã-việc>: <động từ, thường, tiếng Anh>` — ví dụ:

```
027-3: add retry with total time budget to llm adapter
046-4: make rate limit upsert atomic
```

Commit nhỏ, đúng một ý. Không commit `.env*`, `*.tsbuildinfo`, `next-env.d.ts`, `.DS_Store`, file `.next/`.

**Thay đổi prompt = commit riêng** (theo `AGENTS.md` mục 6).

### 2.3. Phạm vi nhánh

Một nhánh chỉ làm **đúng việc** của nó. Thấy lỗi ở file người khác → mở issue/nhắn chủ file, **không sửa kèm**. Việc ngoài danh sách = không làm (giữ phạm vi MVP).

---

## 3. Vòng đời một PR

```
tạo nhánh → code + test cục bộ → push → mở PR → CI xanh → Integrator rà soát
   → (sửa theo góp ý) → Integrator "Squash and merge" → xóa nhánh → báo nhóm
```

### 3.1. Người làm (coder) — trước khi mở PR

```bash
npm run typecheck && npm run lint && npm run test
git fetch origin && git rebase origin/main      # cập nhật với main
npm run build                                   # nếu đụng vào code chạy thật
git push -u origin <tên-nhánh>                  # lần sau: git push --force-with-lease
```

- Mở PR **sớm khi một việc xong**, đừng gom nhiều việc.
- Điền đủ mẫu PR. Việc nào có kiểm tra bằng DB/Gemini thật → đính **log/ảnh chụp** (đã che key).
- **Không tự merge**, kể cả khi CI xanh. **Không** bấm "Update branch" để merge `main` vào nhánh (làm rối lịch sử); dùng rebase như trên.
- Sau khi PR được merge: xóa nhánh, `git switch main && git pull`, tạo nhánh mới cho việc kế tiếp.

### 3.2. Thời gian phản hồi

Integrator cố gắng phản hồi PR trong buổi làm việc. PR bị chặn quá lâu → nhắn trực tiếp. Mỗi người báo cáo cuối buổi: *xong / vướng / cần ai quyết* (≤ 15 phút, theo `docs/10_mvp_scope.md` mục 7).

---

## 4. Integrator: danh sách kiểm tra khi rà soát

### 4.1. Chạy thật trên máy

```bash
git fetch origin
git switch -c review/<mã> origin/<tên-nhánh>
npm ci
npm run typecheck && npm run lint && npm run test && npm run build
```

Nếu PR đụng DB/AI thật: xem log đính kèm, và chạy lại lệnh kiểm tra khi cần.

### 4.2. Kiểm tra tự động bằng lệnh

```bash
# Có đụng file không được phép?
git diff --name-only origin/main...HEAD

# package.json / lockfile bị sửa? (chỉ Integrator được sửa)
git diff --name-only origin/main...HEAD | grep -E "^package(-lock)?\.json$"

# Lộ bí mật?
git grep -nE "AIza[0-9A-Za-z_-]{20,}|postgres(ql)?://[^ \"']+:[^ \"'@]+@" -- . ':!*.md' ':!.env.example'

# Dấu vết gỡ lỗi / kiểu any / TODO ẩn trong phần thay đổi
git diff origin/main...HEAD | grep -nE "^\+.*(console\.log|: any\b|<any>|@ts-ignore|TODO|FIXME)"

# Còn nhắc Neon?
git grep -niI "neon" -- . ':!package-lock.json'
```

### 4.3. Checklist đọc diff

- [ ] Đúng phạm vi việc; **không** có thay đổi ngoài danh sách sở hữu (`CONTRACT.md` mục 1).
- [ ] Không sửa `package.json`/lockfile/config lint/TS (trừ khi chính là PR của Integrator).
- [ ] Không có key, `.env`, mật khẩu, dữ liệu thật; định danh giả đúng `DEMO` / `.example`.
- [ ] Không `any`, `@ts-ignore` không lý do, `console.log` gỡ lỗi, `TODO` ẩn.
- [ ] Zod ở mọi ranh giới; route mỏng; logic nằm trong `src/lib/*`.
- [ ] Mọi lời gọi LLM đi qua `src/lib/ai/adapter.ts`; `input` người dùng không nối vào `system`.
- [ ] AI chỉ đề xuất; không có đường nào tự xác nhận/gửi/khóa (`AGENTS.md` mục 3).
- [ ] Giao diện tiếng Việt; không lộ stack/chi tiết kết nối cho người dùng.
- [ ] Có test cho phần logic mới; test **thật sự** kiểm tra hành vi (không chỉ `expect(true)`).
- [ ] Tuân đúng chữ ký ở `CONTRACT.md` mục 2. Khác → trả về hoặc chuyển thành PR `contract-change`.
- [ ] Nếu đổi hành vi đã mô tả trong `docs/` → tài liệu được cập nhật.

### 4.4. Kiểm tra theo từng việc

| Mã | Điểm đặc biệt cần xem |
|---|---|
| 027-1 | Bảng quyết định D-1…D-8 có đủ lý do; toàn bộ `tactic_profile` trong seed qua schema; fixture cho cả 3 họ kịch bản; **chờ 2 phê duyệt** (xem 6) |
| 027-2 | Số đo có **ngày + nguồn**; có số đo thật trên Vercel Preview; dạng lỗi 429; nhánh `spike/*` đã xóa; không có key trong PR |
| 027-3 | `grep -rn "@google/genai" src` chỉ ra `llm-client.ts`; không hardcode tên model; 15 test; log gọi Gemini thật đã che key; `generateStructured` không throw |
| 046-1 | Banner ở mọi trang; không còn liên kết P1; trang lỗi không lộ chi tiết; ảnh chụp mobile + desktop |
| 046-2 | Bảng lệch so với `docs/08` đã giải thích; index + CHECK + **RLS bật mọi bảng**; kết quả `db-verify` PASS; có SQL trong `drizzle/`; **chỉ** `db:push` sau khi Integrator đồng ý |
| 046-3 | Cookie giả bị từ chối; `alg: none` bị từ chối; không còn mật khẩu mặc định; so sánh thời gian hằng; build qua **khi không có `.env.local`** |
| 046-4 | Upsert nguyên tử một câu SQL; không lưu IP thô; 429 có `Retry-After`; magic bytes; lỗi DB → 503 |
| 046-5 | Idempotent; `--reset` chỉ xóa `source='seed'`; ca "thật" bị từ chối trước khi ghi; audit chỉ ghi số lượng |

### 4.5. Quyết định

- **Đạt** → "Squash and merge" (xem 5).
- **Cần sửa** → ghi góp ý cụ thể (file/dòng, lý do, cách sửa), gắn trạng thái, coder sửa rồi push lại.
- **Vượt phạm vi / mâu thuẫn tài liệu** → trả về, hoặc tách thành PR/quyết định riêng. Mâu thuẫn tài liệu thì nêu cho cả nhóm, không tự chọn.

---

## 5. Cách merge

- Dùng **Squash and merge**: mỗi việc = **một** commit trên `main`, lịch sử dễ đọc, dễ revert.
- Tiêu đề commit = `<mã-việc>: <mô tả>` (ví dụ `027-3: LLM adapter with retry, cache and quota guard (W4)`); phần mô tả tóm tắt từ PR.
- Merge xong:
  1. Xóa nhánh trên GitHub.
  2. Chờ Vercel deploy `main`; mở `/api/health` → phải 200 `connected`.
  3. Nhắn nhóm: *"main đã lên `<sha ngắn>` (có <việc>). Ai đang làm dở thì rebase."*
- **`main` đỏ** (CI hoặc deploy hỏng sau merge): **revert trước, sửa sau**:
  ```bash
  git revert -m 1 <sha>      # với commit squash thường: git revert <sha>
  git push origin main
  ```
  Sau đó coder sửa trên nhánh và mở PR lại.

---

## 6. Thứ tự merge giai đoạn 1 và phụ thuộc

```
[Integrator] gói jose, script env, shadcn, .env.example, CI ──► main  (làm trước, rồi mới giao việc)

        ┌─ 027-1 schema Tactic Profile ─► (2 phê duyệt) ─► tag contract/tactic-profile-v1
 song   ├─ 027-2 spike ─► 027-2 docs (số đo) ─► 027-3 adapter
 song   ├─ 046-2 schema Drizzle ─► "push đi" ─► 046-5 seed
        ├─ 046-3 auth ─► 046-4 rate limit + upload (cùng sửa login route)
        └─ 046-1 layout + banner
```

| PR | Chờ | Ghi chú |
|---|---|---|
| 027-1 | — | **Ưu tiên cao nhất**: mốc đóng băng schema |
| 027-2 (docs) | — | Cung cấp số đo cho 027-3 |
| 027-3 | số đo 027-2 | Test mock không cần DB; kiểm tra thật dùng cache bộ nhớ nếu 046-2 chưa lên |
| 046-1 | — | Độc lập |
| 046-2 | — | Nhiều việc chờ; `db:push` chỉ khi được Integrator đồng ý |
| 046-3 | — | Cần `jose` (đã cài ở bước chuẩn bị) |
| 046-4 | 046-2, 046-3 | Cùng sửa `src/app/api/auth/login/route.ts` với 046-3: tạo nhánh **sau khi** 046-3 merge |
| 046-5 | 046-2 (đã push), 027-1 | Test seed↔schema cần 027-1 |

**Hai PR cùng sửa một file** là dấu hiệu sai phân chia → nhắn Integrator trước. Không dùng PR xếp chồng (nhánh sinh từ nhánh khác): dễ vỡ khi squash.

### Điểm dễ xung đột

| File | Vì sao | Cách tránh |
|---|---|---|
| `package.json`, `package-lock.json` | Cài gói | Chỉ Integrator sửa. Coder không sửa |
| `src/app/api/auth/login/route.ts` | 046-3 rồi 046-4 | Làm tuần tự |
| `src/lib/db/schema.ts` | Nhiều việc muốn thêm cột | Chỉ 046 sửa; người khác nhờ 046 |
| `docs/09_technical_stack.md` | 027-2 ghi kết quả spike; Integrator cập nhật Supabase | 027 chỉ sửa mục 6/3b |
| `data/seed/cases.seed.json` | 027-1 phát hiện ca vi phạm schema mới | 027 báo, 046 sửa |

---

## 7. Cập nhật nhánh và xử lý xung đột

### 7.1. Rebase vào `main`

```bash
git fetch origin
git rebase origin/main
# nếu package-lock.json trên main đã đổi:
npm ci
git push --force-with-lease
```

`--force-with-lease` an toàn hơn `--force`: không ghi đè commit của người khác trên cùng nhánh. Chỉ dùng trên **nhánh của mình**, **không bao giờ** trên `main`.

### 7.2. Khi có xung đột

1. Đọc cả hai phía; **không** chọn bừa `ours/theirs`.
2. Xung đột ở `package-lock.json`: **không sửa tay**. Giữ bản của `main`, rồi báo Integrator (hoặc `git checkout origin/main -- package-lock.json && npm install` nếu `package.json` không đổi).
3. Xung đột ở file của người khác: dừng, hỏi chủ file.
4. Sau khi giải quyết: `git add … && git rebase --continue`, chạy lại `typecheck/lint/test`.
5. Bí quá → hủy: `git rebase --abort`, nhắn Integrator.

---

## 8. Thay đổi hợp đồng, gói mới, biến môi trường, DB

### 8.1. Đổi hợp đồng (`CONTRACT.md` mục 2) — gồm cả schema Tactic Profile

1. PR **riêng**, nhãn `contract-change`; mô tả *đổi gì / vì sao / ai bị ảnh hưởng*.
2. Cần phê duyệt rõ ràng của **cả 3 người** (2 người còn lại + Integrator). Phê duyệt bằng Approve hoặc comment "OK".
3. Integrator merge, nâng phiên bản (`TACTIC_PROFILE_SCHEMA_VERSION`…), gắn tag (ví dụ `contract/tactic-profile-v1`), nhắn nhóm.
4. Không gộp thay đổi hợp đồng vào PR tính năng.

### 8.2. Thêm gói (dependency)

Coder nhắn: *tên gói, lý do, phương án không cần gói, ảnh hưởng*. Integrator xác nhận miễn phí và cần thiết (`AGENTS.md`: dependency tối thiểu), cài trên `main`, ghi vào mục khai báo thư viện của `README.md`, merge, rồi báo nhóm rebase.

### 8.3. Biến môi trường

- Biến **mới** hoặc **đổi giá trị**: Integrator cập nhật `.env.example` (placeholder, không giá trị thật) và **Vercel** (Production + Preview), sau đó **Redeploy** (biến chỉ có hiệu lực khi deploy lại). Báo nhóm cập nhật `.env.local`.
- Giá trị bí mật gửi **qua kênh riêng**, không qua PR/issue/chat công khai.

### 8.4. Thay đổi DB

1. Chủ schema (046) sửa `schema.ts` + SQL trong `drizzle/` trên nhánh; PR được duyệt.
2. Integrator nói **"push đi"** → 046 chạy `db:push` bằng direct connection → `db-verify` → đính kết quả vào PR.
3. Chỉ khi `db-verify` PASS mới merge.
4. Mọi người trên Supabase chung → **không** `db:push` từ nhánh chưa duyệt.
5. Dữ liệu hiện tại đều synthetic, tái tạo được bằng seed; vẫn tránh thao tác phá hủy (`DROP`) nếu chưa thông báo.

---

## 9. Hygiene bí mật

- `.env*` đã ở `.gitignore`; `git status` trước mỗi commit; **không** `git add -A` mù — xem danh sách file.
- Lỡ commit key/mật khẩu:
  1. **Thu hồi và tạo lại** key/mật khẩu ngay (Google AI Studio / Supabase / `SESSION_SECRET`), **trước** khi lo xóa lịch sử.
  2. Cập nhật Vercel + `.env.local` các máy.
  3. Báo Integrator; xóa khỏi lịch sử chỉ khi cần (việc của Integrator, vì đổi lịch sử `main` ảnh hưởng mọi người).
- Không dán key/chuỗi kết nối vào PR, issue, ảnh chụp màn hình hay log.
- `value` DB/URL trong log phải che mật khẩu.

---

## 10. Khi dùng AI agent để code

- Bảo agent **đọc `AGENTS.md` và `development/CONTRACT.md` trước**, và chỉ làm **một mã việc** mỗi lần.
- Người nộp PR **chịu trách nhiệm** về mọi dòng agent sinh ra: tự đọc diff, chạy test, loại bỏ đoạn thừa.
- Hay gặp: agent thêm dependency, sửa file ngoài phạm vi, bỏ `any`/`@ts-ignore` để "cho qua", tự điền dữ liệu giả trông như thật, hard-code kết quả AI. Integrator soi các điểm này ở mục 4.
- Khai báo công cụ AI đã dùng vào `README.md` (bắt buộc theo thể lệ).

---

## 11. Cổng kết thúc giai đoạn 1 (Integrator xác nhận)

Đối chiếu `CONTRACT.md` mục 4 — cả 4 điều kiện phải đúng:

- [ ] **1.** URL công khai chạy; `/api/health` 200 và đọc được DB (Supabase).
- [ ] **2.** Adapter gọi Gemini thật + test mock; mục "Kết quả spike" trong `docs/09_technical_stack.md` đã điền.
- [ ] **3.** Schema Tactic Profile + extraction đóng băng: 2 phê duyệt + tag `contract/tactic-profile-v1`.
- [ ] **4.** Auth, rate limit, seed chạy được; `typecheck`/`lint`/`test`/`build` xanh trên `main`.

Khi đủ: gắn tag `phase1-done` trên `main`, ghi vào kênh nhóm, rồi giao việc giai đoạn 2 (W5, W6 → 027; W9–W11 giao diện → 046; W7, W8, W12, W13 phân theo `docs/10_mvp_scope.md` mục 7). Cập nhật `development/` cho giai đoạn 2 trước khi giao.

### Sau giai đoạn 1: nhịp làm việc đến lúc nộp

| Mốc | Quy tắc |
|---|---|
| 29/11 | Nối đầu-cuối lần 1 + smoke test; chỉ merge PR đã qua smoke test |
| 30/11 | Quyết định có làm P1 hay không (chỉ khi smoke test qua) |
| **01/12** | **Đóng băng tính năng.** Từ đây chỉ merge PR sửa lỗi (nhãn `hotfix`) + tài liệu |
| 02/12 | Kiểm tra cuối, đóng gói, **nộp** (không dựa vào 03/12) |

Trước ngày chấm và trước khi quay video: gọi `/api/health` để "đánh thức" Supabase (gói miễn phí có thể tạm dừng khi không hoạt động), và đăng nhập thử tài khoản demo.
