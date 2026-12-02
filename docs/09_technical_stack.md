# 09. Technical Stack

> Đồng bộ implementation ngày 02/12/2026. Giữ một codebase TypeScript và chi phí mục tiêu bằng 0; không thêm dịch vụ hoặc dependency trong đợt chốt. Các điều khoản, quota của dịch vụ và tình trạng deployment phải được kiểm tra trên project thực tế.

## 1. Công nghệ trong repo

| Tầng | Triển khai hiện tại | Nguồn trong repo |
|---|---|---|
| Framework | Next.js 15.5.29 App Router, React 19.1.2 | `package-lock.json`, `src/app/` |
| Ngôn ngữ | TypeScript strict | `tsconfig.json` |
| Giao diện | Tailwind CSS, Lucide, component viết trong repo; Be Vietnam Pro, fallback system-ui/sans-serif | `src/components/`, `src/app/layout.tsx` |
| Schema | Zod 3.25.76 ở ranh giới env/API/LLM | `src/lib/config/env.ts`, `src/lib/ai/schemas/` |
| DB | PostgreSQL/Supabase, Drizzle ORM 0.45.4, postgres-js 3.4.9 | `src/lib/db/` |
| Migration | drizzle-kit 0.30.6; SQL trong `drizzle/` | `drizzle.config.ts`, `drizzle/0003_drill_assignments.sql` |
| AI | SDK `@google/genai` 3.6.1, model từ env, một adapter có cache/quota/validation/audit | `src/lib/ai/adapter.ts`, `llm-client.ts` |
| Session | JWT HS256 qua jose 6.2.18; ba vai trò, cookie trung tính | `src/lib/auth/session.ts` |
| Kiểm thử | Vitest 3.2.7; Playwright 1.65.1 cho toàn suite, có mobile và auth | `src/tests/`, `e2e/` |
| Scripts | tsx; regression dùng `node --import tsx` | `package.json`, `scripts/` |
| Quản lý gói | npm và `package-lock.json`, cài bằng `npm ci` | `README.md` |
| Triển khai | GitHub → Vercel Preview; cấu hình server qua env | `AGENTS.md` §12 |

Không có dependency shadcn/ui hoặc thư viện auth bổ sung. `robots-parser` chỉ dùng cho scripts thu thập nguồn; không có crawler chạy nền trong ứng dụng. Giấy phép từng thư viện đã được đối chiếu metadata package và liệt kê trong README; riêng postgres-js là **Unlicense**, drizzle-kit là **MIT**.

Đợt chốt nâng `next` và `eslint-config-next` cùng lên 15.5.29 để nhận bản vá. Không tự chạy `npm audit fix --force`: advisory còn lại và giới hạn nâng major (gồm Zod) phải được báo trong bàn giao, không giấu bằng cách thay đổi schema ngoài phạm vi.

## 2. Cấu hình server

Danh sách hiện tại đã được owner mở rộng cho ba vai trò, thay cho ghi chú “đúng 8 biến” của snapshot cũ:

| Biến | Mục đích |
|---|---|
| `DATABASE_URL` | Kết nối PostgreSQL, cấu hình transaction pooler phù hợp cho serverless. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Khóa và tên model thực tế được cấp quyền; chỉ server. |
| `SESSION_SECRET` | Ký JWT, tối thiểu 32 ký tự; dùng giá trị ngẫu nhiên riêng. |
| `USER_DEMO_EMAIL`, `USER_DEMO_PASSWORD` | Vai trò user. |
| `ANALYST_DEMO_EMAIL`, `ANALYST_DEMO_PASSWORD` | Vai trò analyst. |
| `ADMIN_DEMO_EMAIL`, `ADMIN_DEMO_PASSWORD` | Vai trò admin điều khiển diễn tập. |
| `RATE_LIMIT_PER_HOUR` | Số nguyên dương, mặc định 20. |
| `MAX_UPLOAD_BYTES` | Số nguyên dương, mặc định 2097152. |

Cặp email/password phải đầy đủ, các email không trùng nhau. Không có secret/credential/model mặc định trong code. `.env.example` chỉ chứa mẫu synthetic công khai; không dùng khóa ký mẫu khi deploy. Build có thể chạy khi chưa có cấu hình runtime vì validation và DB connection được khởi tạo lười.

`BASE_URL`, `E2E_WITH_DB`, `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` phục vụ kiểm thử tùy môi trường, không phải cấu hình bắt buộc của sản phẩm. Test local có thể dùng khóa phiên tạm; test đăng nhập thật vẫn cần tài khoản và DB thật. Không sử dụng khóa tạm để truy cập deployment ngoài.

## 3. Xử lý lỗi, hạn mức và lưu trữ

- Lời gọi Gemini có timeout mặc định 15 giây/lần, ngân sách tổng 35 giây trong client; retry giới hạn và dừng khi gặp quota 429. Một số nghiệp vụ đặt timeout ngắn hơn. Đây là cấu hình code, không phải cam kết độ trễ hạ tầng.
- Adapter cache theo hash input/prompt, xác thực lại cache bằng Zod; quota và usage nằm trong DB. Lỗi DB không được giả định còn quota AI.
- Luồng tạo ca hiện **đợi trích xuất trong request** rồi trả review. Không có tác vụ nền/`after()`/worker được dựa vào để tiếp tục sau response.
- Trích xuất thất bại chuyển `degraded`, cho nhập tay. Gói đề nghị, bản tin, giải thích và feedback có fallback theo nghiệp vụ. Kịch bản diễn tập ba lượt được duyệt sẵn; không quảng bá rằng LLM tự sinh tình huống trực tiếp khi code chỉ dùng `TRAINING_STEPS`.
- PostgreSQL dùng kết nối lười, `prepare:false`, `max:1`. Ảnh nén lưu `bytea`, có hạn xóa và script cleanup; không yêu cầu cron.
- `/api/health` chỉ trả trạng thái/thời điểm; chẩn đoán chi tiết dành cho analyst và không trả giá trị env. Lỗi được thông báo tiếng Việt; raw DB/SDK Error không được ghi vào log ứng dụng.
- Chỉ dùng dữ liệu synthetic. Mức miễn phí/quota có thể thay đổi; không bật thanh toán, thẻ tín dụng hoặc dịch vụ trả phí để vượt hạn mức. Nếu hết quota, dùng fallback và báo rõ trạng thái.

## 4. Tình trạng implementation và bằng chứng

| Hạng mục | Đã có trong code | Cần xác minh theo môi trường |
|---|---|---|
| Auth | JWT ký/xác minh, unified login, role guards, throttle/audit, matrix tests | Ba tài khoản đã đặt trong Preview và đăng nhập được. |
| Ca và matching | Persistence, reporter token, trích xuất, evidence verification, retrieval/scoring, quyết định analyst | DB/migration/seed và gọi Gemini thực tế. |
| Precheck/lookup | Luật xác định, truy vấn chỉ báo đủ điều kiện, phản hồi tối thiểu | Dữ liệu chỉ báo và hành vi khi DB lỗi. |
| Bản tin/bảo mật | Trang và API, duyệt xuất bản, hàng đợi, report công khai | Phân quyền và thao tác trên Preview. |
| Diễn tập | Bảng assignment, admin kích hoạt/hủy pending, analyst nhận/làm, reveal và kết quả | Migration 0003, hai phiên trình duyệt và persistence kết quả. |
| Bộ đánh giá | Scripts variants/eval/gap report, regression có baseline | Chạy lệnh thật, đọc số pass/fail/skip; không coi mock là kết quả live. |
| Triển khai | Repo tích hợp Vercel theo quy tắc §12 | SHA/Preview URL, `/api/health`, mobile và các luồng thuộc đợt chốt. |

Các ghi chú cũ rằng adapter chưa gọi Gemini, case API chưa lưu, practice echo, lookup trả mặc định hoặc cookie là chuỗi cố định đã được thay thế bằng implementation trên. Không có bảng `eval_runs`/`practice_sessions` mới được thêm; diễn tập lưu `drill_assignments`, kết quả đánh giá matching do scripts xuất theo cơ chế hiện có.

## 5. Kết quả spike lịch sử và giới hạn sử dụng

Ghi chú của nhóm ngày 30/11/2026 từng ghi nhận:

| Phép đo lịch sử | Kết quả đã ghi trong tài liệu cũ |
|---|---|
| Gemini văn bản với schema | 5/5 thành công; trung vị 1.289 ms, lớn nhất 3.910 ms. |
| Gemini ảnh PNG synthetic 200 KB với schema | 5/5 thành công; trung vị 2.160 ms, lớn nhất 4.458 ms. |
| Đọc chữ số ảnh lần hai | 4/5 thành công, một HTTP 503; trung vị thành công 1.635 ms. |
| Function Preview chỉ chờ, không Gemini/DB | HTTP 200 ở 10/30/60/90 giây; chỉ chứng minh mốc 90 giây trong deployment thử đó. |

Đây là **bản ghi lịch sử của nhóm**, không được chạy lại hoặc xác nhận là còn đúng chỉ bằng cập nhật tài liệu này. Raster ảnh trong phép đo payload giữ nguyên khi thêm metadata; mẫu nhỏ không phản ánh ảnh nhiều pixel hoặc tải thực tế. Không dùng model/quota/điều khoản ở bản ghi cũ làm mặc định hiện tại. Cần kiểm tra model được cấp quyền trong `GEMINI_MODEL`, quota project và deployment cuối; kết quả runtime cuối được ghi trong báo cáo bàn giao cùng SHA/URL.

## 6. Chạy, triển khai và nộp

Hướng dẫn npm, ba tài khoản mẫu, thông báo chương trình diễn tập và demo hai trình duyệt nằm trong [README](../README.md). Áp dụng migration và seed riêng; push Git không tự thay đổi DB. `--refresh-content` giữ quyết định/historical links/packages, vì vậy rà lại trích dẫn cũ hoặc dùng database demo sạch.

Gate: `npm run typecheck && npm run lint && npm run test && npm run build && npm run regression:rules && npm run e2e:new`. `e2e:new` chạy toàn bộ suite, có các bài mock và bài live với skip rõ ràng khi thiếu cấu hình. Build cần tải/cache Be Vietnam Pro từ `next/font/google`.

Nhánh `final/polish` chỉ tạo Preview; không merge main trong đợt này. Khi nộp, dùng lệnh đóng ZIP trong README: loại `.env*` (kể cả mẫu), `.git`, `node_modules`, `.next`, báo cáo test, `__MACOSX`, `.DS_Store`. Người nhận tạo `.env.local` riêng từ bảng cấu hình; không đưa secret vào ZIP hoặc chat.
