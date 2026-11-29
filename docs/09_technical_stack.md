# 09. Technical Stack

Ràng buộc: **chi phí 0 đồng**, nhóm 3 người, ~3 giờ/ngày/người, có AI agent hỗ trợ code. Chọn **một ngôn ngữ (TypeScript), một codebase, một chỗ deploy**.

## 1. Stack đã chốt

| Tầng | Công nghệ | Ghi chú |
|---|---|---|
| Ngôn ngữ | TypeScript (`strict`) | Một ngôn ngữ cho UI, API, script |
| Framework | Next.js (App Router) | Full-stack trong một repo |
| Kiểm tra schema | Zod | Schema = nguồn sự thật cho kiểu dữ liệu và đầu ra LLM |
| Database | Supabase Postgres (free) | Truy cập qua postgres-js và Drizzle ORM |
| ORM | Drizzle (`drizzle-orm`, `drizzle-kit`) | Chọn một ORM, không dùng song song Prisma |
| UI | Tailwind CSS + shadcn/ui | Responsive, tiếng Việt |
| LLM | Gemini API (free tier), qua SDK chính thức | Tên model qua biến `GEMINI_MODEL`; bọc sau adapter để đổi nhà cung cấp |
| Kiểm thử | Vitest (unit), Playwright (một smoke test) | Playwright chỉ cho một luồng đầu-cuối |
| Chạy script | `tsx` | `seed`, `sim:variants`, `eval:run`, `gap:report` |
| Deploy | Vercel Hobby | Xem lưu ý bên dưới |
| Quản lý gói | **npm** | Theo `docs/development/CONTRACT.md` và `package-lock.json`; các tài liệu/README cũ ghi pnpm là chưa cập nhật |
| Session | Cookie ký/xác minh bằng secret (theo CONTRACT) | Không dùng thư viện auth nặng; package triển khai phải được xác nhận và không tự ý thêm dependency |

> Tên package, phiên bản chính xác: xác nhận khi cài đặt ở W1 (đừng dựa vào bản ghi nhớ).

## 2. Công cụ phụ trợ (miễn phí)

Git/GitHub · VS Code · OBS Studio (quay video) · Google Slides hoặc Canva free (slide) · Google Docs → PDF (tờ A4). Mọi công cụ AI đã dùng phải khai báo trong `README.md`.

## 3. Giới hạn của hạ tầng miễn phí và cách xử lý

| Rủi ro | Hệ quả | Cách xử lý |
|---|---|---|
| Hạn mức/tốc độ của Gemini free tier thấp và có thể thay đổi | Giám khảo dùng nhiều có thể làm hết lượt gọi | Cache theo hash, rate limit theo IP, tối đa ~6 lần gọi/ca, ca mẫu dựng sẵn, chế độ `degraded` + nhập tay |
| Bản miễn phí có thể dùng dữ liệu để cải thiện sản phẩm nhà cung cấp | Rủi ro riêng tư nếu gửi dữ liệu thật | **Chỉ synthetic** |
| Backend miễn phí kiểu "ngủ khi rảnh" (ví dụ Render free) khởi động chậm hàng chục giây | Giám khảo vào đúng lúc server ngủ | Tránh; dùng serverless của Vercel |
| Một số nền tảng đã bỏ gói miễn phí (ví dụ Railway), một số tính phí từ phút đầu (ví dụ Fly.io) | Phát sinh chi phí | Không dùng |
| Vercel Hobby dành cho mục đích cá nhân, phi thương mại | Có thể không phù hợp nếu bị xem là dự án thương mại | Xác nhận điều khoản hiện hành và thể lệ cuộc thi |
| Supabase free (dung lượng nhỏ, kết nối qua pooler 6543) | Đảm bảo connection limit phù hợp với serverless | Sử dụng connection pooler cổng 6543; ảnh nén nhỏ, xóa theo hạn |
| Thời gian chờ tối đa của hàm serverless (Hobby) | Lời gọi vision dài có thể bị cắt | **Spike ở W1**; nếu ngắn, dùng chạy-sau-phản-hồi hoặc chia nhỏ lời gọi |

## 3b. Việc phải xác minh trước/trong W1

1. Thời gian chờ tối đa của hàm serverless trên Vercel Hobby (đọc tài liệu hiện hành, **đo thực tế** với một ảnh + Gemini).
2. Giới hạn tốc độ/ngày hiện hành của **đúng model** dự định dùng (xem trang rate limits trong Google AI Studio).
3. Điều khoản Vercel Hobby có phù hợp với bản demo dự thi.
4. Giới hạn dung lượng/tính năng hiện hành của Supabase free.
5. Tên package/phiên bản của SDK Gemini, Drizzle, driver postgres-js, Next.js tại thời điểm cài.
6. Thể lệ cuộc thi: giới hạn dùng công cụ AI, quy định về dữ liệu, thời điểm chốt nộp chính xác (đến giờ nào 03/12), kênh nộp.

Ghi kết quả vào mục "Kết quả spike" cuối file này khi có.

## 4. Biến môi trường

Danh sách hợp đồng chính thức gồm đúng **8 biến** theo `docs/development/CONTRACT.md` mục 2.1:

| Biến | Dùng cho |
|---|---|
| `DATABASE_URL` | Supabase Postgres |
| `GEMINI_API_KEY` | Server-only; không có tiền tố `NEXT_PUBLIC_` |
| `GEMINI_MODEL` | Tên model, không hardcode |
| `SESSION_SECRET` | Ký cookie, tối thiểu 32 ký tự |
| `ANALYST_DEMO_EMAIL` | Email tài khoản analyst demo |
| `ANALYST_DEMO_PASSWORD` | Mật khẩu tài khoản analyst demo |
| `RATE_LIMIT_PER_HOUR` | Giới hạn lượt gọi AI theo IP/giờ |
| `MAX_UPLOAD_BYTES` | Kích thước tối đa ảnh sau nén |

**Lệch triển khai cần xử lý theo quyền sở hữu trong CONTRACT:** `src/lib/config/env.ts` và `.env.example` hiện vẫn dùng `ANALYST_PASSWORD` cùng `NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_IS_DEMO`, thay vì hợp đồng 8 biến. `env.ts` hiện cũng không khai báo `ANALYST_DEMO_EMAIL`, `ANALYST_DEMO_PASSWORD`, `RATE_LIMIT_PER_HOUR`, `MAX_UPLOAD_BYTES` theo contract. Đây là việc cần integrator/046 xử lý theo contract; không tự thêm các biến này vào danh sách chuẩn. `src/lib/auth/session.ts` chưa dùng `SESSION_SECRET` để ký cookie, cần xử lý cùng phần auth.

## 5. Quy ước hạ tầng

- Một repo, một project Vercel, một database Supabase.
- Không thêm dịch vụ trả phí, không cần thẻ tín dụng. Nếu một dịch vụ yêu cầu thẻ, dừng và hỏi.
- Dependency tối thiểu; mỗi dependency mới ghi vào `README.md`.
- Không dựng cron/worker thường trực; xử lý ngay trong request hoặc chạy-sau-phản-hồi.
- Mọi key ở biến môi trường server; không commit `.env*`.

## 6. Kết quả spike và xác minh triển khai

Tại lần rà soát repo ngày 26/11/2026, bảng spike W1 dưới đây **chưa có kết quả được ghi nhận trong tài liệu**. Không suy diễn rằng các giới hạn hoặc deployment đã được kiểm chứng chỉ từ việc có package/cấu hình trong repo.

| Mục | Kết quả | Ngày |
|---|---|---|
| Thời gian chờ tối đa hàm serverless | Theo [tài liệu Vercel](https://vercel.com/docs/functions/configuring-functions/duration), Hobby tối đa 300 giây khi bật Fluid Compute; 60 giây khi tắt. **Chưa đo trên Preview của dự án** nên chưa xác nhận cấu hình thực tế. | 30/11/2026 (đọc tài liệu) |
| Độ trễ trích xuất 1 ảnh qua Gemini | _(điền)_ | |
| Giới hạn tốc độ của model đã chọn | _(điền)_ | |
| Quyết định mô hình xử lý bất đồng bộ | _(điền)_ | |
| Spike (a): Văn bản ngắn → JSON structured output | _(điền)_ | |
| Spike (b): Ảnh + văn bản → JSON extraction | _(điền)_ | |
| Spike (c): Ảnh → đọc số tài khoản/số tiền/thời gian | _(điền)_ | |


## 7. Trạng thái thực tế trong repo (26/11/2026)

| Hạng mục | Bằng chứng trong repo | Kết luận |
|---|---|---|
| Package manager | Có `package-lock.json`; `package.json` có scripts npm | Dùng npm theo contract. README và comment trong scripts còn hướng dẫn/ghi pnpm; integrator cần đồng bộ riêng |
| Next.js / TypeScript / Drizzle / postgres-js / Zod | Có trong `package.json` và source | Đã có dependency và khung tích hợp |
| Supabase | `db/client.ts` cấu hình postgres-js, pooler transaction, `prepare: false`, `max: 1` | Cấu hình kết nối đã có; chưa chứng minh deployment/DB production đang hoạt động |
| Gemini | Có `@google/genai` trong dependencies, nhưng `src/lib/ai/adapter.ts` vẫn trả `degraded` | Chưa tích hợp gọi Gemini thật trong code hiện tại |
| Auth | Có `src/lib/auth/session.ts` | Cookie hiện dùng chuỗi cố định, chưa ký/xác minh bằng `SESSION_SECRET`; chưa đạt yêu cầu an toàn để deploy công khai |
| API/persistence | Có Route Handlers và Drizzle queries | Case POST chưa lưu DB; case PATCH chưa cập nhật; practice echo; lookup trả mặc định; cần hoàn thiện và kiểm thử đầu-cuối |
| Vitest / Playwright | Có dependency, config và test files | Có nền tảng kiểm thử; phải chạy test để xác nhận trạng thái xanh |
| Vercel | Được chọn làm nền tảng deploy trong tài liệu | Chưa có bằng chứng URL deploy hoặc kết quả `/api/health` trong repo |
| Spike W1 | Mục 6 chưa được điền | Chưa xác nhận timeout, độ trễ, quota hoặc cơ chế async |

**Việc đồng bộ tài liệu còn lại:** `README.md` vẫn hướng dẫn `pnpm install`, `pnpm db:push`, `pnpm dev` và ghi `pnpm` là yêu cầu. Theo contract, integrator cần đổi các lệnh này sang `npm` trước khi đóng gói bài nộp. Không thay đổi `package.json`/lockfile để quay lại pnpm.


## 8. Các sai lệch cần xử lý trước khi coi stack là sẵn sàng

1. **Auth là blocker bảo mật:** `src/lib/auth/session.ts` hiện chấp nhận cookie có tiền tố `valid_analyst_` và đặt một giá trị cố định; chưa ký/xác minh chữ ký. Không đưa bản hiện tại lên môi trường công khai có dữ liệu hoặc người dùng thật.
2. **Environment contract chưa khớp:** `env.ts` và `.env.example` chưa dùng đúng 8 biến đã chốt tại `docs/development/CONTRACT.md`. Sửa theo đúng quyền sở hữu file, không tự mở rộng contract.
3. **API chưa đồng nghĩa persistence:** case POST/PATCH, practice và lookup còn stub; cần hoàn thiện query, validation, authorization và audit trước khi demo các luồng này như chức năng chạy thật.
4. **Gemini chưa hoạt động:** có SDK không chứng minh đã tích hợp. Chỉ xác nhận sau khi adapter gọi model thật qua `generateStructured`, validate Zod, xử lý timeout/quota/degraded và có test.
5. **README chưa thống nhất package manager:** đổi các lệnh `pnpm` sang `npm` theo `package-lock.json` và contract trước khi đóng gói.
6. **Hạ tầng chưa được xác minh:** chưa có bằng chứng deploy URL, DB production, quota/latency spike hay smoke test trên deploy. Ghi kết quả thực tế vào mục 6; không suy diễn từ dependency hoặc config.

Các điểm trên là phát hiện từ snapshot repo ngày 26/11/2026, không phải xác nhận rằng chúng đã được sửa sau snapshot.
