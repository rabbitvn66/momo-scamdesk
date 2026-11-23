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
| Quản lý gói | pnpm | |
| Session | Cookie ký (ví dụ `jose`) | Không dùng thư viện auth nặng |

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

| Biến | Dùng cho |
|---|---|
| `DATABASE_URL` | Supabase Postgres |
| `GEMINI_API_KEY` | Server-only |
| `GEMINI_MODEL` | Tên model |
| `ANALYST_DEMO_EMAIL`, `ANALYST_DEMO_PASSWORD` | Tài khoản demo |
| `SESSION_SECRET` | Ký cookie |
| `RATE_LIMIT_PER_HOUR` | Giới hạn gọi AI/IP/giờ |
| `MAX_UPLOAD_BYTES` | Giới hạn kích thước ảnh sau nén |

## 5. Quy ước hạ tầng

- Một repo, một project Vercel, một database Supabase.
- Không thêm dịch vụ trả phí, không cần thẻ tín dụng. Nếu một dịch vụ yêu cầu thẻ, dừng và hỏi.
- Dependency tối thiểu; mỗi dependency mới ghi vào `README.md`.
- Không dựng cron/worker thường trực; xử lý ngay trong request hoặc chạy-sau-phản-hồi.
- Mọi key ở biến môi trường server; không commit `.env*`.

## 6. Kết quả spike (điền ở W1)

| Mục | Kết quả | Ngày |
|---|---|---|
| Thời gian chờ tối đa hàm serverless | _(điền)_ | |
| Độ trễ trích xuất 1 ảnh qua Gemini | _(điền)_ | |
| Giới hạn tốc độ của model đã chọn | _(điền)_ | |
| Quyết định mô hình xử lý bất đồng bộ | _(điền)_ | |
