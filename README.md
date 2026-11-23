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

## Chạy local (dự kiến sau khi hoàn thành W1–W2)

Yêu cầu: Node.js LTS (xác nhận phiên bản khi khởi tạo dự án), pnpm.

```bash
pnpm install
cp .env.example .env.local     # điền biến môi trường bên dưới
pnpm db:push                   # tạo bảng trên Supabase
pnpm db:seed                   # nạp dữ liệu synthetic (có nhãn)
pnpm dev                       # http://localhost:3000
```

### Biến môi trường

| Biến | Mô tả |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối Supabase Postgres (pooler 6543 trên Vercel) |
| `GEMINI_API_KEY` | Khóa API Gemini (chỉ phía server) |
| `GEMINI_MODEL` | Tên model dùng cho trích xuất/so sánh (đặt qua biến, không hardcode) |
| `ANALYST_DEMO_EMAIL` / `ANALYST_DEMO_PASSWORD` | Tài khoản demo cho analyst |
| `SESSION_SECRET` | Khóa ký cookie phiên |
| `RATE_LIMIT_PER_HOUR` | Giới hạn lượt gọi AI theo IP/giờ |

Không commit `.env*`.

### Scripts (dự kiến)

| Script | Việc |
|---|---|
| `pnpm dev` / `build` / `start` | Chạy/biên dịch Next.js |
| `pnpm typecheck` / `lint` / `test` | Kiểm tra mã |
| `pnpm db:push` / `db:seed` | Schema và dữ liệu synthetic |
| `pnpm sim:variants` | Sinh biến thể kịch bản (hard positive/negative) |
| `pnpm eval:run` | Chạy đánh giá matching trên các cặp có nhãn |
| `pnpm gap:report` | Xuất báo cáo biến thể qua mặt được matching |

## Cấu trúc thư mục dự kiến

```text
project/
├── AGENTS.md
├── README.md
├── docs/
├── src/
│   ├── app/            # routes (trang + API)
│   ├── components/
│   ├── lib/
│   │   ├── ai/         # adapter, prompts, schemas, extract/compare/package
│   │   ├── matching/   # normalize, retrieval, scoring, explain
│   │   ├── db/         # schema, client, queries
│   │   ├── sim/        # scenarios, variants, persona, practice
│   │   └── eval/       # cặp đánh giá, chỉ số
│   └── tests/
└── scripts/            # seed, sim:variants, eval:run, gap:report
```

## Dữ liệu và giới hạn

- **Toàn bộ dữ liệu demo là synthetic**, gắn `is_synthetic = true` và nhãn trong giao diện. Định danh giả dùng tiền tố `DEMO` và domain `.example`. Không dùng dữ liệu cá nhân thật.
- Nhãn trong bộ đánh giá do nhóm tự gán, quy mô nhỏ (~20 cặp); kết quả mang tính khám phá, **không phải benchmark đại diện** và không suy ra hiệu quả thực tế tại MoMo.
- Mẫu Owner Action Package là **mẫu minh họa nội bộ**, chưa được bất kỳ tổ chức nào xác minh.
- ScamDesk không xác định chắc chắn một cá nhân/tài khoản là tội phạm, không chứng minh biên lai giả chỉ bằng hình ảnh, không thay thế quy trình của ngân hàng/ví/cơ quan chức năng, không tích hợp hệ thống MoMo thật.
- Bản miễn phí của nhà cung cấp LLM có thể giới hạn tốc độ và có thể dùng dữ liệu để cải thiện sản phẩm của họ; vì vậy chỉ gửi dữ liệu synthetic.

## Khai báo tài sản, thư viện, công cụ AI (bắt buộc theo đề — cập nhật khi nộp)

**Công cụ AI đã dùng**

| Công cụ | Mục đích |
|---|---|
| Gemini API (free tier) | Trích xuất, so sánh trường, soạn nháp, simulator trong sản phẩm |
| _(điền)_ | AI hỗ trợ viết code / tài liệu |

**Thư viện mã nguồn mở**: _(điền từ `package.json` khi nộp; ghi giấy phép nếu cần)_

**Tài sản có sẵn (font, icon, hình ảnh, template)**: _(điền; ghi nguồn và quyền sử dụng)_

**Dữ liệu**: synthetic do nhóm tạo, một phần được sinh bởi simulator; ghi `dataset_version` trong báo cáo đánh giá.

## Demo

- URL: _(điền sau khi deploy)_
- Tài khoản analyst: _(điền email/mật khẩu demo)_
- Người báo cáo: không cần đăng nhập, dùng trang `/report`.

## Nhóm

3 thành viên. Phân luồng mặc định xem `docs/10_mvp_scope.md`.
