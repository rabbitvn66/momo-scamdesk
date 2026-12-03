# MORI — Không gian làm việc an ninh ứng dụng AI

**Human Centered. AI Powered.** Mori hỗ trợ đội ngũ fintech tiếp nhận tín hiệu rủi ro, điều tra mối liên hệ giữa các vụ việc, phối hợp xử lý sự cố và tập luyện phòng vệ. **AI tổng hợp bằng chứng và đề xuất; con người xác minh và ra quyết định.**

**Sản phẩm trực tuyến:** [https://mori-ai.vercel.app](https://mori-ai.vercel.app) · **Đăng nhập:** `/login` · **Mã nguồn:** [rabbitvn66/mori](https://github.com/rabbitvn66/mori)

> **Phạm vi thực tế:** Đây là ứng dụng web triển khai trực tuyến, lưu trạng thái công việc trên PostgreSQL và có quy trình xử lý theo vai trò. Môi trường dự thi sử dụng **dữ liệu giả lập (synthetic)**. Mori không kết nối hệ thống MoMo/ngân hàng, không thực hiện giao dịch hay tự chặn tài khoản. Đường dẫn và tài khoản trên bản triển khai phải được kiểm tra trực tiếp trước khi nộp; tài khoản mẫu ở `.env.example` không mặc nhiên là tài khoản Production.

## 1. Vấn đề, người dùng và cách AI tạo giá trị

Trong môi trường fintech, báo cáo lừa đảo, tín hiệu từ giao dịch và sự kiện an ninh thường nằm ở các hàng đợi khác nhau. Người xử lý cần đọc lại nội dung, đối chiếu chứng cứ, tìm ca liên quan và giải thích quyết định. Mori biến những thao tác rời rạc thành một không gian làm việc liên kết.

| Đối tượng | Công việc trong Mori |
| --- | --- |
| **Người dùng / người báo cáo** | Gửi nội dung hoặc ảnh nghi vấn, xác nhận dữ kiện AI trích xuất, mô phỏng kiểm tra trước chuyển tiền, tra cứu chỉ báo đã được công bố và theo dõi yêu cầu phản hồi. |
| **Chuyên viên an ninh** | Xem hàng đợi điều tra, an ninh hệ thống và hỗ trợ CNTT; đối chiếu chứng cứ, phản chứng, liên kết ca; quyết định xử lý, soạn khuyến nghị và bản tin. |
| **Quản trị viên** | Tổ chức diễn tập an ninh với kịch bản synthetic, theo dõi kết quả phát hiện/xử lý, xem khoảng trống phòng vệ và tạo đề xuất kiểm thử lại. |

**AI là thành phần cốt lõi của luồng điều tra**: Gemini hỗ trợ chuyển nội dung/ảnh phi cấu trúc thành hồ sơ có trường thông tin và trích dẫn bằng chứng, đối chiếu những phần mô tả thủ đoạn khó khớp bằng quy tắc đơn thuần, và soạn giải thích/khuyến nghị. Bộ quy tắc, kiểm tra định dạng, điểm tương đồng, đối chứng và **bằng chứng phản bác** giới hạn việc suy diễn; chuyên viên là người duyệt cuối cùng. Khi AI lỗi, hết hạn mức hoặc không đủ căn cứ, ứng dụng thể hiện trạng thái suy giảm/chưa đủ kết luận, không coi đó là một kết quả AI thành công.

**Diễn tập Red/Blue:** hai vai trò xử lý trong *một workflow*, không tuyên bố có hai mô hình AI độc lập. Red chọn biến thể trong danh mục synthetic đã duyệt; Blue dùng luật và luồng AI phân tích để ghi nhận phát hiện, bỏ sót hoặc chưa đủ kết luận; nhân viên xử lý công việc trong ba hàng đợi. Defense Lab hiện có vòng đề xuất/kiểm thử lại kết nối trực tiếp cho kịch bản chuyển tiền; các kịch bản báo cáo và sự kiện hệ thống chưa có cùng mức tích hợp.

## 2. Dùng thử trên bản trực tuyến

Mở **[Mori](https://mori-ai.vercel.app/)**. Các luồng công khai và nội bộ chính:

| Đường dẫn | Cách thử |
| --- | --- |
| `/report` | Nhập văn bản hoặc ảnh **giả lập**, gửi báo cáo rồi xác nhận dữ kiện đã trích xuất. |
| `/precheck` | Nhập dữ liệu tình huống chuyển tiền giả lập, xem tín hiệu cảnh báo và phần giải thích; nếu phù hợp, tạo yêu cầu chuyên viên xem thêm. |
| `/lookup` · `/alerts` | Tra cứu chỉ báo được phép công bố; xem cảnh báo/bản tin. Không tìm thấy chỉ báo **không có nghĩa là an toàn**. |
| `/login` → `/me` | Đăng nhập Người dùng để xem không gian cá nhân và tiến độ liên quan. |
| `/login` → `/analyst` | Đăng nhập Chuyên viên để xử lý hồ sơ, bằng chứng, liên kết và ba hàng đợi công việc. |
| `/login` → `/admin` | Đăng nhập Quản trị viên để tạo diễn tập, theo dõi ma trận kết quả và mở Defense Lab. |

Các vai trò sử dụng **cùng cổng `/login`**. Tài khoản dùng thử thực tế phải được cấu hình ở môi trường triển khai; thông tin đăng nhập dành cho giám khảo được cung cấp trong **tài liệu hướng dẫn 1 trang A4 (PDF)** của bài nộp, không dùng ví dụ trong mã nguồn thay cho thông tin đã kiểm chứng.

Gợi ý hành trình: **Báo cáo nghi vấn → AI trích xuất → Người báo cáo xác nhận → Chuyên viên xem chứng cứ/liên kết và ra quyết định → Cảnh báo/khuyến nghị được duyệt**. Có thể thử riêng luồng **Quản trị viên tạo diễn tập → Chuyên viên xử lý → Quản trị viên xem kết quả và kiểm thử lại phòng vệ**.

## 3. Cài đặt và chạy mã nguồn

Yêu cầu: **Node.js 22 LTS**, `npm`, **PostgreSQL** (có thể dùng Supabase), kết nối mạng tới dịch vụ Gemini nếu muốn kiểm tra AI thật. Dùng `package-lock.json` để giữ phiên bản phụ thuộc.

~~~bash
npm ci
cp .env.example .env.local
~~~

Sửa `.env.local` bằng cấu hình **riêng của bạn**. Các biến quan trọng:

| Biến môi trường | Mục đích |
| --- | --- |
| `DATABASE_URL` | Kết nối PostgreSQL; mật khẩu trong connection URL cần được URL-encode. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Khóa và tên model Gemini, dùng phía server; hạn mức/quyền phải tương thích. |
| `SESSION_SECRET` | Chuỗi ngẫu nhiên ≥ 32 ký tự để ký phiên; tạo mới, không dùng mẫu trong repo. |
| `USER_DEMO_EMAIL`, `USER_DEMO_PASSWORD` | Tài khoản Người dùng. |
| `ANALYST_DEMO_EMAIL`, `ANALYST_DEMO_PASSWORD` | Tài khoản Chuyên viên. |
| `ADMIN_DEMO_EMAIL`, `ADMIN_DEMO_PASSWORD` | Tài khoản Quản trị viên. |
| `RATE_LIMIT_PER_HOUR`, `MAX_UPLOAD_BYTES` | Giới hạn tần suất và tệp tải lên. |

Ba email phải khác nhau. Cấu hình đủ từng cặp email/mật khẩu; mật khẩu ít nhất tám ký tự. Ví dụ trong `.env.example` chỉ dành cho local synthetic. Không đưa khóa API, mật khẩu database hay `.env.local` vào Git hoặc ZIP nộp.

Khởi tạo **database riêng cho môi trường thử nghiệm**, đọc kỹ thay đổi schema trước khi áp dụng:

~~~bash
npm run db:push
npm run db:verify
npm run db:seed
npm run dev
~~~

Mở **http://localhost:3000**. Nếu muốn chạy bản build:

~~~bash
npm run build
npm run start
~~~

`db:push` thay đổi schema của **database được chỉ định bởi DATABASE_URL**; không chạy lệnh này trên Production nếu chưa kiểm tra migration. `db:seed` nạp dữ liệu giả lập và không tự ghi đè ca đã tồn tại. Triển khai Vercel cần khai báo các biến môi trường phía server và chuẩn bị database riêng; **Git push / deploy không tự chạy migration hoặc seed**.

## 4. Kiến trúc và công nghệ

- **Ứng dụng:** Next.js App Router 15.5.29, React 19, TypeScript strict, Tailwind CSS, giao diện tiếng Việt.
- **Dữ liệu:** PostgreSQL, Drizzle ORM và `postgres` (postgres-js), migration trong `drizzle/`.
- **AI:** Gemini qua `@google/genai` và adapter phía server; kết quả cấu trúc được kiểm bằng Zod, có timeout/hạn mức, trạng thái fallback, cache và audit. Không coi kết quả AI là bằng chứng đã được xác nhận.
- **Quyền truy cập:** phiên đăng nhập ký bằng `jose`, kiểm tra vai trò ở server; giới hạn API/tải ảnh và lưu audit.
- **Chất lượng:** Vitest (unit/integration), Playwright (E2E), ESLint, TypeScript, hồi quy quy tắc.

### Thư viện mã nguồn mở sử dụng

| Thư viện / nhóm | Phiên bản khóa hoặc nhánh | Giấy phép | Công dụng |
| --- | --- | --- | --- |
| Next.js; React / React DOM | 15.5.29; 19.x | MIT | Web UI và API |
| TypeScript | 5.x | Apache-2.0 | Kiểm tra kiểu |
| Tailwind CSS; PostCSS; Autoprefixer | 3.4.x; 8.x; 10.x | MIT | Giao diện và CSS |
| Drizzle ORM; Drizzle Kit | 0.45.x; 0.30.x | Apache-2.0; MIT | Truy cập DB/migration |
| postgres | 3.4.x | Unlicense | PostgreSQL driver |
| `@google/genai` | 3.6.x | Apache-2.0 | Gemini SDK |
| Zod | 3.25.x | MIT | Validation / hợp đồng dữ liệu |
| jose | 6.x | MIT | JWT / phiên |
| lucide-react | 0.475.x | ISC | Biểu tượng |
| clsx; tailwind-merge | 2.x; 3.x | MIT | Ghép CSS class |
| Vitest; Playwright | 3.x; 1.x | MIT; Apache-2.0 | Kiểm thử |
| ESLint; Prettier; tsx; dotenv-cli; robots-parser | Theo `package-lock.json` | Theo từng package | Kiểm tra/lệnh phát triển |

**`package-lock.json` là danh sách đầy đủ, có phiên bản chính xác và cả phụ thuộc gián tiếp**. Không thay thế bằng phiên bản ước lượng trong bảng trên.

### Tài sản có sẵn / bên thứ ba

| Tài sản | Nguồn và cách dùng |
| --- | --- |
| **Be Vietnam Pro** | Google Fonts qua `next/font/google`; font giao diện tiếng Việt. |
| **Lucide** | Bộ icon mở `lucide-react` (bao gồm biểu tượng kính lúp); dùng theo giấy phép của thư viện. |
| **Các framework, SDK và thư viện** | Dùng lại các thành phần mã nguồn mở được liệt kê ở trên; mã nghiệp vụ Mori do nhóm phát triển. |
| **Dữ liệu demo và đánh giá** | Hồ sơ, định danh `DEMO-*`/`.example`, tình huống và nhãn synthetic do nhóm soạn và kiểm tra; đọc `data/seed/DEMO_MANIFEST.md` và `data/eval/README.md`. |
| **Nhận diện sản phẩm** | Tên, nội dung, bố cục và minh họa Mori được nhóm xây dựng; không sử dụng logo hay tài sản thương hiệu MoMo. |

### Các công cụ AI đã sử dụng

| Công cụ | Mục đích |
| --- | --- |
| **Google Gemini API** | Thành phần AI trong sản phẩm: trích xuất văn bản/ảnh, hỗ trợ so khớp thủ đoạn, diễn giải rủi ro và soạn nội dung để con người duyệt. |
| **ChatGPT / Codex** | Hỗ trợ phân tích thiết kế, rà lỗi code, kiểm thử, dữ liệu synthetic và tài liệu. |
| **Claude Code và các công cụ Gemini hỗ trợ lập trình** | Hỗ trợ triển khai, chỉnh sửa và rà soát trong quá trình phát triển. |

Không có cơ sở để tuyên bố kết quả huấn luyện mô hình riêng hoặc kết nối trực tiếp mạng lưới thanh toán.

## 5. Kiểm thử và giới hạn đã biết

Chạy tại thư mục gốc:

~~~bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run regression:rules
npm run e2e:new
~~~

Playwright cần trình duyệt tương ứng (`npx playwright install chromium`). E2E ghi dữ liệu chỉ nên chạy với **database test PostgreSQL độc lập**, theo hướng dẫn trong `docs/` và cấu hình môi trường E2E; không trỏ vào Production.

**Kết quả do agent báo cáo trên head `afe94ae` ngày 03/12/2026** (không phải chứng nhận mọi deployment): typecheck/build PASS; 762 unit PASS; lint không lỗi, còn 2 cảnh báo ảnh cũ; E2E PostgreSQL cô lập **74 PASS, 0 FAIL, 5 SKIP**; regression Precheck 60/60, Security 29/29 và URL **45/46**. URL case `U30` có khác biệt giữa nhãn baseline v1 và chuẩn phân tích WHATWG; `data/eval/url-regression.v2-delta.json` là đề xuất đặc tả, **chưa được chốt**. Hai ca E2E cần Gemini thật bị SKIP do máy chạy thiếu cấu hình; ba ca package cần opt-in và dữ liệu test riêng. Không diễn giải SKIP thành PASS.

**Giới hạn an toàn:** Dữ liệu/kịch bản đều giả lập; mô hình có thể đọc sai ảnh/văn bản và cần người xác nhận. Điểm ưu tiên và tương đồng không phải xác suất gian lận. Chỉ báo không có kết quả tra cứu không bảo đảm an toàn. Mori không tự gửi gói đề nghị, chuyển tiền, thu hồi tiền, sửa luật vận hành hay xử phạt nhân viên. Diễn tập dùng để học tập, không chấm điểm kỷ luật.

## 6. Đóng gói và thành phần nộp cuộc thi

| Thành phần | Định dạng yêu cầu | Nội dung |
| --- | --- | --- |
| **Sản phẩm** | **PDF tối đa 1 trang A4** | Đường dẫn Mori, hướng dẫn thao tác và **tài khoản đăng nhập đã được kiểm tra**. |
| **Mã nguồn** | **`.zip`** | Toàn bộ mã nguồn ở phiên bản chốt, `README.md`, `package-lock.json` và file mẫu `.env.example` (không chứa bí mật). |
| **Tài liệu mô tả** | **PDF tối đa 10 slide** | Vấn đề, người dùng, AI, giải pháp, khác biệt, hệ thống và giới hạn. |
| **Video giới thiệu** | **MP4 tối đa 3 phút** | Quay trên bản Mori đang chạy thật; phần vượt giới hạn không được tính. |

**Tải ZIP mã nguồn từ commit đã chốt:** vào [repository](https://github.com/rabbitvn66/mori) → **Code → Download ZIP**, hoặc tải [archive nhánh main](https://github.com/rabbitvn66/mori/archive/refs/heads/main.zip) sau khi merge. Archive GitHub gồm các file **đã commit**, không kèm `.env.local`, `node_modules` hoặc database. Kiểm tra lại nội dung ZIP và tên commit trước khi nộp.

Tài liệu hướng dẫn A4, slide PDF và video MP4 là **ba file nộp riêng**, không được suy ra là đã nộp chỉ vì mã nguồn đã merge.

## 7. Tài liệu kỹ thuật

Xem [thiết kế AI](docs/06_ai_design.md), [kiến trúc hệ thống](docs/07_system_architecture.md), [thiết kế dữ liệu](docs/08_data_design.md), [công nghệ](docs/09_technical_stack.md), [phạm vi](docs/10_mvp_scope.md), [UI/UX Mori](docs/13_ui_ux_design.md), [mô hình đe dọa](docs/14_threat_model.md), [quy ước agent](AGENTS.md) và [manifest dữ liệu demo](data/seed/DEMO_MANIFEST.md).

**Mori hỗ trợ điều tra và ra quyết định bằng chứng; không thay thế quy trình ứng cứu, đánh giá pháp lý hay thẩm quyền của chuyên viên an ninh.**
