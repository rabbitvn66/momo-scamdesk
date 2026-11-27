# ScamDesk

**AI-powered Fraud Intelligence & Response Workspace** — không gian làm việc AI giúp đội Risk/CSKH của fintech biến các báo cáo lừa đảo rời rạc thành hồ sơ có cấu trúc, liên kết các vụ việc theo thủ đoạn, và điều phối xử lý có người phụ trách.

> Dự thi MoMo — chủ đề "Imagine the Future Workspace (Human Centered. AI Powered)".
> Chủ đề sản phẩm: Chống lừa đảo (chính) · Trợ lý AI · An ninh mạng.
> Trạng thái: **đang phát triển**. Hạn nộp 03/12/2026 (mục tiêu nộp 02/12). Repo hiện chứa tài liệu thiết kế; mã nguồn được tạo theo `docs/10_mvp_scope.md`.

## Sản phẩm làm gì

1. **Tiếp nhận:** người báo cáo gửi văn bản và/hoặc ảnh chụp màn hình (dữ liệu synthetic).
2. **AI Case Intelligence:** trích xuất dữ kiện kèm bằng chứng, tạo **Tactic Profile** (vector tiếp cận, vai giả danh, hành động bị yêu cầu, kênh thanh toán, các bước kịch bản, mẫu URL, dấu hiệu đặc trưng).
3. **Cross-case matching:** đề xuất liên kết giữa các ca theo từng trường, có lý do và phản bằng chứng; trùng định danh chính xác là tín hiệu riêng. Analyst xác nhận/từ chối/gỡ liên kết.
4. **Issue-to-Resolution:** AI soạn **Owner Action Package** (bản nháp theo người nhận) để analyst kiểm tra rồi tự gửi qua kênh chính thức. Hệ thống không tự gửi gì.
5. **Simulator (dữ liệu 100% synthetic):** AI đóng vai kẻ lừa đảo để (a) sinh biến thể phục vụ bộ đánh giá và gap report, (b) chế độ luyện tập nhận diện (P1).

Nguyên tắc: AI đề xuất, con người quyết định; bằng chứng trước kết luận; không hứa thu hồi tiền; không tự động hành động trên tài khoản.

## Tài liệu

| File | Nội dung |
|---|---|
| `AGENTS.md` | Quy tắc bắt buộc cho AI coding agent |
| `docs/01_problem_context.md` | Bối cảnh, vấn đề |
| `docs/02_product_idea.md` | Ý tưởng, định vị, điểm khác biệt |
| `docs/03_target_users.md` | Người dùng mục tiêu |
| `docs/04_features.md` | Chức năng và ưu tiên |
| `docs/05_user_journey.md` | Hành trình người dùng, luồng hệ thống |
| `docs/06_ai_design.md` | Thiết kế AI, matching, simulator, đánh giá |
| `docs/07_system_architecture.md` | Kiến trúc, cấu trúc thư mục, API |
| `docs/08_data_design.md` | Dữ liệu, schema DB |
| `docs/09_technical_stack.md` | Stack miễn phí, giới hạn, việc cần xác minh |
| `docs/10_mvp_scope.md` | Phạm vi MVP, danh sách việc W/D, mốc thời gian |
| `docs/11_acceptance_criteria.md` | Tiêu chí chấp nhận |

## Công nghệ (chi phí 0)

Next.js (App Router) + TypeScript (strict) · Zod · Drizzle ORM · Supabase Postgres (free) · Tailwind + shadcn/ui · Gemini API free tier (qua một adapter) · Vitest · Vercel Hobby (deploy).

Chi tiết và các điểm cần xác minh: `docs/09_technical_stack.md`.

## Chạy local

Yêu cầu: Node.js LTS, npm.

```bash
npm install
cp .env.example .env.local     # điền biến môi trường bên dưới
npm run db:push                # tạo bảng trên Supabase
npm run db:seed                # nạp dữ liệu synthetic (có nhãn)
npm run dev                    # http://localhost:3000
```

### Biến môi trường

| Biến | Mô tả |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối Supabase Postgres (cổng 6543 pooler trên Vercel) |
| `GEMINI_API_KEY` | Khóa API Gemini (chỉ phía server) |
| `GEMINI_MODEL` | Tên model dùng cho trích xuất/so sánh (đặt qua biến, không hardcode) |
| `SESSION_SECRET` | Khóa ký cookie phiên (>= 32 ký tự) |
| `ANALYST_DEMO_EMAIL` / `ANALYST_DEMO_PASSWORD` | Tài khoản demo cho analyst (mật khẩu >= 8 ký tự) |
| `RATE_LIMIT_PER_HOUR` | Giới hạn lượt gọi AI theo IP/giờ (mặc định 20) |
| `MAX_UPLOAD_BYTES` | Kích thước tối đa tệp tải lên sau nén (mặc định 2097152 byte ~ 2MB) |

Không commit `.env*`.

### Scripts

| Script | Lệnh | Việc |
|---|---|---|
| `dev` | `npm run dev` | Khởi chạy máy chủ phát triển Next.js |
| `build` | `npm run build` | Biên dịch bản dựng sản xuất |
| `start` | `npm run start` | Khởi chạy bản dựng sản xuất |
| `typecheck` | `npm run typecheck` | Kiểm tra lỗi kiểu TypeScript (`tsc --noEmit`) |
| `lint` | `npm run lint` | Kiểm tra cú pháp và quy chuẩn mã nguồn (`eslint .`) |
| `test` | `npm run test` | Chạy bộ kiểm thử tự động Vitest |
| `test:e2e` | `npm run test:e2e` | Chạy kiểm thử đầu-cuối Playwright |
| `db:push` | `npm run db:push` | Áp dụng trực tiếp schema lên Supabase qua drizzle-kit |
| `db:generate`| `npm run db:generate` | Tạo migration SQL mới |
| `db:verify` | `npm run db:verify` | Kiểm tra kết nối trực tiếp đến Supabase Postgres |
| `db:seed` | `npm run db:seed` | Nạp dữ liệu ca nền synthetic vào DB |
| `sim:variants` | `npm run sim:variants` | Sinh biến thể kịch bản (hard positive/negative) |
| `eval:run` | `npm run eval:run` | Chạy đánh giá matching trên các cặp có nhãn |
| `gap:report` | `npm run gap:report` | Xuất báo cáo biến thể qua mặt được matching |
| `cleanup:files` | `npm run cleanup:files` | Xóa các tệp ảnh đính kèm đã quá hạn lưu trữ |

## Cấu trúc thư mục

```text
project/
├── AGENTS.md
├── README.md
├── docs/
├── src/
│   ├── app/            # routes (trang + API)
│   ├── components/     # UI components
│   ├── lib/
│   │   ├── ai/         # adapter, prompts, schemas, extract/compare/package
│   │   ├── matching/   # normalize, retrieval, scoring, pipeline
│   │   ├── db/         # schema, client, queries
│   │   ├── sim/        # scenarios, variants, persona
│   │   └── eval/       # cặp đánh giá, chỉ số
│   └── tests/
└── scripts/            # seed, sim:variants, eval:run, gap:report, db-verify
```

## Dữ liệu và giới hạn

- **Toàn bộ dữ liệu demo là synthetic**, gắn `is_synthetic = true` và nhãn trong giao diện. Định danh giả dùng tiền tố `DEMO` và domain `.example`. Không dùng dữ liệu cá nhân thật.
- Nhãn trong bộ đánh giá do nhóm tự gán, quy mô nhỏ (~20 cặp); kết quả mang tính khám phá, **không phải benchmark đại diện** và không suy ra hiệu quả thực tế tại MoMo.
- Mẫu Owner Action Package là **mẫu minh họa nội bộ**, chưa được bất kỳ tổ chức nào xác minh.
- ScamDesk không xác định chắc chắn một cá nhân/tài khoản là tội phạm, không chứng minh biên lai giả chỉ bằng hình ảnh, không thay thế quy trình của ngân hàng/ví/cơ quan chức năng, không tích hợp hệ thống MoMo thật.
- Bản miễn phí của nhà cung cấp LLM có thể giới hạn tốc độ và có thể dùng dữ liệu để cải thiện sản phẩm của họ; vì vậy chỉ gửi dữ liệu synthetic.

## Khai báo tài sản, thư viện, công cụ AI (bắt buộc theo yêu cầu cuộc thi)

### 1. Công cụ AI đã dùng

| Công cụ | Nhà cung cấp | Mục đích sử dụng |
|---|---|---|
| Google Gemini API (Free tier) | Google | Trích xuất dữ kiện, tạo Tactic Profile, đối soát trường tự do, sinh biến thể giả lập |
| Gemini / Claude Code | Google / Anthropic | Hỗ trợ lập trình, sinh khung sườn mã nguồn và tài liệu thiết kế |

### 2. Thư viện mã nguồn mở (Dependencies)

| Thư viện | Phiên bản | Giấy phép | Mục đích |
|---|---|---|---|
| `next` | ^15.5.7 | MIT | Web framework (App Router, Server Components & Route Handlers) |
| `react` / `react-dom` | ^19.1.2 | MIT | Thư viện giao diện người dùng |
| `drizzle-orm` | ^0.45.4 | Apache-2.0 | TypeScript ORM kết nối cơ sở dữ liệu PostgreSQL |
| `postgres` (postgres-js) | ^3.4.9 | MIT | Client kết nối cơ sở dữ liệu Supabase Postgres |
| `@google/genai` | ^3.6.1 | Apache-2.0 | SDK chính thức gọi mô hình Google Gemini |
| `jose` | ^6.0.8 | MIT | Ký và xác thực JSON Web Token / Cookie phiên |
| `zod` | ^3.25.76 | MIT | Schema validation ở các ranh giới: env, API, LLM output |
| `clsx` / `tailwind-merge` | ^2.1.1 / ^3.0.1 | MIT | Tiện ích xử lý và kết hợp className Tailwind CSS |
| `lucide-react` | ^0.475.0 | ISC | Bộ biểu tượng icon giao diện |
| `drizzle-kit` (dev) | ^0.30.4 | Apache-2.0 | Công cụ quản lý migration schema cho Drizzle |
| `typescript` (dev) | ^5.7.3 | Apache-2.0 | Trình biên dịch TypeScript tĩnh |
| `vitest` (dev) | ^3.2.7 | MIT | Khung kiểm thử tự động (Unit Tests) |
| `@playwright/test` (dev) | ^1.50.1 | Apache-2.0 | Khung kiểm thử giao diện đầu-cuối (E2E Smoke Tests) |
| `tailwindcss` (dev) | ^3.4.19 | MIT | CSS framework xây dựng giao diện |
| `eslint` / `eslint-config-next` (dev) | ^9.20.1 / ^15.5.7 | MIT | Công cụ kiểm tra chất lượng mã nguồn |
| `tsx` (dev) | ^4.19.2 | MIT | Trình chạy TypeScript không cần compile trước cho scripts |

### 3. Tài sản có sẵn (Font, Icon, Dữ liệu mẫu)

- **Icons:** `lucide-react` (giấy phép ISC).
- **Phông chữ:** Inter / Sans-serif mặc định của hệ thống.
- **Dữ liệu kịch bản & cặp đánh giá:** Do nhóm tự biên soạn và sinh qua kịch bản simulator, sử dụng 100% định danh hư cấu (`DEMO-*`, `.example`).

## Demo

- URL: _(cập nhật sau khi deploy)_
- Tài khoản analyst demo: `analyst@scamdesk.example` / `demo_analyst_password_2026`
- Người báo cáo: không cần đăng nhập, truy cập `/report`.

## Nhóm phát triển

3 thành viên — Phân luồng mặc định xem `docs/10_mvp_scope.md`.
