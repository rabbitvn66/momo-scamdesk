# 07. System Architecture

> Đồng bộ với code đợt chốt 02/12/2026. Các mô tả stub/token cố định của snapshot 26/11 không còn phản ánh implementation hiện tại. Trạng thái deployment và khả năng kết nối DB/Gemini phải xác minh theo commit, không suy ra từ cấu trúc code.

## 1. Ranh giới hệ thống

ScamDesk là một ứng dụng **Next.js App Router + TypeScript** gồm UI, Route Handlers và logic nghiệp vụ; Drizzle/postgres-js kết nối PostgreSQL. Toàn bộ lời gọi Gemini đi qua `src/lib/ai/adapter.ts`. Không có worker thường trực, Redis, cron bắt buộc, kết nối ngân hàng hoặc hành động gửi thông điệp ra ngoài.

| Thành phần | Đường dẫn | Vai trò |
|---|---|---|
| Trang và API | `src/app/` | Render UI, nhận request, validation và kiểm tra quyền. |
| UI tái sử dụng | `src/components/` | Biểu mẫu, danh sách ca, liên kết, bản tin, quản trị diễn tập. |
| AI | `src/lib/ai/` | Client Gemini, adapter, prompt có phiên bản, schema, kiểm tra trích xuất. |
| Matching | `src/lib/matching/` | Chuẩn hóa, lấy tối đa 5 ứng viên, so sánh theo trường và tính điểm bằng code. |
| Database | `src/lib/db/` | Schema Drizzle, kết nối lười, truy vấn và transaction. |
| Quyền truy cập | `src/lib/auth/`, `src/middleware.ts` | Session ký, role guards, chuyển hướng và throttle đăng nhập. |
| Precheck/lookup/security/advisories | Các thư mục tương ứng dưới `src/lib/` | Luật, dữ liệu tra cứu, bản nháp và trạng thái xử lý. |
| Diễn tập và đánh giá | `src/lib/sim/`, `src/lib/eval/` | Kịch bản/rubric, token lượt, biến thể và đánh giá matching. |
| Công cụ offline | `scripts/` | Seed, kiểm tra DB, regression, variants, eval, gap report. |
| Kiểm thử | `src/tests/`, `e2e/` | Vitest và Playwright, gồm phân quyền/mobile và luồng diễn tập. |

UI dùng React, Tailwind và Lucide; không có dependency shadcn/ui. Ảnh được nén phía trình duyệt và kiểm tra dung lượng/magic bytes phía server.

## 2. Luồng xử lý ca đã triển khai

1. `POST /api/cases` kiểm tra dữ liệu/hạn mức, lưu ca và ảnh vào DB, tạo token reporter ngẫu nhiên. DB chỉ giữ hash token; token gốc trả một lần khi tạo ca.
2. Handler **đợi pipeline xử lý trong request**: đọc ca, gọi trích xuất qua adapter, kiểm tra bằng chứng, ghi profile/entities/evidence trong transaction và trả review. Không có cơ chế chạy nền được giả định sẽ tiếp tục sau response.
3. Nếu AI không khả dụng, ca chuyển `degraded`; reporter có thể bổ sung thủ công. Reporter xem/xác nhận đúng ca bằng header `x-case-token`, không có quyền hàng đợi.
4. Khi reporter xác nhận, pipeline retrieval/compare/scoring đề xuất liên kết; analyst xem lý do và `counter_evidence`, quyết định với lý do và audit.
5. Chỉ báo cần đạt điều kiện và được analyst cho phép; bản nháp gói đề nghị đi qua các trạng thái duyệt/xuất. Ứng dụng không gửi gói hoặc tác động tài khoản bên ngoài.

Các route liên quan AI đặt ngân sách thực thi; client Gemini có timeout/retry giới hạn, cache theo hash input/prompt và quota lưu DB. Không retry vô hạn khi nhà cung cấp trả hạn mức. Khi lỗi, nghiệp vụ có fallback/degraded tương ứng; không giả kết quả AI thành công.

## 3. Session, role và dữ liệu công khai

Một trang `/login`, một verifier `POST /api/auth/login`, ba cặp tài khoản server: user, analyst, admin. Email/mật khẩu được so sánh bằng digest cố định và `timingSafeEqual`; throttle chung theo IP băm. JWT có vai trò, thời hạn 8 giờ; cookie trung tính `scamdesk_session` là `HttpOnly`, `SameSite=Lax`, `Secure` khi production. `/analyst/login` và endpoint user cũ chỉ redirect về cổng chung.

| Vùng | Vai trò được phép |
|---|---|
| `/admin/**`, `/api/admin/**` | Chỉ admin. |
| `/analyst/**` và API ca nội bộ, gói đề nghị, chỉ báo, bản tin, bảo mật, health details | Chỉ analyst. |
| `/me/**`, `/api/me` | Chỉ user. |
| `/practice`, `/api/practice` | Analyst; thao tác lượt còn phải khớp assignment đang hoạt động. |
| Report, Precheck, Lookup, cảnh báo công khai và tiếp nhận báo cáo sự cố | Công khai theo đúng dữ liệu tối thiểu và hạn mức của từng endpoint. |

Admin không kế thừa quyền analyst. Middleware chỉ chặn trang; từng API kiểm tra session/role phía server. Các server page có dữ liệu nội bộ kiểm tra vai trò trước khi đọc DB. API chi tiết ca chỉ trả toàn bộ dữ liệu cho analyst; reporter token hợp lệ chỉ nhận review của đúng ca. Các thao tác quan trọng được audit, log lỗi chỉ giữ ngữ cảnh cố định, không ghi raw DB error hay secret.

## 4. API hiện hành

| Method | Route | Quyền và mục đích |
|---|---|---|
| POST | `/api/auth/login`, `/api/auth/logout` | Đăng nhập chung/đăng xuất; login có throttle và audit. |
| GET | `/api/me` | User: hồ sơ dùng thử cố định. |
| POST | `/api/cases` | Công khai: nhận báo cáo synthetic, persistence và trích xuất. |
| GET | `/api/cases` | Analyst: hàng đợi. |
| GET/PATCH | `/api/cases/:id` | Analyst hoặc reporter capability theo action; xác nhận và cập nhật. |
| GET/POST | `/api/cases/:id/links` | Analyst: xem ứng viên, duyệt/từ chối/gỡ kèm lý do. |
| GET/POST | `/api/cases/:id/packages` | Analyst: xem và tạo bản nháp. |
| GET/PATCH | `/api/cases/:id/packages/:pid` | Analyst: đọc, duyệt/xuất bản nháp. |
| POST | `/api/cases/:id/indicators` | Analyst: cập nhật chỉ báo được phép tra cứu. |
| POST | `/api/precheck`, `/api/precheck/refer` | Công khai: kiểm tra mô phỏng và chuyển yêu cầu cần xem thêm. |
| POST | `/api/lookup` | Công khai: kết quả tối thiểu từ chỉ báo đủ điều kiện, không lộ hồ sơ ca. |
| GET | `/api/alerts`, `/api/alerts/feed` | Công khai: tổng hợp và bản tin đã duyệt/công khai/còn hạn. |
| GET/POST | `/api/advisories` | Analyst: danh sách, tạo bản tin. |
| GET | `/api/advisories/suggestions` | Analyst: đề xuất từ tín hiệu nội bộ. |
| GET/PATCH | `/api/advisories/:id` | Analyst: đọc/sửa bản tin. |
| POST | `/api/advisories/:id/draft`, `publish`, `reject`, `archive` | Analyst: tạo bản nháp và quyết định xuất bản. |
| GET | `/api/security/alerts` | Analyst: hàng đợi bảo mật. |
| GET/PATCH | `/api/security/alerts/:id` | Analyst: chi tiết, checklist, trạng thái. |
| POST | `/api/security/alerts/:id/note` | Analyst: ghi chú AI theo yêu cầu. |
| POST/GET | `/api/security/reports` | POST công khai nhận báo cáo; GET chỉ analyst. |
| GET/PATCH | `/api/security/reports/:id` | Analyst: đọc và xử lý báo cáo sự cố. |
| GET/POST | `/api/admin/drills` | Admin: lịch sử, sự kiện, tạo đợt `staff_helpdesk.v1`. |
| POST | `/api/admin/drills/:id/cancel` | Admin: chỉ hủy pending. |
| GET/POST | `/api/practice` | Analyst: thông báo tối thiểu và các lượt gắn assignment. |
| GET | `/api/health` | Công khai: chỉ `status`, `checked_at`; có timeout DB và giới hạn nhẹ. |
| GET | `/api/health/details` | Analyst: chẩn đoán tối thiểu, không giá trị env, không gọi AI. |

API công khai cho alert/feed cache tối đa theo cấu hình route (60 giây); các dữ liệu phiên, chẩn đoán và diễn tập dùng `no-store`. Lookup/Precheck coi URL là dữ liệu, không thực hiện HTTP/DNS đến địa chỉ người dùng cung cấp.

## 5. Diễn tập do admin giao

`drill_assignments` là bảng mới duy nhất trong ngoại lệ chốt đã phê duyệt. Admin tạo pending hoặc hủy pending bằng transaction có audit. Analyst nhận thông báo lúc tải layout và poll khoảng 15 giây khi tab đang hiển thị; không có link luyện tập tự phục vụ.

Khi mở, server claim assignment từ pending sang in_progress, gắn analyst trong trạng thái đã lưu. JWT mỗi lượt chứa `assignmentId`, `analystId`, lựa chọn và phiên bản, audience riêng, hạn 30 phút. Server đối chiếu token với trạng thái DB và cập nhật bằng compare-and-swap; token cũ không thể dùng tiến bước lần nữa, đợt đã hủy không được khôi phục bằng request cũ.

Giao diện lượt đang mở chỉ hiện hộp thư, tên bộ phận hư cấu và mã yêu cầu tự nhiên; không có banner/nhãn synthetic, thông tin admin hay checkbox thông báo từng lượt. Ba lượt lấy từ `TRAINING_STEPS`; điểm do rubric/code xác định. Sau hoàn tất/kết thúc sớm mới reveal, giải thích và lưu `result`. Gemini hỗ trợ diễn đạt feedback sau reveal, fallback vẫn hoạt động khi model lỗi.

Audit `drill_*`, usage `training_feedback`/`persona` và sự kiện cũ scope practice được lọc ở SQL trước phân trang analyst; admin đọc nhật ký diễn tập riêng. Không lưu ghi chú tự do hoặc đưa nó vào prompt. Thông báo chương trình, nguyên tắc không kỷ luật/xếp hạng và demo hai trình duyệt nằm trong [README](../README.md#3-diễn-tập-an-toàn-nội-bộ).

## 6. Lưu dữ liệu và triển khai

Kết nối DB được khởi tạo lười với `prepare:false`, `max:1`. Ảnh nén nằm trong PostgreSQL `bytea`, có hạn xóa; cleanup chạy theo thao tác hiện có/script, không giả định có cron. `ai_cache` và `rate_limits` giữ trạng thái qua các invocation serverless. Không có bảng `eval_runs`/`practice_sessions` mới trong đợt này; kết quả diễn tập dùng bảng assignment đã phê duyệt.

Seed ID/entity/cặp đánh giá giữ ổn định. `--refresh-content` chỉ thay nội dung/profile/evidence của seed synthetic, giữ quyết định analyst. Link/package lịch sử là snapshot có thể chứa trích dẫn cũ; cần rà lại trước demo.

Build không chứng minh database, migration, quota hoặc Preview hoạt động. GitHub → Vercel tạo Preview từ branch; migration `0003_drill_assignments.sql` và seed cần áp dụng riêng vào database phù hợp. Báo cáo bàn giao phải ghi commit, URL, kết quả từng lệnh và smoke thật; không merge main trong phạm vi `final/polish`.
