# Mori

**Lần theo dấu vết, nối các ca lẻ thành một chiến dịch.** Mori giúp đội tiếp nhận và xử lý rủi ro đọc báo cáo, đối chiếu thủ đoạn giữa các ca, rồi duyệt liên kết, chỉ báo và bản tin. AI đề xuất, người duyệt quyết định.

Bản demo dự thi MoMo “Imagine the Future Workspace”, hạn nộp 03/12/2026. Tài liệu này mô tả code của đợt chốt ngày **02/12/2026**, không thay thế kết quả kiểm thử của từng deployment. Toàn bộ đầu vào demo phải là dữ liệu giả lập; ứng dụng không kết nối MoMo, ngân hàng hoặc ví điện tử, không thực hiện chuyển tiền, chặn tài khoản hay thu hồi tiền.

## 1. Các luồng đã triển khai

| Luồng | Hành vi trong code |
|---|---|
| Báo cáo `/report` | Nhận văn bản/ảnh synthetic, lưu ca và ảnh, gọi pipeline trích xuất; người báo cáo xem và xác nhận dữ kiện bằng token riêng của ca. AI không khả dụng thì cho bổ sung thủ công. |
| Xử lý ca `/analyst` | Hàng đợi, chi tiết, Tactic Profile, bằng chứng, ứng viên liên kết có lý do và phản bằng chứng; analyst duyệt/từ chối/gỡ liên kết, cập nhật trạng thái và kết luận. |
| Chỉ báo và gói đề nghị | Analyst quyết định chỉ báo đủ điều kiện tra cứu; tạo, duyệt, sao chép bản nháp đề nghị theo mẫu minh họa. Ứng dụng không tự gửi ra ngoài. |
| Mô phỏng chuyển tiền `/precheck` | Code tính mức cảnh báo theo quy tắc, kiểm tra URL dưới dạng dữ liệu, AI hỗ trợ giải thích; yêu cầu cần xem thêm có thể chuyển hàng đợi. Không truy cập website do người dùng nhập. |
| Tra cứu `/lookup` | Khớp chính xác chỉ báo đã được phép tra cứu, không dùng LLM và không trả hồ sơ ca nội bộ. Không có kết quả không có nghĩa là an toàn. |
| Cảnh báo `/alerts` | Tổng hợp và bảng tin công khai từ nội dung đã được analyst duyệt, còn hiệu lực và có đối tượng công khai. |
| Bản tin `/analyst/intel` | Biên soạn, kiểm tra nội dung, AI hỗ trợ bản nháp, duyệt xuất bản/từ chối/lưu trữ. |
| Bảo mật hệ thống | Hàng đợi `/analyst/security`, báo cáo sự cố `/analyst/security/reports`, nhật ký `/analyst/audit`, chẩn đoán `/analyst/system`; `/security-report` nhận báo cáo công khai. Luật bảo mật là minh họa. |
| Diễn tập do admin giao | Admin tạo đợt đa loại tại `/admin/security-drills`, kích hoạt và phân tích từng tình huống qua backend. Công việc được tách theo Bàn điều tra, An ninh hệ thống và Hỗ trợ CNTT; kết quả tổng hợp chỉ hiện khi cả đợt kết thúc. Dữ liệu diễn tập nằm trong bảng riêng, không thành hồ sơ hoặc cảnh báo công khai. Bài Helpdesk vẫn dùng `drill_assignments` và rubric riêng. |

Điểm liên kết được code tính theo từng trường và độ hiếm. Trùng định danh là tín hiệu riêng. Nội dung so sánh của LLM không tự xác nhận liên kết. Điểm ưu tiên ca không phải xác suất lừa đảo hoặc rủi ro tài khoản.

## 2. Chạy local

Dùng **Node.js 22 LTS và npm**, cùng `package-lock.json` đã commit. Không đổi sang pnpm hoặc tạo lockfile khác.

```bash
npm ci
cp .env.example .env.local
```

Nếu nhận mã nguồn qua ZIP nộp bài, gói không chứa `.env.example`: tự tạo `.env.local` theo bảng cấu hình bên dưới trước khi chạy tiếp.

Điền cấu hình riêng trong `.env.local`, sau đó chạy:

```bash
npm run db:push
npm run db:verify
npm run db:seed
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000). `db:push` đối chiếu schema Drizzle hiện tại với database đã cấu hình; đọc phần thay đổi trước khi áp dụng. Database dùng thử nên tách khỏi dữ liệu đang được nhóm xử lý.

Schema đợt chốt bổ sung đúng một bảng được owner phê duyệt: `drizzle/0003_drill_assignments.sql`. Với database đang có, áp dụng migration này bằng công cụ quản trị database của nhóm hoặc dùng `npm run db:push` sau khi kiểm tra diff, rồi chạy `npm run db:verify`. Push Git tạo deployment mới **không tự áp dụng migration hay nạp lại seed**.

### Cấu hình môi trường

| Biến | Yêu cầu và mục đích |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL/Supabase; phía Vercel có thể dùng transaction pooler cổng 6543. Mật khẩu nằm trong URL phải được URL-encode. |
| `GEMINI_API_KEY` | Khóa Gemini phía server, chỉ sử dụng cấu hình miễn phí đã được nhóm xác nhận. |
| `GEMINI_MODEL` | Model mà khóa đang có quyền sử dụng; không có model mặc định trong code. Mẫu cấu hình ngày 02/12/2026 dùng `gemini-3.5-flash-lite`; kiểm tra quyền và quota miễn phí thực tế của project. |
| `SESSION_SECRET` | Khóa ngẫu nhiên riêng, ít nhất 32 ký tự, ký JWT và băm các thông tin phục vụ hạn mức. Không dùng giá trị ví dụ khi triển khai. |
| `USER_DEMO_EMAIL`, `USER_DEMO_PASSWORD` | Cặp tài khoản vai trò user; mật khẩu ít nhất 8 ký tự. |
| `ANALYST_DEMO_EMAIL`, `ANALYST_DEMO_PASSWORD` | Cặp tài khoản vai trò analyst; mật khẩu ít nhất 8 ký tự. |
| `ADMIN_DEMO_EMAIL`, `ADMIN_DEMO_PASSWORD` | Cặp tài khoản vai trò admin; mật khẩu ít nhất 8 ký tự. |
| `RATE_LIMIT_PER_HOUR` | Số nguyên dương, mặc định 20; hạn mức theo scope/IP, với quota AI theo loại tác vụ. |
| `MAX_UPLOAD_BYTES` | Số nguyên dương, mặc định 2097152 byte; giới hạn ảnh sau nén. |

Cấu hình đủ ba cặp để chạy toàn bộ demo. Các email phải khác nhau. Cổng đăng nhập vô hiệu hóa vai trò có cả cặp biến vắng mặt, từ chối cấu hình nửa cặp hoặc email trùng. Thông tin sai luôn nhận thông báo chung. Các biến trên chỉ được đọc phía server; không dùng tiền tố `NEXT_PUBLIC_` cho bí mật. Không commit file chứa cấu hình thật. `.env.example` là file mẫu được giữ trong repo theo phạm vi chốt.

### Ba tài khoản dùng thử

Các giá trị dưới đây là **mẫu công khai trong `.env.example` dành cho dữ liệu synthetic**, không phải mật khẩu được hardcode trong ứng dụng. Trên Preview, tài khoản chỉ hoạt động nếu project đã được cấu hình đúng cặp tương ứng; không suy ra trạng thái triển khai từ bảng này.

| Vai trò | Email mẫu | Mật khẩu mẫu | Đích sau đăng nhập |
|---|---|---|---|
| Người dùng | `user@demo.example` | `DemoUserPassword123!` | `/me` |
| Nhân viên | `analyst@mori.example` | `demo_analyst_password_2026` | `/analyst` |
| Quản trị viên | `admin@mori.example` | `DemoAdminPassword123!` | `/admin` |

Cả ba dùng **`/login` và `POST /api/auth/login`**. Vai trò nằm trong JWT do server ký; cookie `scamdesk_session` có `HttpOnly`, `SameSite=Lax` và `Secure` trong production. Cookie cũ không được chấp nhận. `/analyst/login` chuyển về `/login`; endpoint user cũ chỉ redirect về verifier chung. Admin không vào `/analyst` hoặc API analyst; analyst không vào `/admin` hoặc API admin; user chỉ có không gian riêng `/me`. Người gửi báo cáo không cần đăng nhập.

## 3. Diễn tập an toàn nội bộ

### Thông báo chương trình ở cấp tổ chức

Nhân viên tham gia môi trường dùng thử được thông báo trước rằng tổ chức có thể tổ chức diễn tập an ninh định kỳ **bên trong Mori**. Mục đích là luyện cách xác minh yêu cầu, dừng trước áp lực và báo cáo qua kênh chính thức. Thời điểm, nội dung và dấu hiệu của từng tình huống không được thông báo trước.

Hệ thống ghi phiên bản kịch bản/rubric, thời điểm, các lựa chọn theo lượt, điểm theo tiêu chí và nguồn phản hồi; ghi chú tự do không được lưu hoặc đưa vào prompt. Chỉ sử dụng dữ liệu synthetic, không nhập thông tin khách hàng hoặc đồng nghiệp thật. Đầu mối giải đáp và xem lại kết quả là người phụ trách chương trình giữ tài khoản admin của nhóm. Kết quả chỉ phục vụ đào tạo và cải thiện chương trình, **không dùng kỷ luật, bêu tên hoặc xếp hạng cá nhân**.

Trong tình huống đang mở, tên bộ phận và mã yêu cầu có dạng nội bộ tự nhiên, ví dụ “Bộ phận Hỗ trợ CNTT”, “YC-20418”. Đây là ngoại lệ hiển thị được owner phê duyệt, không phải dữ liệu thật: bản ghi vẫn `is_synthetic=true`. Không có thương hiệu thật, liên kết, yêu cầu mật khẩu, OTP hoặc thanh toán. Sau khi hoàn tất hay chủ động kết thúc, giao diện nói rõ đây là bài diễn tập và giải thích từng tiêu chí.

Không có diễn tập tự phục vụ công khai hoặc link luyện tập trong menu. `/practice` là hộp thư được bảo vệ cho analyst có đợt đang hoạt động. Kịch bản ba lượt sử dụng `TRAINING_STEPS` đã duyệt; điểm tính bằng code. Gemini chỉ hỗ trợ diễn đạt phản hồi sau khi kết thúc, có fallback dựng sẵn khi lỗi/timeout/quota. Không mô tả hai vai trò Scenario Generator/Behavior Evaluator là hai model độc lập đang chạy.

Đợt đa loại dùng Red AI để **chọn** biến thể trong danh mục synthetic đã duyệt. Admin chọn nhóm và số lượt, kích hoạt, bấm **Tiếp tục phân tích**; mỗi tình huống được lưu riêng nên có thể tải lại trang và tiếp tục. Blue dùng luật Precheck, luật sự kiện bảo mật hoặc trích xuất báo cáo cùng hàm so khớp Tactic Profile hiện có. Sự kiện bảo mật trong đợt là dữ liệu tổng hợp để kiểm thử luật, không phải telemetry thật. Nếu Gemini không khả dụng, trạng thái fallback được ghi rõ; báo cáo lừa đảo không được chấm là bỏ sót khi chưa thể trích xuất. Analyst tiếp nhận và kết luận công việc tại ba hàng đợi; Admin xem ma trận phát hiện, trạng thái AI và thời gian xử lý sau khi đợt kết thúc. Không có luật hoặc policy nào tự thay đổi từ kết quả này.

So khớp trong diễn tập lấy trọng số độ hiếm từ bộ ca synthetic riêng; điểm tương đồng chỉ hỗ trợ nghi vấn về thủ đoạn và không xác nhận cùng đối tượng. Bước trích xuất/so sánh có trạng thái riêng; nếu gián đoạn sau trích xuất, kết quả đã xác thực được lưu để tiếp tục. Khi kết quả Precheck của đợt ghi nhận FP/FN, Admin có thể mở đúng fixture trong Defense Lab, chạy lại kiểm thử luật, ghi đề xuất kèm nguồn scenario và bằng chứng, duyệt rồi kiểm thử lại. Defense Lab chỉ đánh dấu đã kiểm chứng khi lần chạy mới PASS theo cùng cấu hình; không tự thay đổi policy. Các nhóm an ninh hệ thống và báo cáo hiện chưa có fixture tương ứng trong Defense Lab, nên chưa có cầu nối đề xuất tự động cho chúng.

### Kịch bản demo hai trình duyệt cho giám khảo

1. **Trình duyệt A:** đăng nhập admin ở `/login`, mở `/admin`. Có thể tạo một đợt và hủy ngay khi còn chờ để minh họa nút hủy. Sau đó bấm **Kích hoạt diễn tập** để tạo đợt dùng cho bài thử.
2. **Trình duyệt B hoặc profile riêng:** đăng nhập analyst. Mở hàng đợi `/analyst`; thông báo công việc được nạp lúc tải trang và cập nhật khoảng 15 giây khi tab đang hiển thị.
3. Analyst bấm **Mở yêu cầu**. Kiểm tra tiêu đề, người gửi, thông điệp và các lựa chọn: không có nhãn diễn tập trước khi kết thúc. Chọn ba phản hồi hoặc bấm **Kết thúc trao đổi** để kết thúc sớm.
4. Sau reveal, analyst xem thông báo đây là bài diễn tập, điểm và giải thích từng tiêu chí. Nếu AI không khả dụng, phần phản hồi ghi rõ đang dùng nội dung dựng sẵn; điểm vẫn do code xác định.
5. Quay lại trình duyệt A, cập nhật danh sách để thấy trạng thái **Hoàn tất**, điểm và kết quả từng tiêu chí đã lưu. Admin chỉ xem dữ liệu chương trình; không dùng tài khoản admin để xử lý ca analyst.
6. Kiểm tra `/analyst/audit`: sự kiện `drill_*`, usage AI diễn tập và metadata liên quan bị lọc trước phân trang; nhật ký diễn tập chỉ có trong vùng admin.

## 4. Seed và đánh giá

`data/seed/cases.seed.json`, `cases.demo.json` là kho nạp vào database; `cases.new.json` là dữ liệu bổ sung được kiểm tra cùng bộ seed. Văn bản dùng giọng kể khác nhau, bằng chứng trong profile phải xuất hiện nguyên văn trong `raw_text`. Các định danh giữ `DEMO-…`/`.example`; UI của ca và dữ liệu công khai tiếp tục có nhãn synthetic. Manifest: [data/seed/DEMO_MANIFEST.md](data/seed/DEMO_MANIFEST.md).

`npm run db:seed` là idempotent: không ghi đè ca đã tồn tại. Để cập nhật nội dung seed sau đợt chốt:

```bash
npm run db:seed -- --refresh-content
```

Lệnh này chỉ cập nhật ca có `source=seed` và `is_synthetic=true`, làm mới văn bản/profile/bằng chứng; giữ entities và các quyết định, trạng thái, người phụ trách đã có. Liên kết và gói đề nghị lịch sử có thể còn trích dẫn phiên bản văn bản cũ: phải kiểm tra lại trước demo. Dùng database demo sạch khi cần toàn bộ ảnh chụp bằng chứng cùng phiên bản. Không dùng `--reset` trên database đang có quyết định cần giữ.

Cặp `data/eval/pairs.dev.json`/`pairs.holdout.json` giữ ID và nhãn; không điều chỉnh ngưỡng theo holdout. Nhãn do nhóm tự gán trên dữ liệu synthetic nhỏ, không phải benchmark đại diện. `regression:rules` kiểm tra luật và baseline xác định; không thay thế phép đo matching có Gemini trong `eval:run`/`gap:report`.

## 5. Kiểm thử và triển khai

Gate của đợt chốt:

```bash
npm run typecheck && npm run lint && npm run test && npm run build && npm run regression:rules && npm run e2e:new
```

Cài trình duyệt cho Playwright một lần nếu máy chưa có:

```bash
npx playwright install chromium
```

`e2e:new` và `test:e2e` hiện chạy **toàn bộ suite Playwright**, gồm mobile/a11y, login, reporting, lookup, precheck, bản tin/bảo mật và diễn tập. Các test `@mock` dùng fixture để kiểm tra UI; test cần DB/tài khoản/Gemini sẽ báo **skip** khi thiếu cấu hình, không được tính là đã kiểm tra backend thật. Local tests có thể dùng khóa phiên ngẫu nhiên tạm để kiểm tra guard; cách đó không thay thế đăng nhập thật. `trace` được tắt để không lưu credential điền vào form.

Có thể đặt `BASE_URL` để kiểm tra deployment đã được phép truy cập. Không đưa secret vào lệnh lưu trong lịch sử hoặc chat. `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` là tùy chọn test cho máy đã có Chromium; không phải biến bắt buộc của ứng dụng.

| Lệnh | Mục đích |
|---|---|
| `npm run dev` | Chạy Next.js local. |
| `npm run build`, `npm run start` | Dựng và chạy bản production local. |
| `npm run typecheck`, `npm run lint`, `npm run test` | Kiểm tra kiểu, lint, Vitest. |
| `npm run regression:rules` | Đối chiếu luật với baseline đã lưu. |
| `npm run e2e:new` | Toàn bộ Playwright; đọc rõ passed/failed/skipped. |
| `npm run db:generate` | Sinh migration từ schema; kiểm tra SQL trước khi áp dụng. |
| `npm run db:push`, `npm run db:verify`, `npm run db:seed` | Chuẩn bị và kiểm tra database demo. |
| `npm run sim:variants`, `npm run eval:run`, `npm run gap:report` | Sinh biến thể, chạy đánh giá matching, xuất gap report. |
| `npm run cleanup:files` | Dọn ảnh hết hạn. |
| `npm run spike:gemini` | Phép đo Gemini có kiểm soát bằng dữ liệu synthetic. |

Repo kết nối GitHub → Vercel. Push nhánh `final/polish` tạo Preview; không merge `main` hoặc deploy Production trong phạm vi đợt chốt. Xác minh deployment gắn **đúng commit SHA**, sau đó kiểm tra `/api/health` và các luồng với ba vai trò. Health công khai chỉ trả trạng thái và thời điểm; `/api/health/details` dành cho analyst và không trả giá trị biến môi trường. URL Preview và kết quả kiểm tra thật được ghi trong báo cáo bàn giao của commit, không suy ra từ trạng thái local.

## 6. Công nghệ, thư viện và công cụ AI

Một ứng dụng Next.js App Router + TypeScript strict, React, Tailwind CSS; PostgreSQL qua Drizzle/postgres-js; Gemini qua `src/lib/ai/adapter.ts`; Zod kiểm tra dữ liệu; Vitest và Playwright. Các component được viết trong repo, không có dependency shadcn/ui. Đợt chốt nâng bản vá `next` và `eslint-config-next` lên **15.5.29**, không thêm dependency.

### Công cụ AI đã dùng

| Công cụ | Mục đích |
|---|---|
| Google Gemini API | Trích xuất văn bản/ảnh, hỗ trợ đối chiếu trường tự do, bản nháp gói đề nghị/bản tin, giải thích Precheck/bảo mật và phản hồi sau diễn tập; chạy qua adapter với schema, hạn mức và fallback. |
| Gemini và Claude Code | Hỗ trợ lập trình và tài liệu trong quá trình phát triển của nhóm. |
| ChatGPT/Codex và các coding agent | Rà soát code, sửa lỗi, viết/điều chỉnh kiểm thử, hỗ trợ dữ liệu synthetic, UI và tài liệu. Các thay đổi được kiểm tra qua gate của repo. |

### Thư viện mã nguồn mở

Phiên bản dưới đây đối chiếu với `package-lock.json` và package đã cài ngày 02/12/2026; giấy phép đọc từ metadata của từng package. Lockfile là nguồn để tái lập dependency, bao gồm dependency gián tiếp.

| Thư viện | Phiên bản khóa | Giấy phép | Mục đích |
|---|---|---|---|
| `next` | 15.5.29 | MIT | Framework UI/API. |
| `react`, `react-dom` | 19.1.2 | MIT | Giao diện. |
| `@google/genai` | 3.6.1 | Apache-2.0 | SDK Gemini phía server. |
| `drizzle-orm` | 0.45.4 | Apache-2.0 | Schema và truy vấn DB. |
| `postgres` | 3.4.9 | Unlicense | Driver PostgreSQL. |
| `jose` | 6.2.18 | MIT | Ký và xác minh JWT. |
| `zod` | 3.25.76 | MIT | Schema và validation. |
| `clsx` | 2.1.1 | MIT | Kết hợp class. |
| `tailwind-merge` | 3.7.1 | MIT | Hợp nhất class Tailwind. |
| `lucide-react` | 0.475.0 | ISC | Biểu tượng. |
| `typescript` | 5.9.3 | Apache-2.0 | Kiểm tra kiểu. |
| `drizzle-kit` | 0.30.6 | MIT | Migration/schema tooling. |
| `vitest` | 3.2.7 | MIT | Unit/integration tests. |
| `@playwright/test` | 1.65.1 | Apache-2.0 | Browser tests. |
| `tailwindcss` | 3.4.19 | MIT | CSS utilities. |
| `postcss` | 8.5.33 | MIT | Xử lý CSS. |
| `autoprefixer` | 10.7.0 | MIT | CSS prefixes. |
| `eslint` | 9.39.5 | MIT | Lint. |
| `eslint-config-next` | 15.5.29 | MIT | Quy tắc lint Next.js. |
| `prettier` | 3.10.1 | MIT | Định dạng code. |
| `tsx` | 4.23.15 | MIT | Chạy script TypeScript. |
| `dotenv-cli` | 11.1.0 | MIT | Công cụ nạp env khi chạy lệnh. |
| `robots-parser` | 3.1.2 | MIT | Script thu thập nguồn công khai; không phải crawler chạy nền trong sản phẩm. |
| `@types/node` | 22.20.5 | MIT | Kiểu Node.js. |
| `@types/react`, `@types/react-dom` | 19.3.0 | MIT | Kiểu React. |

Font dùng **Be Vietnam Pro** qua `next/font/google`, với fallback `system-ui`, `sans-serif`; build cần tải được font hoặc cache tương ứng. Dữ liệu kịch bản và cặp đánh giá do nhóm biên soạn/chỉnh sửa trên dữ liệu hư cấu; nguồn tham khảo và giới hạn ghi trong manifest và `data/eval/README.md`.

Các gói có advisory còn lại từ `npm audit` phải được nêu trong báo cáo chốt. Không dùng `npm audit fix --force` để tự động nâng major ngoài phạm vi, đặc biệt Zod cần rà soát schema trước khi đổi major.

## 7. Đóng gói nộp bài

Sau khi commit các file cần nộp, chạy tại thư mục gốc repo. Script sau chỉ lấy file được Git theo dõi và loại toàn bộ `.env*` (kể cả `.env.example`), dependency, build, báo cáo test và file hệ điều hành:

```bash
python3 - <<'PY'
from pathlib import Path
import subprocess
import zipfile

root = Path.cwd()
output = root.parent / 'scamdesk-submission.zip'
blocked_dirs = {'.git', 'node_modules', '.next', '.pnpm-store', '__MACOSX',
                'coverage', 'playwright-report', 'test-results'}
paths = subprocess.check_output(['git', 'ls-files', '-z']).decode().split('\0')
with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
    for relative in filter(None, paths):
        path = Path(relative)
        if any(part in blocked_dirs for part in path.parts):
            continue
        if any(part.startswith('.env') for part in path.parts):
            continue
        if path.name in {'.DS_Store', 'Thumbs.db'} or path.suffix in {'.log', '.tsbuildinfo', '.zip'}:
            continue
        if (root / path).is_file():
            archive.write(root / path, Path('scamdesk') / path)
with zipfile.ZipFile(output) as archive:
    assert all(not any(p.startswith('.env') or p in blocked_dirs or p == '.DS_Store'
                       for p in Path(name).parts) for name in archive.namelist())
print(output)
PY
```

Người nhận ZIP tự tạo `.env.local` theo bảng cấu hình ở mục 2; không có secret hoặc file môi trường được đóng gói. `.env.example` vẫn có trên repo để hướng dẫn phát triển. Slide/video/A4 là các deliverable riêng; việc có script ZIP không xác nhận các tài liệu đó đã được nộp.

## 8. Tài liệu thiết kế và giới hạn

Đọc [AGENTS.md](AGENTS.md), [thiết kế AI](docs/06_ai_design.md), [kiến trúc](docs/07_system_architecture.md), [thiết kế dữ liệu](docs/08_data_design.md), [stack](docs/09_technical_stack.md), [phạm vi chốt](docs/10_mvp_scope.md), [threat model](docs/14_threat_model.md). Những ghi chú snapshot cũ trong `docs/development/` không thay thế quyết định owner ngày 02/12 hoặc hành vi code hiện tại.

Không dùng dữ liệu cá nhân thật; không xem điểm/rubric hoặc bộ đánh giá synthetic là chứng nhận hiệu quả thực tế. Ảnh và LLM có thể đọc sai; bằng chứng được kiểm tra và cần người duyệt. Thiếu DB, quota hoặc cấu hình có thể làm luồng ở trạng thái lỗi/degraded; kết quả mock và test bị skip phải được phân biệt với kiểm thử thật trên Preview.
