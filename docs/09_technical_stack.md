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
| Thu thập nguồn công khai (script) | `robots-parser` (MIT, devDependency) | Kiểm tra robots.txt từng URL cho `scripts/crawl`; chạy local, không nằm trong ứng dụng triển khai |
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
| Thời gian chờ tối đa hàm serverless | Route tạm trên Vercel Preview (`maxDuration = 300`) trả HTTP 200 ở cả 10/30/60/90 giây; **đã chứng minh chạy được ít nhất 90 giây**, chưa đo giới hạn tối đa. [Tài liệu Vercel](https://vercel.com/docs/functions/configuring-functions/duration) ghi Hobby tối đa 300 giây với Fluid Compute. | 30/11/2026 (đo Preview + tài liệu) |
| Độ trễ trích xuất 1 ảnh qua Gemini | `gemini-3.1-flash-lite`: 5/5 thành công, trung vị 2.160 ms, lớn nhất 4.458 ms với PNG synthetic payload 200 KB. | 30/11/2026 (đo cục bộ) |
| Giới hạn tốc độ của model đã chọn | Lỗi 429 thật cho biết **15 yêu cầu/phút trên Free Tier**. Với ngân sách 6 lượt/ca, trần lý thuyết là 2,5 ca/phút hoặc 150 ca/giờ; giới hạn ngày chưa xác minh trong AI Studio. [Bảng giá Google](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite) ghi input/output Free Tier miễn phí. | 30/11/2026 (lỗi API + tài liệu) |
| Quyết định mô hình xử lý bất đồng bộ | **Chưa chốt**: sleep 90 giây chạy được trên Preview, nhưng chưa đo Gemini có ảnh trong function hoặc kiểm tra `after()` sau response. | 30/11/2026 |
| Spike (a): Văn bản ~1.000 ký tự → JSON structured output | 5/5 thành công; trung vị 1.289 ms, lớn nhất 3.910 ms. | 30/11/2026 (đo cục bộ) |
| Spike (b): Ảnh + văn bản → JSON extraction | 5/5 thành công; trung vị 2.160 ms, lớn nhất 4.458 ms. | 30/11/2026 (đo cục bộ) |
| Spike (c): Ảnh → đọc số tài khoản/số tiền/thời gian | 4/5 thành công, 1 HTTP 503; trung vị thành công 1.635 ms, lớn nhất thành công 2.131 ms. | 30/11/2026 (đo cục bộ) |

### Chi tiết phép đo Gemini cục bộ (SDK `@google/genai@3.6.1`)

| Cấu hình | Thành công | Độ trễ thành công (ms) | Token vào/ra mỗi lượt thành công | Ghi chú |
|---|---:|---|---|---|
| Văn bản, schema | 5/5 | 1.289 trung vị; 3.910 lớn nhất | 417 / 55–92 | JSON parse thành công |
| PNG 200 KB, schema | 5/5 | 2.160 trung vị; 4.458 lớn nhất | 1.128 / 107–111 | Raster synthetic 460×320 |
| Ảnh đọc chữ số lần 2 | 4/5 | 1.635 trung vị; 2.131 lớn nhất | 1.157 / 90–100 | Một lần lỗi 503 |
| PNG payload 1 MB, schema | 3/5 | 1.749 trung vị; 2.573 lớn nhất | 1.128 / 107–109 | Hai lần lỗi 429 |
| PNG payload 2 MB, schema | 5/5 sau khi hạn mức mở | 3.420 trung vị; 15.546 lớn nhất | 1.128 / 107–111 | Cùng raster, metadata tăng payload |
| Văn bản, JSON thường (cùng prompt với schema) | 4/5 sau khi hạn mức mở | 2.114 trung vị; 12.485 lớn nhất | 417 / 95–628 | Một lượt bị hủy sau 20 giây; đầu ra biến động lớn hơn |

Ảnh 200 KB, 1 MB, 2 MB được tăng dung lượng bằng metadata PNG synthetic, **raster giữ nguyên**. Phép đo này phản ánh kích thước truyền tải; chưa phản ánh chi phí xử lý ảnh nhiều pixel. Không tính thời gian trả lỗi 429 vào độ trễ thành công.

Lỗi 429 thực tế từ SDK có thuộc tính `status: 429`; `message` chứa JSON với `error.status: "RESOURCE_EXHAUSTED"`, metric giới hạn 15 yêu cầu/phút và thời gian gợi ý chờ lại. Đối tượng lỗi chỉ có các field `name`, `status`, không có `headers` hay `Retry-After` riêng. Adapter phải dừng ngay khi gặp 429. Một lượt đọc chữ số nhận HTTP 503; adapter có thể retry trong ngân sách thời gian. So sánh JSON thường và có schema dùng cùng prompt; schema cho 5/5 kết quả trong 3,91 giây, còn JSON thường có một lượt vượt 20 giây. Đây là mẫu nhỏ, không suy ra hiệu năng tổng thể.

`gemini-2.5-flash` trong `.env.local` trả HTTP 404 (không còn khả dụng cho key hiện tại). `gemini-3.8-flash` có Free Tier trong [bảng giá](https://aistudio.google.com/docs/pricing#gemini-3.8-flash) nhưng lượt kiểm tra thực tế gặp 503 và timeout 35 giây. `gemini-3.1-flash-lite` đã qua live check văn bản, ảnh và cache bộ nhớ; **đề xuất tạm thời** làm `GEMINI_MODEL` cho demo. Timeout 15 giây/lượt, ngân sách tổng 35 giây của adapter chỉ là cấu hình tạm cho đến khi đo Gemini có ảnh trên Vercel Preview.

### Phép đo Vercel Preview

Route tạm `spike/027-2-gemini` chạy trên Preview với `export const maxDuration = 300`, trả JSON gồm thời gian chờ yêu cầu và thời gian thực tế trong function. Mỗi mốc đo một lần bằng HTTP công khai; không có Gemini hoặc DB trong request này.

| Chờ yêu cầu | HTTP | Thời gian trong function | Thời gian HTTP từ máy đo |
|---:|---:|---:|---:|
| 10 giây | 200 | 10.000 ms | 11,53 giây |
| 30 giây | 200 | 30.000 ms | 30,77 giây |
| 60 giây | 200 | 60.001 ms | 60,52 giây |
| 90 giây | 200 | 90.000 ms | 90,76 giây |

Ba Preview PR 027-1/2/3 đều trả trang chính HTTP 200 nhưng `/api/health` trả 503 với `database: "unreachable"`; lỗi DB này không ảnh hưởng phép đo sleep. Chưa đo Gemini có ảnh từ function Preview: route công khai dùng API key server chưa có xác thực nên không được đẩy lên deployment. Cần phương án đo có kiểm soát quyền truy cập trước khi chốt timeout và cơ chế async.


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
