# TASK C — Coder C: Integrator (giai đoạn 1)

> Người nhận: **Coder C = Integrator** (người giữ `main`, hạ tầng và tài liệu nộp bài).
> Đọc cùng: `development/CONTRACT.md`, `development/MERGE_GUIDE.md`, `AGENTS.md`, `docs/07_system_architecture.md`, `docs/08_data_design.md`, `docs/09_technical_stack.md`, `docs/10_mvp_scope.md`, `docs/11_acceptance_criteria.md`, `docs/12_source_code_audit.md`.
> Hai coder còn lại: `TASK_CODER_A.md` (027), `TASK_CODER_B.md` (046). **Họ bị chặn bởi một số việc của bạn** — làm các việc đánh dấu 🔓 trước.

## Tổng quan

| Mã | Việc | Ứng với | Ước tính | Chặn ai? |
|---|---|---|---|---|
| **C-1** 🔓 | Tạo Supabase project, lấy chuỗi kết nối, kiểm tra từ máy local | W1 | ~0,5 giờ | 046 (cần `DATABASE_URL`) |
| **C-2** 🔓 | Chuẩn bị `main` cho hai coder: dependency, `.env.example`, script đọc env, shadcn, dọn file sinh tự động, vá Next.js | W1 | ~1,5 giờ | 027 + 046 (không được tự sửa `package.json`) |
| **C-3** 🔓 | Gửi secret + cấp quyền repo + giao việc | — | ~0,3 giờ | 027 + 046 |
| **C-4** | Kết nối Vercel, biến môi trường, deploy, kiểm tra `/api/health` | W1 | ~1 giờ | Cổng giai đoạn 1 (điều 1) |
| **C-5** | CI, mẫu PR, nhãn, bảo vệ `main` | Quy ước PR | ~0,7 giờ | Chất lượng `main` |
| **C-6** | Đọc thể lệ, chốt giờ nộp và các ràng buộc | Phi code | ~1 giờ | D1–D4, kế hoạch nộp |
| **C-7** | Đọc ~10 cảnh báo công khai, viết 3 bản tóm tắt chiến dịch | Phi code (chuẩn bị W12) | ~2 giờ | W12, W13 |
| **C-8** | Rà soát, merge PR, giữ `main` xanh | Liên tục | — | Cả nhóm |
| **C-9** | Xác nhận cổng giai đoạn 1, gắn tag, chuẩn bị giai đoạn 2 | Cổng | ~0,5 giờ | Giai đoạn 2 |

Thứ tự đề xuất: **C-1 → C-2 → C-3** (mở khóa hai coder) → **C-4 + C-5** (song song) → **C-6, C-7** (chen vào lúc chờ PR) → **C-8** (liên tục) → **C-9**. Theo audit 26/11, C-1/C-4 chưa có bằng chứng hoàn tất; C-2 còn các việc cụ thể nêu trong bảng trạng thái.

> Giờ ước tính là tham khảo; ngân sách toàn nhóm xem `docs/10_mvp_scope.md` mục 1.

---

## Trạng thái hiện tại (snapshot audit 26/11/2026 — xác nhận lại trên branch trước khi thực hiện)

Các trạng thái dưới đây lấy từ `docs/12_source_code_audit.md` và snapshot repo được audit; đây **không** phải bằng chứng rằng hạ tầng đã được triển khai. Chạy các lệnh xác nhận bên dưới trước khi đánh dấu hoàn thành.

| Hạng mục | Tình trạng theo snapshot | Việc của Integrator |
|---|---|---|
| Repo, tài liệu `docs/`, `AGENTS.md` | Đã có | Giữ nguyên; cập nhật task docs theo trạng thái thực tế |
| Next.js 15 + TypeScript strict + Drizzle + postgres-js + Zod + route/test/script scaffold | Đã có | Không dựng lại; chỉ sửa phần cấu hình cần thiết |
| Database client và `/api/health` | Có lazy Drizzle client; health route có truy vấn DB thật | Chưa đồng nghĩa Supabase production đã kết nối thành công |
| Supabase project và `DATABASE_URL` dùng chung | Chưa có bằng chứng xác nhận | C-1: xác minh/tạo project, kiểm tra local |
| Vercel import, environment variables và deployment | Chưa có bằng chứng URL deploy | C-4: triển khai và xác minh `/api/health` trên production |
| `.env.example` | Chưa khớp contract: còn tên biến cũ và biến `NEXT_PUBLIC_*` | C-2: chuẩn hóa đúng 8 biến; không đưa secret thật vào file |
| `src/lib/config/env.ts` | Chưa khớp đủ 8 biến trong contract | Thuộc Coder B; Integrator chỉ phối hợp và cập nhật `.env.example` |
| Auth/session | Cookie hiện là giá trị cố định, chưa ký/xác minh bằng `SESSION_SECRET`; chưa có bảo vệ middleware đầy đủ | C-2 cài `jose`; Coder B thực hiện 046-3 |
| `jose` | Audit xác nhận chưa có trong dependencies | C-2: Integrator cài trên `main` trước khi Coder B dùng |
| Gemini | `@google/genai` đã có; adapter vẫn là stub/degraded | Không nhận là đã tích hợp; Coder A phụ trách phase AI |
| Case API/persistence, matching, practice, lookup | Còn stub/mock theo audit | Không tự triển khai thay Coder; giao theo phase và ownership trong CONTRACT |
| Seed | `scripts/seed.ts` hiện là stub | Coder B phụ trách 046-5; Integrator cấp DB và chỉ cho phép seed sau khi duyệt |
| README/package manager | `package-lock.json` và npm scripts có; README còn lệnh `pnpm` | C-2.7: đồng bộ README sang npm |
| Next.js security patch | Audit ghi nhận snapshot đang dùng `next@15.1.7`; cần xác minh advisory/bản vá tương thích hiện hành | C-2.2: cập nhật bản vá tương thích, không nâng major tùy tiện |
| File sinh tự động | Chưa xác minh trạng thái tracking trong snapshot audit | C-2.1: kiểm tra bằng `git ls-files`; chỉ untrack nếu thực sự đang được Git track |
| shadcn/ui và script đọc `.env.local` | Chưa được audit xác nhận đầy đủ | C-2.4/C-2.5: kiểm tra trước, chỉ bổ sung phần còn thiếu |

Lệnh xác nhận nhanh:

```bash
git status && git log --oneline -8
git ls-files tsconfig.tsbuildinfo next-env.d.ts
grep -nE 'neon|ANALYST_PASSWORD|NEXT_PUBLIC_' .env.example
npm ls next jose zod tailwindcss vitest drizzle-orm postgres @google/genai 2>/dev/null | head -40
npm run typecheck && npm run lint && npm run test && npm run build
```

---

## C-1 🔓 — Supabase

### Mục tiêu

Một database dùng chung cho cả nhóm, kết nối được từ máy local, sẵn sàng cho Vercel.

### Các bước

1. https://supabase.com → đăng nhập bằng GitHub → **New project**: tên `scamdesk`; **Region: Southeast Asia (Singapore)**; gói **Free**; **Database password**: để Supabase sinh, lưu ngay vào trình quản lý mật khẩu (không xem lại được). Ưu tiên mật khẩu chỉ gồm chữ + số để khỏi phải URL-encode.
2. Đợi project khởi tạo xong → nút **Connect** (hoặc Project Settings → Database). Lấy **hai** chuỗi:
   - **Transaction pooler** (cổng **6543**) → dùng cho **Vercel / ứng dụng chạy**.
   - **Session pooler** (cổng 5432 trên host pooler) hoặc **Direct** (`db.<ref>.supabase.co:5432`) → dùng cho `db:push` và script trên máy. Direct có thể cần IPv6; nếu máy không có, dùng session pooler.
3. Ký tự đặc biệt trong mật khẩu (`@ # / : ? %`) phải **URL-encode** (ví dụ `@` → `%40`), nếu không `new URL(...)` sẽ lỗi.
4. Tạo `.env.local` (đã ở `.gitignore`) **chỉ một dòng, không có lệnh shell, không dấu ngoặc thừa, không placeholder**:
   ```bash
   DATABASE_URL=postgresql://postgres.<ref>:<mật-khẩu>@aws-0-<region>.pooler.supabase.com:6543/postgres
   ```
5. Kiểm tra: `npm run dev` → mở `http://localhost:3000/api/health` → **200** và `"database": "connected"`.
6. **Bảo mật (quan trọng):** các bảng trong schema `public` mặc định có thể được truy cập qua **Data API** của Supabase. Ứng dụng của ta **không dùng** Data API. Trong cài đặt project, xem xét **tắt Data API** (hoặc để 046 bật RLS không policy ở task 046-2 — nên làm cả hai nếu được). Không dùng Supabase Auth/Storage/Realtime.
7. Free tier có thể **tạm dừng project khi không hoạt động một thời gian** (kiểm tra con số hiện hành trong tài liệu Supabase). Ghi vào kế hoạch: gọi `/api/health` định kỳ và **trước ngày chấm/quay video** (xem C-4, bước giữ-ấm).

### Xong khi

- [ ] Có `DATABASE_URL` pooler 6543 (Vercel) và chuỗi 5432 (db:push); mật khẩu đã lưu an toàn.
- [ ] `/api/health` local trả 200 `connected`.
- [ ] Đã xem xét tắt Data API (ghi lại quyết định).

---

## C-2 🔓 — Chuẩn bị `main` cho hai coder

Mục tiêu: hai coder **không bao giờ** phải sửa `package.json`, lockfile, cấu hình lint/TS. Làm bằng các commit nhỏ, trực tiếp trên `main`, **trước** khi giao việc. Mỗi commit: `typecheck + lint + test + build` xanh.

### C-2.1. Dọn file sinh tự động

```bash
# Chỉ untrack từng file nếu Git thực sự đang theo dõi file đó.
for f in tsconfig.tsbuildinfo next-env.d.ts; do
  if git ls-files --error-unmatch "$f" >/dev/null 2>&1; then
    git rm --cached "$f"
  fi
done
printf '\n# generated\nnext-env.d.ts\n*.tsbuildinfo\n' >> .gitignore
git add .gitignore && git commit -m "chore: untrack generated files"
```

### C-2.2. Vá Next.js và chốt phiên bản

- Snapshot audit ngày 26/11 ghi nhận `next@15.1.7` và cảnh báo bảo mật. Trước khi cập nhật, xác minh advisory chính thức và phiên bản vá tương thích mới nhất trong nhánh **15.x**; nâng `next` và `eslint-config-next` cùng phiên bản. Không dựa vào số CVE/phiên bản ghi trong task cũ nếu advisory đã thay đổi:
  ```bash
  npm view next@15 version | tail -3          # chọn bản 15.x mới nhất đã vá
  npm install next@<bản-15.x> eslint-config-next@<bản-15.x> --save-exact
  ```
- **Giữ nguyên các major** mà code/cấu hình hiện tại giả định: Zod 3.x, Tailwind 3.x (có `tailwind.config.ts` + `postcss`), Vitest 3.x. Không nhảy major khi chưa có lý do (các bản `latest` hiện hành đều là major mới hơn và đổi API).
- `npm audit --omit=dev` để xem rủi ro ở **dependency chạy thật**; **không** chạy `npm audit fix --force`. Ghi các cảnh báo chấp nhận được vào `README.md` mục giới hạn đã biết.
- Sau khi đổi: `npm run typecheck && npm run lint && npm run test && npm run build`. Nếu `build` lỗi do nâng phiên bản, sửa ngay (đây là việc của bạn, không đẩy cho coder).

### C-2.3. Dependency cho hai coder

```bash
npm install jose --save          # 046-3: ký cookie
npm ls @google/genai             # 027: xác nhận 3.x
```

- 027 có thể báo cần `zod-to-json-schema` sau spike → cài khi có yêu cầu, **không cài trước**.
- Mỗi gói mới ghi vào mục khai báo thư viện trong `README.md` (thể lệ bắt buộc).

### C-2.4. Script đọc `.env.local`

Các script chạy bằng `tsx` và `drizzle-kit` **không tự đọc** `.env.local`. Sửa để mọi người chạy được ngay:

- `package.json` → thêm `--env-file=.env.local` cho `db:seed`, `sim:variants`, `eval:run`, `gap:report`, `cleanup:files` (ví dụ `tsx --env-file=.env.local scripts/seed.ts`). Thêm `db:generate` (`drizzle-kit generate`) và `db:verify` (`tsx --env-file=.env.local scripts/db-verify.ts`, file do 046 tạo).
- `drizzle.config.ts` → nạp env (ví dụ `loadEnvConfig` từ `@next/env`, đi kèm Next; hoặc cách tương đương) để `db:push` đọc được `DATABASE_URL`. Chạy thử `npm run db:push` với chuỗi 5432 để chắc chắn (chưa có schema khác thì không sao).

### C-2.5. shadcn/ui

Kiểm tra `components.json`, cấu hình Tailwind và `src/components/ui/**` trước. Chỉ thêm những component còn thiếu mà 046 thực sự cần: `button`, `input`, `label`, `textarea`, `card`, `badge`, `table`, `dialog`, `tabs`, `sonner`/`toast` (hoặc tương đương), `separator`, `skeleton`. Không tạo component trùng hoặc thay đổi giao diện ngoài scope. Dùng CLI tương thích với phiên bản hiện tại; commit component cùng dependency/lockfile nếu CLI có thay đổi. Kiểm tra `build` sau khi thêm.

### C-2.6. `.env.example` (đúng 8 biến, placeholder, không giá trị thật)

```bash
# Database — Supabase Postgres
# Vercel/app: Transaction pooler (cổng 6543). db:push/script local: session pooler hoặc direct (cổng 5432).
DATABASE_URL="postgresql://postgres.[project-ref]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres"

# AI — Google Gemini (free tier). Server-only, KHÔNG dùng tiền tố NEXT_PUBLIC_
GEMINI_API_KEY=""
GEMINI_MODEL=""            # chốt sau spike (027-2); không hardcode trong code

# Auth demo (analyst)
SESSION_SECRET=""          # >= 32 ký tự: openssl rand -base64 32
ANALYST_DEMO_EMAIL=""
ANALYST_DEMO_PASSWORD=""   # >= 8 ký tự; đừng dùng mật khẩu thật

# Giới hạn
RATE_LIMIT_PER_HOUR="20"
MAX_UPLOAD_BYTES="2097152" # 2 MB
```

Đồng thời: không còn chữ `neon` trong repo ( `git grep -niI neon -- . ':!package-lock.json'` rỗng ), và `AGENTS.md` mục 10 nêu "Supabase Postgres" (đã sửa — kiểm tra lại).

### C-2.7. README (khung)

Cập nhật ngay phần đã biết; phần còn lại điền dần:
- Cách chạy bằng **npm** (`npm install`, `npm run dev`, `db:push`, `db:seed`…).
- Công nghệ: Next.js, TypeScript, Zod, Drizzle, **Supabase Postgres**, Tailwind + shadcn/ui, Gemini API, Vitest, Vercel.
- **Khai báo bắt buộc (thể lệ):** danh sách thư viện mã nguồn mở đã dùng (kèm giấy phép nếu cần), **tài sản có sẵn**, **công cụ AI đã dùng** (kể cả AI agent code). Bắt đầu bảng ngay bây giờ, bổ sung mỗi khi thêm gói.
- Mục "Dữ liệu 100% synthetic" và "Giới hạn đã biết".
- Chỗ trống cho **URL sản phẩm** (điền ở C-4).

### Xong khi

- [ ] `main` xanh: `typecheck`, `lint`, `test`, `build` (build **không cần** `.env.local`).
- [ ] `package.json` có `jose`, `@google/genai` 3.x, Next.js đã vá; `npm audit --omit=dev` đã xem và ghi chú.
- [ ] `.env.example` đúng 8 biến; `grep neon` rỗng; file sinh tự động không còn bị track.
- [ ] Script `db:*`, `db:seed`… đọc được `.env.local`; `db:generate`, `db:verify` đã có alias.
- [ ] Component shadcn cần thiết đã có.
- [ ] README có khung khai báo thư viện/công cụ AI.

---

## C-3 🔓 — Giao việc (sau khi C-1, C-2 xong)

### C-3.1. Cấp quyền

GitHub → repo → **Settings → Collaborators → Add people** (quyền **Write**) cho 027 và 046. Nếu repo private, họ phải chấp nhận lời mời.

### C-3.2. Gửi secret — **qua kênh riêng**, mỗi người chỉ nhận cái cần

| Người | Gửi | Không gửi |
|---|---|---|
| 027 | `GEMINI_API_KEY`, `GEMINI_MODEL` (tạm) | `DATABASE_URL`, `SESSION_SECRET` |
| 046 | `DATABASE_URL` (chuỗi cho local), `SESSION_SECRET` (để thử), `ANALYST_DEMO_EMAIL`, `ANALYST_DEMO_PASSWORD` | `GEMINI_API_KEY` (không cần cho việc của 046) |

- Mỗi người **tự tạo `.env.local`**; không dán vào PR, issue, ảnh chụp, chat nhóm công khai.
- Giá trị `SESSION_SECRET`/mật khẩu bản **Production** khác với giá trị dev (đặt ở Vercel, mục C-4).
- Nếu muốn tiết kiệm hạn mức Gemini: cân nhắc mỗi người một key riêng (key free tier tạo được trên Google AI Studio) thay vì dùng chung.

### C-3.3. Tin nhắn giao việc (mẫu)

**Gửi 027:**
> Mình giao việc cho bạn trong `development/TASK_CODER_A.md` (đọc `CONTRACT.md` trước). Thứ tự: **027-1 schema Tactic Profile** (ưu tiên, cần chốt sớm vì W5/W7/W12 phụ thuộc) → **027-2 spike Gemini + Vercel** → **027-3 adapter**. Mỗi việc một nhánh từ `main`, mở PR về `main`, mình merge. Đừng sửa `package.json`; cần gói nào cứ nhắn mình. Key gửi riêng qua DM.

**Gửi 046:**
> Mình giao việc cho bạn trong `development/TASK_CODER_B.md` (đọc `CONTRACT.md` trước). Thứ tự gợi ý: **046-2 schema Drizzle** (nhiều việc chờ) → **046-3 auth** và **046-1 layout** → **046-4 rate limit + upload** → **046-5 seed**. `db:push` lên Supabase chung chỉ chạy sau khi mình nói "push đi". Đừng sửa `package.json`. Chuỗi DB gửi riêng qua DM.

### C-3.4. Họp 15 phút đầu tiên

Chốt: kênh báo cáo hằng ngày (xong / vướng / cần ai quyết), giờ merge (ví dụ gom lúc cuối buổi), quy ước PR (`MERGE_GUIDE.md`), mốc đóng băng schema Tactic Profile.

### Xong khi

- [ ] Hai coder đã clone, `npm install`, `npm run typecheck && npm run test` xanh trên máy họ.
- [ ] Họ đã nhận `.env.local` cần thiết và biết thứ tự việc.

---

## C-4 — Vercel và `/api/health`

### Các bước

1. https://vercel.com → đăng nhập bằng GitHub → **Add New… → Project** → chọn repo → Import. Repo private: cấp quyền cho Vercel GitHub App khi được hỏi. Framework: Next.js (tự nhận), giữ lệnh build mặc định.
2. **Environment Variables** (đặt cho **Production** và **Preview**):

   | Biến | Giá trị |
   |---|---|
   | `DATABASE_URL` | **Transaction pooler** (cổng 6543) |
   | `GEMINI_API_KEY` | key Production (có thể riêng với key dev) |
   | `GEMINI_MODEL` | tạm một model hợp lệ; chốt sau spike |
   | `SESSION_SECRET` | `openssl rand -base64 32` — **khác** giá trị dev |
   | `ANALYST_DEMO_EMAIL` | email demo (ví dụ `analyst@demo.example`) |
   | `ANALYST_DEMO_PASSWORD` | mật khẩu demo (sẽ ghi trên tờ A4; **không dùng mật khẩu thật**) |
   | `RATE_LIMIT_PER_HOUR` | `20` |
   | `MAX_UPLOAD_BYTES` | `2097152` |

3. **Deploy.** Mở `https://<project>.vercel.app/api/health` → phải **200** + `"database": "connected"`.
4. Nếu lỗi: **Deployments → Logs**. Hay gặp: dùng sai cổng (phải 6543 trên Vercel), sai/thiếu `DATABASE_URL`, thêm biến xong chưa **Redeploy**, mật khẩu có ký tự đặc biệt chưa URL-encode.
5. **Vùng chạy hàm:** hàm serverless mặc định có thể chạy xa Supabase (Singapore) → mỗi truy vấn thêm độ trễ lớn. Trong **Project Settings → Functions**, chọn region gần Singapore nếu gói cho phép (kiểm tra thực tế). Đo lại `/api/health` trước/sau.
6. **Điều khoản Vercel Hobby:** gói dành cho mục đích cá nhân/phi thương mại. Đối chiếu với thể lệ và ghi kết luận (xem C-6, `docs/09` mục 3b điểm 3).
7. **Giữ ấm DB** (tránh Supabase tạm dừng khi không dùng): tối thiểu gọi tay `/api/health` mỗi ngày và **trước ngày quay video/nộp/chấm**. Tùy chọn: workflow GitHub Actions chạy theo lịch gọi `curl -fsS https://<project>.vercel.app/api/health` (lưu URL ở repository variable). Đây là hạ tầng bên ngoài ứng dụng, không vi phạm quy tắc "không dựng cron/worker thường trực" của app; kiểm tra lại quy định lịch chạy hiện hành của GitHub.
8. Điền **URL production** vào: `README.md` (đầu file), nháp tờ A4 (D3), mục kết quả của `docs/09_technical_stack.md` nếu cần.
9. Bản Preview của PR dùng chung Supabase với Production (dữ liệu synthetic). Nếu Preview bị chặn bởi bảo vệ triển khai (yêu cầu đăng nhập Vercel), điều chỉnh khi 027 cần đo (task 027-2).

### Xong khi (cổng triển khai)

- [ ] URL công khai chạy; `/api/health` **200 connected** trên bản Production.
- [ ] Mọi biến môi trường đã đặt (Production + Preview); `SESSION_SECRET` Production khác dev.
- [ ] URL đã ghi vào README và nháp A4.
- [ ] Kết luận về Vercel Hobby đã ghi.
- [ ] Có kế hoạch giữ ấm DB.

---

## C-5 — CI, mẫu PR, nhãn, bảo vệ `main`

Làm đúng theo `MERGE_GUIDE.md` mục 1:

- [ ] `.github/workflows/ci.yml` (typecheck, lint, test, build; kiểm tra phiên bản action/Node hiện hành).
- [ ] `.github/pull_request_template.md`.
- [ ] Nhãn: `contract-change`, `docs`, `blocked`, `needs-rebase`, `hotfix`.
- [ ] Bảo vệ `main` (nếu repo private gói miễn phí không cho bật: áp dụng bằng quy ước, nhắc ở buổi họp).
- [ ] Chạy thử CI trên một PR nháp; xác nhận job `check` xanh và `build` qua **không cần env**.

---

## C-6 — Đọc thể lệ, chốt giờ nộp

Đây là bước phi code nhưng **quyết định lịch** của cả nhóm. Đọc **thể lệ chính thức** (không đọc qua trung gian) và ghi vào **`docs/12_contest_rules.md`** (file mới): *nguồn (link), ngày đọc, và tóm tắt bằng lời của bạn*.

Phải trả lời được:

| # | Câu hỏi | Vì sao quan trọng |
|---|---|---|
| 1 | **Giờ chốt nộp chính xác** ngày 03/12 (múi giờ?) và **kênh nộp** | Mục tiêu nộp xong **02/12**; 03/12 chỉ dự phòng |
| 2 | Định dạng/giới hạn từng thành phần: A4 (PDF, 1 trang), zip mã nguồn (kích thước tối đa?), slide ≤ 10 trang PDF, video ≤ 3 phút MP4 (dung lượng tối đa?) | D1–D4 |
| 3 | Quy định về **công cụ AI** được dùng (có cho dùng AI agent code không? phải khai báo thế nào?) | Khai báo trong README là bắt buộc |
| 4 | Quy định về **dữ liệu** (dữ liệu thật/giả, dữ liệu cá nhân) | Nhóm chỉ dùng synthetic |
| 5 | Quy định về **hạ tầng/chi phí** (có cần chạy trên nền tảng cụ thể không? dịch vụ nước ngoài có được không?) | Vercel + Supabase + Gemini |
| 6 | Vercel Hobby (phi thương mại) có phù hợp bản demo dự thi không | `docs/09` mục 3b điểm 3 |
| 7 | Vòng chung kết: hình thức, slide có được sửa sau khi nộp không (**không được sửa**), giám khảo truy cập sản phẩm thế nào, thời gian sản phẩm phải sống | Giữ DB/URL còn sống tới lúc chấm |
| 8 | Có yêu cầu về **quyền sở hữu trí tuệ, giấy phép mã nguồn** không | README, zip |

Việc tiếp theo:
- Cập nhật `docs/09_technical_stack.md` mục 3b (các điểm 3, 6) và `docs/10_mvp_scope.md` mục 6 nếu mốc thời gian thực tế khác.
- Điều gì mâu thuẫn với tài liệu nhóm → nêu cho nhóm, **không tự chọn**.

### Xong khi

- [ ] `docs/12_contest_rules.md` có: link thể lệ, ngày đọc, 8 câu trả lời (hoặc ghi rõ "thể lệ không nêu").
- [ ] **Giờ chốt nộp chính xác** và kênh nộp đã báo cả nhóm; lịch ngược từ đó (đóng băng 01/12, nộp 02/12) được xác nhận hoặc điều chỉnh.

---

## C-7 — Tóm tắt 3 chiến dịch lừa đảo từ cảnh báo công khai (chuẩn bị W12)

### Mục tiêu

Nền kiến thức thật để thư viện kịch bản simulator (W12) và bộ cặp đánh giá (W13) **bám thực tế**, thay vì tự bịa. Kết quả: **`docs/13_public_warnings.md`** (file mới), 3 mục tương ứng 3 họ kịch bản của schema: `police_impersonation`, `investment_or_job`, `fake_receipt`.

### Nguồn

Đọc **khoảng 10 cảnh báo công khai** từ các nguồn đáng tin: cơ quan nhà nước (Bộ Công an, Ngân hàng Nhà nước, cơ quan an toàn thông tin), tổ chức ngân hàng/ví điện tử, báo chính thống. Ưu tiên cảnh báo **mô tả kịch bản từng bước**. Ghi **link + ngày + tên nguồn** cho từng cảnh báo. Không phụ thuộc vào một nguồn duy nhất cho một họ kịch bản (ít nhất 3 nguồn mỗi họ nếu có).

### Quy tắc viết (bắt buộc)

- **Diễn đạt bằng lời của bạn.** Không sao chép đoạn văn, không dán nguyên văn bài báo/cảnh báo; chỉ trích ngắn khi thật cần và ghi nguồn.
- **Không đưa vào** số điện thoại, số tài khoản, đường link, tên người, tên doanh nghiệp/cơ quan thật bị giả mạo kèm định danh cụ thể. Chỉ mô tả **mẫu hình**. Khi cần ví dụ, dùng định danh giả: `DEMO-ACC-…`, `DEMO-PHONE-…`, `….example`, `DEMO-POLICE-01`.
- Không tuyên bố số liệu thiệt hại/tần suất nếu nguồn không nêu rõ; nếu dùng, ghi nguồn và ngày.
- Đây là **tài liệu nội bộ** để thiết kế dữ liệu synthetic, không phải nội dung đưa lên sản phẩm.

### Cấu trúc mỗi bản tóm tắt (theo Tactic Profile — `docs/06_ai_design.md` §3)

Mỗi họ kịch bản gồm:

| Mục | Nội dung |
|---|---|
| Nguồn đã đọc | Danh sách link + ngày |
| Mô tả ngắn | 3–5 câu, lời của bạn |
| `attack_vector` | Kênh tiếp cận thường gặp (gọi điện, SMS, chat mạng xã hội, email, web…) |
| `impersonated_role` / `impersonated_organization` | Vai và loại đơn vị bị giả (mô tả chung, không tên thật) |
| `requested_action` / `requested_tool` / `payment_channel` | Hành động bị yêu cầu, công cụ/app, kênh thanh toán |
| `scenario_steps` | Trình tự dẫn dắt, mỗi bước 1 câu |
| `url_pattern` | Dạng đường dẫn/domain (mẫu, không phải domain thật) |
| `distinctive_markers` | Dấu hiệu đặc trưng: cụm từ, dạng mã hồ sơ giả, tên app dạng mẫu |
| **Dấu hiệu phổ biến** vs **dấu hiệu hiếm** | Phần nào gần như mọi ca trong họ đều có (đóng góp ít khi so khớp) và phần nào chỉ một nhóm ca có (đóng góp nhiều) — phục vụ trọng số theo độ hiếm |
| **Biến thể thật ngoài đời** | Những chỗ kẻ gian thường đổi (số tài khoản, SĐT, domain, tên cơ quan) và chỗ thường giữ nguyên (kịch bản) → gợi ý cho `hard_positive` |
| **Họ gần giống** | Chiến dịch **cùng họ nhưng khác nhau** về dấu hiệu hiếm → gợi ý cho `hard_negative` |
| Câu hỏi còn mở | Điều nguồn chưa nói rõ |

Cuối file thêm 1 đoạn **"Điểm chung và khác giữa 3 họ"** (để `easy_negative`: cặp thuộc họ khác nhau).

### Xong khi

- [ ] `docs/13_public_warnings.md` có 3 bản tóm tắt đầy đủ các mục trên; ≥ ~10 nguồn tổng cộng, mỗi nguồn có link + ngày.
- [ ] Không có định danh thật, không có đoạn sao chép nguyên văn.
- [ ] Phần "dấu hiệu phổ biến / hiếm" và "biến thể / họ gần giống" đủ cụ thể để người viết W12 sinh được `hard_positive` và `hard_negative` mà không cần tra thêm.
- [ ] Đã gửi cho nhóm (nhất là người sẽ làm W12/W13) và đã đối chiếu với `src/lib/sim/scenarios/*.ts` và `data/seed/cases.seed.json` (ghi chỗ lệch nếu có).

---

## Cách phối hợp với lộ trình triển khai sau audit 26/11

Các mã việc `C-1…C-9`, `046-1…046-5`, `027-*` và quyền sở hữu trong `CONTRACT.md` **vẫn là cơ chế phân công**; không đổi owner chỉ vì lộ trình audit chia công việc thành các phase.

Thứ tự triển khai sản phẩm sau audit:
1. **Foundation/Auth/Seed:** Integrator hoàn tất phần C-2 cần thiết (đặc biệt `jose`, `.env.example`, scripts); Coder B xử lý Auth và seed, đồng thời chỉ rà soát/hoàn thiện schema hiện có theo 046-2. Không thêm `eval_runs` hoặc `practice_sessions` trong scope hiện tại.
2. **AI Adapter/Extraction:** Coder A thực hiện theo `TASK_CODER_A.md` và contract; chỉ chuyển tiếp khi Phase Foundation có cấu hình cần thiết.
3. **Case APIs/Persistence/Matching:** giao đúng owner theo `CONTRACT.md`/kế hoạch giai đoạn 2; không để Coder B hoặc A tự sửa module chưa được giao.
4. **Frontend Integration:** thực hiện sau khi API và persistence tương ứng sẵn sàng.
5. **Evaluation, smoke test và deployment readiness:** ưu tiên luồng P0; W14/W15 chỉ làm sau khi P0 ổn định và còn thời gian.

Đây là **thứ tự phụ thuộc**, không phải thay đổi hợp đồng, không cấp thêm quyền sửa file và không cho phép coder tự chuyển sang phase tiếp theo khi chưa được Integrator xác nhận.

---

## C-8 — Rà soát, merge, giữ `main` xanh (liên tục)

Theo `MERGE_GUIDE.md` mục 3–7. Tóm tắt nhịp của bạn:

- Rà soát PR theo checklist mục 4 (chạy thật + lệnh `grep` bí mật/any/console.log + đọc diff + kiểm tra riêng từng việc).
- **Squash and merge**, xóa nhánh, kiểm tra Vercel deploy và `/api/health`, nhắn nhóm *"main đã lên `<sha>`, rebase đi"*.
- `main` đỏ → **revert trước, sửa sau**.
- **Ưu tiên rà soát:** PR **027-1** (mốc đóng băng schema), rồi 046-2 (nhiều việc chờ). Nhắc 046 chờ lệnh "push đi" trước khi `db:push`.
- Nhận yêu cầu thêm gói/đổi biến môi trường → xử lý theo `MERGE_GUIDE.md` mục 8.
- Chủ động bắt **lỗi phạm vi** (thêm dependency, sửa ngoài danh sách sở hữu, tự điền dữ liệu "thật", hard-code kết quả AI).

### Các quyết định chờ bạn chốt

| Quyết định | Khi nào | Người cung cấp dữ kiện |
|---|---|---|
| `GEMINI_MODEL` chính thức | Sau spike 027-2 | 027 |
| Mô hình xử lý bất đồng bộ (trong request / `after()` / chia nhỏ) | Sau spike 027-2 | 027 |
| Có cài `zod-to-json-schema` không | Khi 027 báo | 027 |
| Chốt schema Tactic Profile (D-1…D-8) | Trên PR 027-1 | 027, 046, bạn |
| Có tắt Supabase Data API không | C-1 | Bạn |
| Có bật `$type<…>()` cho cột JSONB sau khi schema đóng băng | Giai đoạn 2 | 046 |
| Repo private hay public | Khi cần branch protection | Bạn |
| Giá trị `ANALYST_DEMO_EMAIL/PASSWORD` dùng cho A4 | Trước C-4 | Bạn |

---

## C-9 — Xác nhận cổng giai đoạn 1 và chuẩn bị giai đoạn 2

Đối chiếu **đủ cả bốn** (`CONTRACT.md` mục 4):

- [ ] **1.** URL công khai; `/api/health` 200 đọc được DB (Supabase).
- [ ] **2.** Adapter gọi Gemini thật + test mock; mục "Kết quả spike" trong `docs/09_technical_stack.md` đã điền.
- [ ] **3.** Schema Tactic Profile đóng băng (2 phê duyệt + tag `contract/tactic-profile-v1`).
- [ ] **4.** Auth, rate limit, seed chạy được; `typecheck`/`lint`/`test`/`build` xanh trên `main`.

Khi đủ:

```bash
git tag phase1-done && git push origin phase1-done
```

Rồi:
1. Ghi vào kênh nhóm: kết quả cổng, số đo spike, quyết định bất đồng bộ.
2. Cập nhật `development/` cho **giai đoạn 2**: W5, W6 → 027; W9, W10, W11 (giao diện) → 046; W7, W8 phân theo `docs/10_mvp_scope.md` mục 7; W12, W13 chuẩn bị từ `docs/13_public_warnings.md`.
3. Bắt đầu **đề cương slide** (D1) và nháp tờ A4 (D3) — nội dung cuối chỉ viết sau đóng băng tính năng (01/12).
4. Từ 29/11: chuẩn bị kịch bản video và ca mẫu sạch (ảnh rõ nét, đã kiểm tra) cho D2.

---

## Phần việc của bạn sau giai đoạn 1 (nhắc trước)

| Mã | Việc | Ghi chú |
|---|---|---|
| D1 | Slide ≤ 10 trang (PDF) | Viết **sau** đóng băng 01/12; không sửa sau khi nộp; không tuyên bố quá mức |
| D2 | Video ≤ 3 phút (MP4) | Quay trên bản deploy thật; nói rõ dữ liệu synthetic; gọi `/api/health` trước khi quay |
| D3 | Tờ A4 (PDF) | Link, tài khoản demo, 3 bước thử nhanh; **thử đăng nhập đúng tài khoản trước khi nộp** |
| D4 | README + khai báo + zip | Zip không chứa `.env`, không dữ liệu thật; chạy được theo README |
| Q | Kiểm thử đầu-cuối, danh sách lỗi đã biết | Smoke test trên bản deploy |
| — | **Nộp trong ngày 02/12** | Không dựa vào 03/12 |

## Việc **không** làm

- Code tính năng của 027/046 (schema Zod, adapter, schema Drizzle, auth, rate limit, upload, seed…) — để họ làm, bạn chỉ rà soát.
- Mở rộng phạm vi MVP, thêm dịch vụ trả phí, dùng dữ liệu thật.
- Tự merge PR của chính bạn mà không chạy đủ cổng chất lượng.
- Đẩy `db:push` bừa lên DB chung; sửa lịch sử `main`.

## Khi bị kẹt

Dừng và ghi: *đang làm gì, đã thử gì, giả định nào, 2–3 lựa chọn kèm hệ quả* (`AGENTS.md` mục 11). Gặp dịch vụ đòi thẻ tín dụng → dừng và hỏi cả nhóm, không tự nhập.
