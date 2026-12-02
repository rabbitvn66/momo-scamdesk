# Báo cáo chốt code ScamDesk — 02/12/2026

**Mốc E2E Preview: `62569410`; cây nguồn bàn giao đã được kiểm tra lại sau sửa chữ audit.** Typecheck, lint, **605 unit/integration test**, build và regression gate đều đạt. E2E local trên cây bàn giao **exit 0: 26 passed, 11 skipped**. E2E trên Preview `62569410` **exit 0: 34 passed, 3 skipped, 0 failed**; ba fixture cookie bị skip ở remote đã chạy trong bộ local. Các kết quả theo môi trường, giới hạn kiểm thử và rủi ro còn lại được ghi riêng dưới đây.

## 1. Bản bàn giao và phạm vi

| Nội dung | Giá trị đã xác minh |
|---|---|
| Repository | [rabbitvn66/scamdesk](https://github.com/rabbitvn66/scamdesk) |
| Nhánh làm việc | `final/polish`, xuất phát từ `main` |
| Commit gốc để đối chiếu | `5614c9b5a0ac61fedd31808d12d50d80edd85d86` |
| Commit làm mốc E2E remote | `62569410a1f53a5a88630000e963c459f560f847` |
| Git tree của mốc E2E remote | `2eb61e50f0adf06d1a09268bff842d72e26ee7c4` |
| Commit triển khai đầu tiên của đợt chốt | `06bd8643ee328972fd547cefd03ee39d3131f5d0` |
| Preview đã chạy toàn bộ E2E | [momo-scamdesk-coe3sh7mr-rabbitvn66s-projects.vercel.app](https://momo-scamdesk-coe3sh7mr-rabbitvn66s-projects.vercel.app) — **`READY`**, commit `62569410` |
| Pull request | [PR #13](https://github.com/rabbitvn66/scamdesk/pull/13), **draft** |
| Health đã xác minh | Preview `62569410`: `GET /api/health` HTTP **200**, `status: ok`, lúc **14:00:50 ngày 02/12/2026 (UTC+7)** |
| Production | Chưa merge `main`; chưa promote code hoặc cấu hình môi trường sang Production. Remote `main` vẫn ở `5614c9b5a0ac61fedd31808d12d50d80edd85d86` |
| Gói nguồn để nộp | Preflight ZIP trên `62569410` đã đạt: 368 file, 712.140 byte, CRC hợp lệ, không đường dẫn bị cấm. ZIP bàn giao sẽ tạo sau commit bàn giao; **chưa dùng checksum preflight làm checksum cuối** |

Đợt này thực hiện đúng năm nhóm việc owner duyệt: đăng nhập chung và admin; diễn tập do admin kích hoạt; trang chủ; seed và chữ trên UI; rà lỗi, kiểm thử, tài liệu. Ngoại lệ thêm bảng chỉ áp dụng cho `drill_assignments`. Ngoại lệ tên gửi/mã yêu cầu không có `DEMO` chỉ áp dụng cho diễn tập nội bộ trước reveal. Các ngoại lệ được ghi trong [AGENTS.md](../AGENTS.md) và [thiết kế AI, mục 6.3](../docs/06_ai_design.md).

Dùng npm theo `package-lock.json`. Không thêm thư viện hoặc thay stack. `next` và `eslint-config-next` được nâng bản vá cùng dòng 15 lên **15.5.29** trong phạm vi sửa lỗi bảo mật trước khi nộp.

## 2. Kết quả theo yêu cầu 1 — Một cổng đăng nhập, ba vai trò

Mọi người dùng đăng nhập tại `/login`, qua một verifier `POST /api/auth/login`. `/analyst/login` chuyển về `/login`; endpoint user cũ chỉ redirect POST về endpoint chung, không có verifier hay hạn mức độc lập. Giao diện công khai bỏ hai lựa chọn đăng nhập nhân viên/người dùng.

Server đối chiếu ba cặp biến `USER_DEMO_*`, `ANALYST_DEMO_*`, `ADMIN_DEMO_*`, với schema môi trường kiểm tra cặp thiếu, mật khẩu quá ngắn và email trùng. Mọi lần đối chiếu đều so cả email lẫn mật khẩu của cả ba vai trò bằng digest có cùng độ dài và constant-time comparison. Thông báo sai thông tin không tiết lộ tài khoản tồn tại hoặc vai trò. Login throttle và audit dùng cùng scope; không ghi email, mật khẩu hoặc giá trị cấu hình vào log.

Vai trò do server ký trong JWT. Cookie phiên đổi sang `scamdesk_session`, có `HttpOnly`, `SameSite=Lax`, thời hạn tám giờ và `Secure` khi chạy production. Cookie cũ không được dùng để xác thực và được xóa khi đăng nhập/đăng xuất. JWT primitives tách sang `src/lib/auth/token.ts` để middleware không kéo code đọc cookie, database hoặc ghi sự kiện bảo mật vào Edge runtime.

| Không gian/endpoint | Quyền hợp lệ | Vai trò khác |
|---|---|---|
| `/me/**`, `/api/me` | User | Trang chuyển về không gian của vai trò; API từ chối |
| `/analyst/**`, API analyst | Analyst | Admin không kế thừa quyền analyst; user/khách cũng bị từ chối |
| `/admin/**`, `/api/admin/**` | Admin | Analyst, user và khách bị từ chối |
| `/practice`, `/api/practice` | Analyst có đợt hợp lệ | Không có diễn tập tự phục vụ công khai |
| Chi tiết/xác nhận báo cáo của người gửi | Capability token riêng của ca | Không lấy quyền từ việc có tài khoản user/admin |
| Báo cáo mới, Precheck, tra cứu công khai, cảnh báo công khai | Giữ luồng công khai đã có | Chỉ trả dữ liệu theo hợp đồng công khai |

Middleware chỉ bảo vệ trang. Các API cases, links, packages, indicators, advisories, security, profile, health/details và các API admin được rà riêng ở server. GET chi tiết ca và PATCH kiểm tra quyền trước khi đọc dữ liệu ca; reporter vẫn dùng token theo ca. Các trang server có truy vấn nhạy cảm thêm guard tại chính trang để không phụ thuộc riêng vào layout/middleware.

Kiểm chứng bằng unit/integration cho ma trận quyền, JWT sai/chết hạn/không chữ ký, redirect khác vai trò và open redirect, uniform login errors, cùng test gọi API bằng cookie JWT ký thật. Kiểm tra trực tiếp trên Preview đã xác nhận các vai trò nhận đúng mã trả về trong ma trận API. Trạng thái E2E đầy đủ được tách tại mục 7.

**File chính:** `src/lib/auth/*`, `src/lib/config/env.ts`, `src/middleware.ts`, các trang/route auth, `.env.example`, `src/tests/access.test.ts`, `src/tests/login-security.test.ts`, `src/tests/api-role-matrix.test.ts`, `src/tests/server-page-access.test.ts`, `e2e/auth.spec.ts`.

## 3. Kết quả theo yêu cầu 2 — Diễn tập mù do admin kích hoạt

Thêm bảng và migration `drill_assignments`, có phiên bản kịch bản, trạng thái, người tạo, các mốc thời gian, `result` JSONB và ràng buộc `is_synthetic=true`. Các trạng thái được giới hạn ở `pending`, `in_progress`, `completed`, `cancelled`. Migration bật RLS và thu hồi quyền trực tiếp của các vai trò Supabase công khai; route ứng dụng kiểm tra session riêng.

Trang `/admin` cho admin kích hoạt `staff_helpdesk.v1`, xem danh sách/trạng thái, hủy đợt đang chờ và xem điểm cùng từng tiêu chí sau hoàn tất. Trang nhắc rõ kết quả chỉ dùng đào tạo, không dùng kỷ luật hoặc xếp hạng. Admin không được vào hàng đợi analyst.

Luồng hủy đợt đã kiểm tra live ngày 02/12/2026 trên Preview `7f2e41d`: tạo với `scenario_version=staff_helpdesk.v1` trả **201**, hủy trả **200**, đọc lại danh sách thấy `cancelled`. Request thử thiếu scenario trước đó bị từ chối **400** đúng hợp đồng API; đã sửa payload kiểm tra và xác nhận thành công, không để kết quả này ở trạng thái chờ.

Layout analyst nạp thông báo công việc lúc tải trang và poll khoảng 15 giây, bỏ lượt poll khi tab ẩn hoặc request trước còn chạy. Thông báo dẫn vào ba lượt `TRAINING_STEPS` đã được duyệt. Server ràng buộc assignment và analyst vào token; cập nhật trạng thái có điều kiện để không ghi đè lựa chọn khi replay hoặc request cạnh tranh. Người dùng có thể kết thúc sớm và nhận reveal.

Trước kết thúc, giao diện dùng tên bộ phận và mã yêu cầu hư cấu tự nhiên, không có banner synthetic, tên admin, tên đợt, nhãn luyện tập/diễn tập hoặc `DEMO`. Không có checkbox thông báo ở từng lượt. Title, nội dung, aria label, badge và test hook của màn đang mở dùng cách gọi công việc thông thường. Không có link `/practice` trong menu công khai hoặc menu analyst.

Sự kiện `drill_*`, target của assignment, task feedback/persona và scope training cũ được lọc ngay ở truy vấn audit analyst, kể cả khi người dùng nhập bộ lọc trực tiếp. Usage event của feedback cũng dùng nhóm sự kiện diễn tập. Chẩn đoán dành cho analyst không liệt kê bảng assignment. Admin có danh sách sự kiện và kết quả diễn tập riêng.

Sau hoàn tất hoặc kết thúc sớm, màn hình nói rõ đây là bài diễn tập, hiển thị điểm và giải thích từng tiêu chí. Điểm do code tính; Gemini chỉ hỗ trợ diễn giải feedback sau kết thúc. Khi Gemini lỗi, timeout hoặc hết quota, phản hồi dựng sẵn vẫn hoàn tất luồng. Không tuyên bố có hội thoại AI động hay hai model độc lập.

**Kiểm chứng live:** W14 trên đúng Preview `62569410` đã đạt: admin kích hoạt → analyst làm bài ở viewport **390 × 844** → reveal → admin thấy kết quả lưu lại ở trạng thái `completed`, điểm **100/100**, cả **3 tiêu chí “Đạt”**. Test tìm sự kiện diễn tập từ audit analyst không thấy sự kiện. UI hiển thị feedback có hỗ trợ AI; lượt cuối không thu trạng thái cached nên không suy ra một lời gọi provider mới từ màn reveal. Kiểm chứng model mới không cache được ghi riêng tại mục 6.

**File chính:** `drizzle/0003_drill_assignments.sql`, `src/lib/db/schema.ts`, `src/lib/db/queries/drills.ts`, các route `/api/admin/drills`, `/api/practice`, `src/components/admin/DrillAdminPanel.tsx`, `src/components/analyst/WorkNotice.tsx`, `src/components/practice/PracticePanel.tsx`, `src/lib/sim/training*`, các test `training*`, `e2e/practice.spec.ts`.

## 4. Kết quả theo yêu cầu 3 — Trang chủ và menu

Trang chủ chuyển trọng tâm sang việc nối báo cáo rời rạc thành chiến dịch có bằng chứng. Bỏ hai thẻ phân loại đối tượng. Hero có tiêu đề, một câu giải thích và hai CTA “Gửi thử một báo cáo”, “Đăng nhập”. Nội dung tiếp theo gồm bốn bước, ba năng lực lõi, Precheck/Tra cứu và footer.

Ví dụ bốn bước dùng hai ca seed `...210` và `...211`: lời kể về “đối chiếu 47”, trường trích xuất kèm trích dẫn nguyên văn, dấu hiệu cùng thủ đoạn, rồi người duyệt xem xét. Hai ca có tài khoản và số tiền khác nhau; ví dụ nêu rõ khác biệt và việc lời kể chưa chứng minh cùng thủ phạm. Không trình bày ví dụ này như một quyết định liên kết tự động đã xảy ra.

UI được dựng bằng HTML/CSS/component sẵn có, giữ primary/plum, ưu tiên mobile, phân cấp chữ và khoảng trắng. Menu công khai còn Báo cáo, Mô phỏng chuyển tiền, Cảnh báo lừa đảo, Đăng nhập; khi có session hiển thị liên kết đúng vai trò. Bỏ “Analyst Workspace”, “Luyện tập (P1)” và thuật ngữ nội bộ khỏi menu.

`color-contrast.test` nằm trong bộ Vitest đã đạt. E2E mobile local kiểm tra 360/390 px, một H1, nhãn trường nhập, thao tác bàn phím, focus, chiều cao nút và không tràn ngang. Kết quả mock/UI này được phân biệt với kiểm tra backend thật ở mục 7.

**File chính:** `src/app/page.tsx`, `src/components/common/SiteChrome.tsx`, `src/app/(public)/layout.tsx`, `src/app/analyst/layout.tsx`, `e2e/a11y-mobile.spec.ts`.

## 5. Kết quả theo yêu cầu 4 — Seed và chữ hiển thị

Biên tập **37 ca duy nhất**: 9 ca trong `cases.seed.json`, 28 ca trong `cases.demo.json`; `cases.new.json` giữ bản sao đồng nhất của 7 ca đã được ghép vào kho. Giữ nguyên ID, entities và scenario family. Lời kể có độ dài, cách viết, kênh, giờ giấc và số tiền khác nhau; summary được viết ngắn, trọn câu. Định danh vẫn là `DEMO-…`, domain `.example`, tên đơn vị giả mạo hư cấu. Nhắc Zalo/Facebook chỉ để mô tả kênh, không tuyên bố tích hợp.

Tactic profile có evidence trích nguyên văn từ raw text. Provenance và mức bằng chứng phản ánh việc có nội dung được chép lại, lời nhớ của người báo hoặc thiếu bằng chứng; không đồng loạt một nhãn. Fixture được ghi rõ là biên tập thủ công, không giả làm kết quả AI vừa chạy. Phân bố trạng thái, outcome và thời gian không đều tăm tắp; UI của ca vẫn gắn nhãn synthetic.

Lệnh `npm run db:seed -- --refresh-content` chỉ cập nhật ca `source=seed` và `is_synthetic=true`, trong transaction; làm mới content/profile/evidence, không ghi đè entity hay quyết định analyst của ca đã có. Kiểm tra database ngay sau refresh xác nhận **37 ca fixture, 280 evidence nguyên văn**, hash dữ liệu quyết định/entity của **9 ca gốc** giữ nguyên, **57 liên kết**, **6 gói đề nghị** và các ca khác giữ nguyên. Các live E2E chạy sau kiểm tra này có thể tạo thêm bản ghi synthetic theo luồng sản phẩm; không suy ra tổng số bản ghi toàn DB bất biến suốt đợt kiểm thử.

Cặp eval dùng tham chiếu scenario/variant của simulator, không phụ thuộc câu chữ của 37 ca seed này. Chỉ sửa ghi chú lỗi mã hóa; không sửa nhãn, ngưỡng hoặc trọng số để làm đẹp kết quả. Hồi quy luật không phát sinh sai khác mới; U30 được giữ như baseline đã biết.

Các nhãn họ kịch bản, vai giả mạo, provenance, mức bằng chứng, trạng thái, entity, bản tin và tín hiệu URL được ánh xạ sang tiếng Việt; mã ca hiển thị theo tham chiếu ngắn. Bỏ `illustrative`/config ID khỏi kết quả Precheck. Khẩu hiệu trung tâm chỉ còn một lần trên trang chủ.

Rà ảnh P0 còn phát hiện hai trạng thái audit hiển thị dạng enum. Bản bổ sung sau mốc remote `62569410` chỉ thêm nhãn cho năm trạng thái hiện có `reviewed`, `exported`, `open`, `acknowledged`, `new` vào từ điển dùng chung; không thay event hoặc dữ liệu lưu. Hai file test liên quan có **17/17 test đạt**, ESLint tại file thay đổi exit 0; không thêm test chỉ lặp lại bảng nhãn. Sau đó đã chạy lại toàn bộ typecheck/lint/605 test/build/regression và E2E local trên cây nguồn có đủ năm nhãn, đều exit 0.

Ảnh chụp một liên kết vừa sinh trên Preview phát hiện enum còn nằm trong câu lý do so sánh, chẳng hạn `Trùng khớp (transfer_money)`. Đã thêm formatter chỉ ở lớp hiển thị, nhận đúng ba mẫu do code matching tạo và tiền tố counter-evidence, ánh xạ giá trị qua bộ nhãn có sẵn và đổi `vs` thành “với”. Nội dung AI tự do, trích dẫn, `evidence_a/b`, raw text, lý do quyết định của chuyên viên và dữ liệu matching lưu trong DB đều được giữ nguyên. Năm test riêng đã đạt. Kiểm tra read-only trên Preview `62569410` cũng đạt: **9 trường lý do** hiển thị nhãn người dùng đọc được, **15 trích dẫn** giữ nguyên so với baseline lưu trước đó và nội dung DOM; desktop/mobile 390 px không tràn ngang, không gửi request thay đổi dữ liệu nghiệp vụ.

**Lưu ý có chủ đích:** liên kết và package lịch sử được giữ để bảo toàn audit, có thể còn trích văn bản seed cũ. README/manifest yêu cầu kiểm tra lại bằng chứng và chạy lại matching trước khi dùng chúng trong demo; không âm thầm thay quyết định cũ bằng kết quả mới.

**File chính:** `data/seed/cases.*.json`, `data/seed/DEMO_MANIFEST.md`, `scripts/seed.ts`, `src/lib/analyst/labels.ts`, các UI case/bản tin/bảo mật/Precheck, `src/tests/seed-demo.test.ts`, `src/tests/seed-refresh.test.ts`, `src/tests/reason-display.test.ts`, báo cáo regression.

## 6. Kết quả theo yêu cầu 5 — Rà lỗi, vận hành và tài liệu

### Các lỗi đã sửa trong phạm vi

| Lỗi/thiếu sót | Hành vi sau sửa |
|---|---|
| Hai cổng login, cookie mang tên analyst, thiếu vai trò admin | Một verifier và cookie trung tính; quyền đúng ba vai trò, redirect theo server |
| Có thể dựa riêng vào middleware/layout để bảo vệ trang/API | API và trang server nhạy cảm tự kiểm tra vai trò trước đọc dữ liệu |
| Chi tiết ca đọc DB trước khi loại người không có quyền | Guard/capability đi trước truy vấn dữ liệu ca |
| Diễn tập công khai và tự tiết lộ trước khi làm | Chỉ admin giao đợt; analyst nhận thông báo công việc; reveal sau kết thúc |
| Audit/usage có thể tiết lộ diễn tập cho analyst | Lọc ở truy vấn server, kể cả bộ lọc trực tiếp |
| Cookie/server logging bị kéo vào middleware bundle | JWT primitives tách thành module Edge-safe |
| Catch ghi Error thô có thể chứa tham số DB/cấu hình | Log chỉ còn ngữ cảnh sự kiện cố định; test kiểm tra không lộ sentinel bí mật |
| PATCH xác nhận ca duyệt mảng tùy ý trước xác thực | Đếm body theo stream tối đa 64 KiB; guard trước Zod; tối đa 20 phần tử mỗi danh sách trước duyệt mảng |
| PATCH thiếu giới hạn chuỗi/số tiền/ngày giờ | Giới hạn trường; số tiền nguyên không âm tối đa 10 tỷ; kiểm tra ISO/local datetime và offset hợp lệ |
| Validation mới không tương thích ô hạn xử lý dạng ngày | Tách `due_at` để nhận ngày lịch hợp lệ hoặc timestamp; `transaction_time` vẫn bắt buộc có giờ |
| Promote/revoke thành công nhưng badge/nút chỉ báo vẫn cũ | Parent tải lại dữ liệu hồ sơ qua callback async sau POST; không dựa vào router refresh cho state client |
| Precheck có handler thừa trong countdown effect | Bỏ bản không được dùng; giữ handler nút chuyển chuyên viên và countdown thật |
| Enum/ID cấu hình lộ trên bản tin/Precheck | Nhãn tiếng Việt và diễn giải người dùng đọc được |
| Trạng thái trong audit còn hiện enum thô | Bổ sung năm nhãn trạng thái vào từ điển hiển thị; event/dữ liệu giữ nguyên |
| Enum nằm trong câu lý do liên kết/counter-evidence | Formatter chỉ dịch ba mẫu do code tạo; giữ nguyên mọi trích dẫn và dữ liệu lưu |
| Hướng dẫn bảo mật hiển thị mã sự kiện nội bộ | Đổi mã trong câu hướng dẫn sang mô tả tiếng Việt; giữ nguyên rule/event code |
| Seed/evidence thiếu tự nhiên hoặc không có trích dẫn | Lời kể được biên tập, evidence kiểm tra nguyên văn, refresh giữ quyết định lịch sử |
| Comment/ghi chú lỗi mã hóa, import/helper không dùng | Sửa encoding và dọn đúng vị trí; lint cuối không cảnh báo |
| Database Preview thiếu bảng bản tin đã có trên main | Áp dụng migration advisories đã có, rồi migration assignment của đợt chốt |
| Next.js bản cũ có cảnh báo bảo mật nghiêm trọng | Nâng Next và ESLint config đồng bộ lên 15.5.29; không dùng audit force |
| Cấu hình Gemini cũ trả 404 cho lời gọi mới | Đổi model riêng Preview của nhánh; xác minh extraction/compare thành công không dùng cache |

### Database và cấu hình đã tác động

Đã áp dụng migration `0002` cho advisories vốn đã nằm trên main nhưng chưa có trong database được dùng, và migration mới `0003` cho `drill_assignments`. Việc bổ sung advisories là khôi phục schema của tính năng đã có, không phải thêm phạm vi tính năng hoặc bảng mới vào thiết kế của đợt chốt.

Database demo đang được dùng chung. Migrations và seed refresh là **thay đổi thật trên DB chung**; việc không merge main không có nghĩa DB không thay đổi. Refresh không dùng `--reset`, không xóa ca khác và không ghi đè quyết định lịch sử. Các kiểm tra live tạo thêm báo cáo, audit, package và assignment synthetic phục vụ kiểm thử.

Ba cặp tài khoản demo, tương ứng sáu biến email/mật khẩu, được cấu hình cho **Preview của nhánh**. Không promote cấu hình Production. Báo cáo không chứa credential, cookie, connection string hoặc giá trị API key. Cách đăng nhập dùng thử được mô tả trong README với các giá trị mẫu công khai.

`GEMINI_MODEL` được override riêng cho Preview `final/polish` thành `gemini-3.5-flash-lite`, sau khi model cũ trả HTTP 404 cho lời gọi mới. [Tài liệu chính thức của model](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) xác nhận model ổn định, còn được hỗ trợ và có Free Tier. Không bật thanh toán, không đổi API key, không thay cấu hình Production. `.env.example`, README và docs 06 cập nhật cùng cấu hình mẫu.

**Fresh AI đã xác minh trên Preview `df498095`:** hai lời gọi `extract.v3` lúc **13:49:35** và **13:50:19 ngày 02/12/2026 (UTC+7)** có `cached=false`, `success=true`, model `gemini-3.5-flash-lite`, thời lượng lần lượt **3.179 ms** và **2.983 ms**. Đối chiếu database xác nhận hai ca QA mới ở trạng thái `ready`, dùng model mới; browser/API ghi nhận **8 và 7 evidence nguyên văn**, `degraded=false`. Có **10 lời gọi mới `compare.v2` thành công**, khoảng **2,2–2,7 giây/lượt**. Đây là bằng chứng mới độc lập với feedback W14 đã cache. Test browser riêng đã tiếp tục xác nhận liên kết vừa sinh giữa hai ca QA, từ `suspected_link` sang `confirmed_link`; kết quả này không suy ra chỉ từ việc AI trả lời thành công.

Preview kiểm thử `62569410` đã **`READY`**. Lần gọi `GET /api/health` thật lúc **14:00:50 ngày 02/12/2026 (UTC+7)** trả **HTTP 200**, `status: ok`; health không trả giá trị biến môi trường, quyền của health/details được kiểm tra riêng. Cửa sổ 20 phút đã quan sát trên deployment này không có runtime log mức error/fatal. Đây là kết quả quan sát tại thời điểm kiểm tra; health không thay thế kiểm tra quyền, nghiệp vụ hoặc lời gọi model mới.

**Kiểm tra lộ secret trên đúng Preview `62569410`:** tải 15 trang HTML, gồm phần công khai và không gian ba vai trò, cùng 24 JavaScript asset được các trang tham chiếu, tổng **1.155.922 byte**. Không phát hiện mẫu Google API key, URI database chứa credential, private key, GitHub token hoặc JWT đã ký trong các nội dung này; lượt quét exit 0. Body trang và cookie không được lưu trong báo cáo/artifact. Phép quét dùng các mẫu bí mật thông dụng và các trang đã chọn, không phải bảo đảm hình thức rằng mọi dạng secret ở mọi đường dẫn đều không thể lộ.

**Bản tin và bảo mật đã kiểm tra live ngày 02/12/2026 trên Preview `7f2e41d`:** hàng đợi bảo mật có bốn báo cáo đang mở, đọc được nội dung, lọc trạng thái và hiển thị ở chiều rộng 390 px; không đổi quyết định đang có. Với một bản tin synthetic riêng của lượt QA: tạo bản nháp → nhập ghi chú review → xuất bản qua UI → kiểm tra bản tin có trong feed công khai và không kèm trường nội bộ → archive qua API → xác nhận không còn trong feed. Các bước có ảnh chụp/kết quả đối chiếu; đây là chứng cứ trên `7f2e41d`, không được ghi thành một lần chạy lại trên `62569410`.

### Tài liệu đã đồng bộ

README cập nhật cách chạy bằng npm, công nghệ/thư viện và giấy phép, công cụ Gemini/Claude/ChatGPT-Codex, ba vai trò, thông báo chương trình ở cấp tổ chức, demo hai trình duyệt, migration, refresh seed, giới hạn dữ liệu và đóng gói nguồn. Font được mô tả đúng là Be Vietnam Pro với system fallback.

`AGENTS.md`, docs 06/08/10 ghi đúng ngoại lệ và phạm vi; docs 07/09 mô tả kiến trúc/stack thực tế, bỏ các tuyên bố stub hoặc kết quả triển khai chưa được kiểm chứng. `drizzle/README.md` đồng bộ hướng dẫn migration/npm. Không thêm tính năng, trang hoặc bảng ngoài danh sách owner duyệt.

## 7. Các lệnh đã chạy và kết quả thật

Chuỗi gate theo yêu cầu dùng npm:

```bash
npm run typecheck && npm run lint && npm run test && npm run build && npm run regression:rules && npm run e2e:new
```

Các bước và môi trường được ghi riêng để không gộp test mock, skip và live thành một con số thành công. Lượt thực chạy `npm run typecheck && npm run lint && npm run test && npm run build && npm run regression:rules` đã **exit 0** trên `62569410`, rồi được chạy lại thành công trên **cây nguồn bàn giao có thêm năm nhãn audit**. E2E local cũng đã chạy lại trên cây nguồn đó và exit 0. Khi chạy lượt sau, Git HEAD vẫn là `62569410` nhưng working tree đã có dòng nhãn bổ sung chưa commit; không dùng riêng HEAD để khẳng định bản nguồn chưa chứa sửa đổi này. E2E remote thuộc Preview bất biến `62569410` trước dòng nhãn bổ sung.

| Lệnh/lượt kiểm tra | Kết quả thực tế | Giới hạn cần đọc cùng kết quả |
|---|---|---|
| `npm ci` | Hoàn tất | Dùng lockfile của repo; không thêm dependency |
| `npm run typecheck` | **Đạt**, exit 0 | TypeScript strict |
| `npm run lint` | **Đạt**, exit 0, **0 cảnh báo ESLint** | Thông báo cấu hình npm của máy chạy không phải lỗi lint source |
| `npm run test` | **72 file, 605 test đạt**, exit 0 | Gồm contrast, quyền, seed, training, resilience, giới hạn PATCH, ngày hạn xử lý và bảo toàn trích dẫn khi hiển thị lý do |
| `npm run build` | **Đạt**, Next.js **15.5.29**, exit 0 | Compile và sinh 28/28 trang hoàn tất |
| `npm run regression:rules` | **Đạt baseline**, exit 0 | Precheck **60/60**, URL **45/46**, bảo mật **29/29**; không phải 100% mọi ca |
| `npm run e2e:new` — local, cây nguồn bàn giao | **26 passed, 11 skipped**, exit 0, **58,0 giây** | Có năm nhãn audit bổ sung; ba fixture cookie đã chạy. 11 test cần backend/credential live được skip ở local và có kiểm chứng tương ứng trong lượt remote |
| `npm run e2e:new` — Preview `62569410` | **34 passed, 3 skipped, 0 failed**, exit 0, **9,0 phút** | Ba skip đúng ba fixture signed-cookie chỉ chạy local; ba vai trò thật, P0, W14, W15 và các luồng công khai đều đã chạy live |
| Browser regression bổ sung trên `df498095` | **2/2 đạt**, exit 0, khoảng 3,5 phút | Ngày hạn xử lý và promote/revoke cập nhật ngay; fresh AI → analyst xác nhận liên kết thật giữa hai ca QA |
| Browser read-only nhãn/trích dẫn trên `62569410` | **1/1 đạt**, exit 0, **32,7 giây** | 9 trường lý do, 15 trích dẫn nguyên vẹn; desktop/mobile 390 px không tràn ngang; không mutation nghiệp vụ |
| Test liên quan sau bổ sung nhãn audit | **2 file, 17/17 test đạt**, exit 0; ESLint file thay đổi exit 0 | Sau đó đã chạy lại full source gates và local E2E trên cây bàn giao; không gán full remote625 cho bản bổ sung |
| Chức năng bản tin/bảo mật/hủy pending trên `7f2e41d` | **Đã kiểm chứng live** ngày 02/12/2026 | Bản tin QA publish→public feed→archive; đọc/lọc hàng đợi bảo mật ở 390 px; pending create 201→cancel 200→`cancelled`. Không gán kết quả này cho một lần rerun trên SHA cuối |
| `npm audit --omit=dev` | Còn **4 package cảnh báo: 3 high, 1 moderate** | Không báo sạch audit; phân tích mức tiếp cận ở mục 9 |
| Quét secret trong HTML/JS của Preview `62569410` | **Đạt phạm vi quét**, exit 0; không phát hiện | 15 trang, 24 JS asset, 1.155.922 byte; mẫu key/credential URI/private key/token/JWT phổ biến; không lưu cookie/body |
| ZIP preflight từ `62569410` | **Đạt**, 368 file, 712.140 byte, CRC hợp lệ; 0 đường dẫn bị cấm | `.env.example` được loại khỏi archive; đây chưa phải ZIP cuối có báo cáo bàn giao |
| Kiểm tra Gemini mới trên Preview `df498095` | **Đạt:** 2 extraction không cache, 10 comparison mới thành công | Hai ca `ready`, 8/7 evidence nguyên văn, `degraded=false`; không lấy kết quả cache W14 làm bằng chứng fresh AI |

Regression đã được chạy lại riêng trên đúng HEAD `62569410a1f53a5a88630000e963c459f560f847`; [bản Markdown](rules-regression.md) và [JSON](rules-regression.json) ghi đúng SHA và kết quả. Ca URL U30 giữ nguyên nhãn/baseline: khác biệt đến từ cách parser diễn giải dấu gạch chéo ngược. Không đổi nhãn hoặc ngưỡng để xóa sai khác; việc sửa đặc tả cần quyết định riêng.

**Lịch sử các lượt trước:** Preview `06bd8643` có **32 passed, 3 skipped, 2 failed**, exit 1; hai test user/admin hết timeout tổng 30 giây ở request API bị cấm cuối cùng, sau khi đăng nhập/redirect đã đúng. Chỉ timeout của test nhiều bước được tăng lên 120 giây, không nới assertion. Lượt `df498095` dừng chủ động **exit 130 ở 4/37**, trước mutation live, để sửa enum vừa phát hiện từ ảnh browser. Một lượt local đồng thời có **6 passed, 11 skipped, 20 failed** do Chromium/SkFontMgr gặp SIGTRAP; sửa môi trường chạy bằng `FONTCONFIG_PATH=/etc/fonts` và bỏ `FONTCONFIG_FILE`, không đổi test ứng dụng, rồi chạy lại đạt **26/11**, exit 0. Các lượt lỗi/dừng không được tính là pass; kết quả đạt cuối của từng môi trường nằm trong bảng.

Các test mới kiểm tra guard trước DB/Zod, body/mảng quá lớn không mutation, ngày lịch hợp lệ/năm nhuận/ngày không tồn tại và việc `transaction_time` vẫn cần giờ. `cases-patch-limits` có 33 test. `reason-display` có năm test giữ nguyên AI/free text, trích dẫn và dữ liệu nguồn khi dịch đúng ba mẫu lý do do code tạo. Lượt targeted sau sửa lý do (`reason-display`, `matching`, `seed-demo`) đạt **31/31**; các test này đã nằm trong tổng **605**, không cộng dồn. `git diff --check` đạt.

**Browser proof bổ sung trên `df498095` đã đạt:** lưu `due_at=2026-12-03` từ ô ngày và đọc lại đúng giá trị; thao tác trên hai ca QA do lượt kiểm tra tạo trước đó. Sau promote, nút đổi ngay thành “Rút khỏi danh sách”, badge thành “Đã đưa vào danh sách tra cứu”, lookup tìm thấy. Sau revoke, nút đổi ngay thành “Đưa vào danh sách tra cứu”, badge thành “Chưa đưa vào danh sách tra cứu”, lookup không còn tìm thấy. Không reload hoặc điều hướng giữa POST và assertion trạng thái. Kết quả này kiểm chứng callback tải lại dữ liệu client; không sửa quyết định của chín ca seed gốc.

Lượt bổ sung còn tạo hai ca QA có extraction mới, nhận liên kết đề xuất rồi analyst xác nhận liên kết đó. Tổng kết quả **2/2** được ghi ở bảng; không thay quyết định của seed cũ.

## 8. Kiểm tra Preview và đối chiếu luồng

**Phân biệt cách kiểm tra:** đã duyệt tay trang chủ/menu và màn bắt đầu báo cáo ẩn danh trên `df498095`: CTA điều hướng đúng, nút gửi bị vô hiệu khi nội dung rỗng và được bật sau khi điền mẫu; không quan sát lỗi console của ứng dụng trong các màn này. Precheck và Alerts đã được xem trực tiếp ở lượt trước. Các luồng có đăng nhập/nghiệp vụ sâu được kiểm tra bằng Playwright trên backend thật và xem lại ảnh chụp kết quả, không ghi nhận toàn bộ chúng là thao tác duyệt tay.

| Luồng | Kết quả đã quan sát | Mốc và giới hạn |
|---|---|---|
| Health công khai | Preview `62569410` đã `READY`; HTTP 200, `ok` lúc 14:00:50 ngày 02/12/2026 (UTC+7) | Đã kiểm chứng trên đúng deployment `62569410` |
| Login ba vai trò và API bị cấm | Cả ba test vai trò thật đã đạt trên Preview `62569410`; quyền trang/API đúng ma trận | `62569410`; giữ nguyên assertion khi tăng timeout test nhiều bước |
| Báo cáo ẩn danh → xác nhận → analyst → package → audit | P0 live đạt trên Preview `62569410`; tạo báo cáo/xác nhận và package thật. Màn bắt đầu báo cáo/CTA đã duyệt tay trên `df498095` | P0 cuối trên `62569410`; không đánh đồng phần duyệt tay màn đầu với toàn bộ luồng Playwright |
| Precheck, Tra cứu, Cảnh báo | Các test tương ứng và W15 đã đạt trong lượt remote cuối; empty state cảnh báo hiển thị được | `62569410`; giới hạn phát hiện/matching được giữ trong chữ giải thích sản phẩm |
| Ngày hạn xử lý; promote/revoke chỉ báo | Bổ sung trên `df498095` đạt: ngày `2026-12-03` lưu được; badge/nút đổi tức thì không reload; lookup matched sau promote và unmatched sau revoke | Đã kiểm chứng trên ca QA của lượt kiểm tra, không thay quyết định seed gốc |
| Trích xuất/so sánh mới → xác nhận liên kết | Fresh AI và browser bổ sung trên `df498095` đạt: hai ca mới `ready`, evidence nguyên văn, 10 comparison mới; analyst xác nhận liên kết vừa sinh | Đã đạt trong lượt bổ sung 2/2; không thay quyết định seed cũ |
| Nhãn trong lý do liên kết và trích dẫn | Trên `62569410`, 1 test read-only đạt: 9 trường lý do có nhãn đúng, 15 trích dẫn đúng baseline và DOM; desktop/mobile 390 px không tràn ngang | Đã kiểm chứng, không có request mutation nghiệp vụ |
| Bản tin và bảo mật hệ thống | Live trên `7f2e41d` đạt: hàng đợi bốn báo cáo mở, đọc/lọc/mobile 390 px; bản tin QA draft→review note→publish UI→public feed không lộ trường nội bộ→archive→khỏi feed | Đã có bằng chứng live; không đổi quyết định bảo mật cũ và không ghi đây là lượt rerun trên `62569410` |
| Admin → analyst → reveal → admin | W14 live trên Preview `62569410` đã đạt: `completed`, 100/100, ba tiêu chí “Đạt”; analyst ở 390 × 844 | `62569410`; phép thử lời gọi AI mới được đối chiếu riêng ở mục 6 |
| Hủy assignment pending | Live trên `7f2e41d` đạt: payload `staff_helpdesk.v1` tạo 201, hủy 200, danh sách trả `cancelled`; thiếu scenario trả 400 | Đã kiểm chứng ngày 02/12/2026; đây là đợt QA riêng |
| Mobile và accessibility | Các test mobile/UI và W14 live thuộc lượt cuối đạt; kiểm tra riêng nhãn/trích dẫn ở 390 px không tràn ngang | `62569410`; ảnh chụp/overflow check không thay thế toàn bộ đánh giá accessibility |
| ZIP nộp | Preflight `62569410` đã đạt: 368 file, 712.140 byte, CRC hợp lệ, không đường dẫn bị cấm; `.env.example` đã bị loại khỏi archive | ZIP cuối tạo sau commit báo cáo; kiểm tra danh sách/checksum của archive cuối riêng |

**Mốc phiên bản bàn giao:** báo cáo giữ riêng SHA `62569410` và URL Preview bất biến đã chạy E2E remote. Sau mốc này, cây bàn giao bổ sung một dòng với năm nhãn tiếng Việt trong từ điển audit và báo cáo/metadata regression; không thay logic nghiệp vụ hoặc thêm test mới. Toàn bộ typecheck/lint/**605 test**/build/regression và E2E local **26/11** đã được chạy lại trên cây nguồn có dòng nhãn này trước commit bàn giao. Chỉ kết quả remote **34/3** vẫn thuộc Preview `62569410` trước dòng nhãn; không trình bày nó như một lần chạy lại remote trên commit sau. SHA commit bàn giao và kiểm tra Preview bổ sung được ghi tại [PR #13](https://github.com/rabbitvn66/scamdesk/pull/13) và phản hồi bàn giao.

ZIP được tạo từ HEAD sau commit bàn giao rồi kiểm tra CRC, danh sách file và mẫu loại trừ. Tên file, SHA-256, kích thước và số file **của archive cuối** được cung cấp cùng ZIP tại PR/phản hồi bàn giao; không lấy checksum preflight làm checksum cuối, cũng không ghi một checksum tự tham chiếu vào báo cáo nằm trong chính archive đó.

## 9. Rủi ro còn lại và giới hạn kết luận

### Dependency audit

| Thành phần | Phát hiện còn lại | Đánh giá theo code hiện tại |
|---|---|---|
| Next 15.5.29 / PostCSS gián tiếp 8.4.31 | Next được tính moderate qua PostCSS; PostCSS có high | PostCSS trực tiếp là 8.5.33. Không tìm thấy pipeline runtime nhận CSS của người dùng; đường build vẫn mang package bị cảnh báo. Chưa được gọi là đã vá toàn bộ |
| Sharp 0.34.5 | High ở dependency xử lý ảnh | Không có import Sharp/`next/image`, route phục vụ ảnh tải lên hoặc remote image pattern trong app. Ảnh báo cáo kiểm tra magic bytes rồi gửi Gemini. Chưa thấy đường user-controlled decode trong ứng dụng; đây là đánh giá tiếp cận, không xóa cảnh báo package |
| Zod 3.25.76 | High, tiêu thụ bộ nhớ khi validation collection quá lớn | Đã chặn đường PATCH ca công khai bằng byte/cardinality/authorization. Các route analyst cho bản tin/chỉ báo vẫn chưa có giới hạn byte/cardinality trước Zod ở mọi nơi; `.max()` của Zod 3 không tự dừng duyệt phần tử |

Không dùng `npm audit fix --force`, không đổi Zod/Next sang major mới trong đợt chốt. Nguồn advisory: [Zod](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5), [PostCSS](https://github.com/advisories/GHSA-6g55-p6wh-862q), [Sharp/librsvg](https://github.com/advisories/GHSA-wq5f-xc86-pv6w). Khi triển khai lâu dài, cần xử lý dependency và giới hạn request đồng bộ; ma trận quyền không thay thế biện pháp chống tiêu thụ tài nguyên.

### Giới hạn dữ liệu, AI và kiểm thử

- **U30 còn khác baseline.** Đây là điểm cần chốt đặc tả URL; chưa đổi nhãn hoặc parser.
- **Bằng chứng lịch sử có thể thuộc seed cũ.** Các quyết định, link và package được giữ để bảo toàn audit. Cần đối chiếu lại trước demo.
- **Database dùng chung đã thay đổi schema và nội dung seed.** Không mô tả Preview như môi trường database độc lập hoặc nói mọi thứ Production đều bất biến.
- **Tài khoản dùng thử là tài khoản demo.** Môi trường chỉ dành cho dữ liệu synthetic; không dùng làm hệ thống xác thực nhiều người dùng thật hoặc đưa dữ liệu nhạy cảm vào đó.
- **AI Preview đã có phép thử mới, Production chưa đổi cấu hình.** Lỗi model cũ HTTP 404 được khắc phục ở Preview của nhánh bằng `gemini-3.5-flash-lite`. Không suy ra model cấu hình cũ ở Production hoạt động. Quota/độ trễ vẫn có thể thay đổi; fallback và thông báo lỗi tiếng Việt tiếp tục cần thiết.
- **Các loại kiểm thử có phạm vi khác nhau.** Remote cuối đạt 34 test, ba fixture cookie chỉ chạy local; kết quả mock, health hoặc API riêng không được dùng thay cho luồng nghiệp vụ live. ZIP cuối có metadata riêng trong bàn giao, không dùng metadata của preflight.
- **Hồi quy luật không phải độ chính xác thực tế.** Bộ ca synthetic nhỏ và nhãn do nhóm dựng; không suy ra năng lực trên dữ liệu khách hàng thật.

## 10. Những việc cố ý không làm

- Không merge `main`, không promote code hoặc cấu hình Production.
- Không thêm module, dependency, trang hoặc bảng ngoài phạm vi được owner duyệt; không mở LMS, phân công nhiều nhân viên, bảng xếp hạng hoặc chiến dịch gửi tin ra ngoài.
- Không kết nối MoMo/ngân hàng thật; không gửi thông điệp giả, email/công văn; không tuyên bố đã chặn hoặc thu hồi tiền.
- Không yêu cầu owner gửi secret qua chat và không đưa secret/cookie vào repo, báo cáo hoặc gói nộp.
- Không thay rubric/ground truth bằng quyết định của LLM, không để AI tự xác nhận liên kết hoặc promote chỉ báo.
- Không dùng `--reset` để thay dữ liệu có quyết định lịch sử, không xóa hoặc viết lại các quyết định đó để khớp seed mới.
- Không đổi nhãn U30/holdout, ngưỡng hoặc trọng số để làm đẹp regression; không đánh đồng matching evaluation với kiểm tra luật.
- Không nâng dependency major hoặc refactor giới hạn request toàn hệ thống trong lúc chốt; các rủi ro còn lại đã liệt kê.

ZIP loại bỏ toàn bộ `.env*` (kể cả `.env.example` trong archive), `.git`, `node_modules`, `.next`, báo cáo/traces E2E, `__MACOSX`, `.DS_Store` và các file tạm. `.env.example` vẫn được giữ trong repository theo yêu cầu; người nhận ZIP tái tạo cấu hình local từ bảng biến trong README. Archive preflight đã qua CRC và kiểm tra danh sách loại trừ; archive bàn giao sau commit báo cáo phải được kiểm tra riêng, không dùng lại checksum preflight.

## Phụ lục A. Danh sách đầy đủ file thay đổi

Danh sách dưới đây đối chiếu `main` tại `5614c9b5a0ac61fedd31808d12d50d80edd85d86` với bản ứng dụng đã push `62569410a1f53a5a88630000e963c459f560f847`: **121 file, gồm 18 file thêm và 103 file sửa; không xóa file**. Danh sách bao gồm các sửa bổ sung, timeout test, cấu hình mẫu model và formatter lý do liên kết. Báo cáo `reports/final-polish.md` bổ sung một file tài liệu bàn giao, thành **122 file: 19 file thêm, 103 file sửa**. Metadata hai báo cáo regression được cập nhật theo HEAD thực chạy; tên file vẫn trong danh sách. SHA commit bàn giao được ghi tại PR/phản hồi bàn giao, tách với SHA ứng dụng đã kiểm thử.

`A`: thêm mới. `M`: sửa.

| Trạng thái | File |
|---|---|
| M | `.env.example` |
| M | `AGENTS.md` |
| M | `README.md` |
| M | `data/eval/pairs.dev.json` |
| M | `data/eval/pairs.holdout.json` |
| M | `data/seed/DEMO_MANIFEST.md` |
| M | `data/seed/cases.demo.json` |
| M | `data/seed/cases.new.json` |
| M | `data/seed/cases.seed.json` |
| M | `docs/06_ai_design.md` |
| M | `docs/07_system_architecture.md` |
| M | `docs/08_data_design.md` |
| M | `docs/09_technical_stack.md` |
| M | `docs/10_mvp_scope.md` |
| A | `drizzle/0003_drill_assignments.sql` |
| M | `drizzle/README.md` |
| M | `e2e/a11y-mobile.spec.ts` |
| M | `e2e/alerts.spec.ts` |
| M | `e2e/analyst-security.spec.ts` |
| A | `e2e/auth.spec.ts` |
| M | `e2e/lookup.spec.ts` |
| M | `e2e/practice.spec.ts` |
| M | `e2e/precheck.spec.ts` |
| M | `e2e/security-report.spec.ts` |
| M | `e2e/smoke.spec.ts` |
| M | `package-lock.json` |
| M | `package.json` |
| M | `playwright.config.ts` |
| M | `reports/rules-regression.json` |
| M | `reports/rules-regression.md` |
| M | `scripts/crawl/check-cache-keys.ts` |
| M | `scripts/crawl/collect.ts` |
| M | `scripts/seed.ts` |
| M | `src/app/(public)/layout.tsx` |
| M | `src/app/(public)/login/page.tsx` |
| M | `src/app/(public)/me/page.tsx` |
| M | `src/app/(public)/practice/page.tsx` |
| M | `src/app/(public)/report/[id]/page.tsx` |
| A | `src/app/admin/page.tsx` |
| M | `src/app/analyst/audit/page.tsx` |
| M | `src/app/analyst/cases/[id]/page.tsx` |
| M | `src/app/analyst/intel/[id]/page.tsx` |
| M | `src/app/analyst/intel/page.tsx` |
| M | `src/app/analyst/layout.tsx` |
| M | `src/app/analyst/login/page.tsx` |
| M | `src/app/analyst/page.tsx` |
| M | `src/app/analyst/security/page.tsx` |
| M | `src/app/analyst/security/reports/page.tsx` |
| A | `src/app/api/admin/drills/[id]/cancel/route.ts` |
| A | `src/app/api/admin/drills/route.ts` |
| M | `src/app/api/advisories/suggestions/route.ts` |
| M | `src/app/api/auth/login/route.ts` |
| M | `src/app/api/auth/user/login/route.ts` |
| M | `src/app/api/cases/[id]/route.ts` |
| M | `src/app/api/cases/route.ts` |
| M | `src/app/api/practice/route.ts` |
| M | `src/app/api/precheck/refer/route.ts` |
| M | `src/app/api/security/reports/route.ts` |
| M | `src/app/page.tsx` |
| A | `src/components/admin/DrillAdminPanel.tsx` |
| M | `src/components/analyst/AdvisoryEditorClient.tsx` |
| M | `src/components/analyst/AdvisoryStudioListClient.tsx` |
| M | `src/components/analyst/AuditModel.ts` |
| M | `src/components/analyst/IndicatorsPanel.tsx` |
| M | `src/components/analyst/PackagesCard.tsx` |
| M | `src/components/analyst/SecurityAlertsClient.tsx` |
| M | `src/components/analyst/SecurityReportsClient.tsx` |
| A | `src/components/analyst/WorkNotice.tsx` |
| M | `src/components/common/SiteChrome.tsx` |
| M | `src/components/common/StatusBadge.tsx` |
| M | `src/components/practice/PracticePanel.tsx` |
| M | `src/components/precheck/PrecheckClient.tsx` |
| M | `src/lib/ai/package.ts` |
| A | `src/lib/analyst/labels.ts` |
| M | `src/lib/auth/access.ts` |
| M | `src/lib/auth/login-throttle.ts` |
| M | `src/lib/auth/redirect.ts` |
| M | `src/lib/auth/session.ts` |
| A | `src/lib/auth/token.ts` |
| M | `src/lib/cases/matching-hook.ts` |
| M | `src/lib/config/env.ts` |
| M | `src/lib/db/queries/advisories.ts` |
| M | `src/lib/db/queries/aiCache.ts` |
| M | `src/lib/db/queries/alerts.ts` |
| M | `src/lib/db/queries/audit.ts` |
| A | `src/lib/db/queries/drills.ts` |
| M | `src/lib/db/queries/indicators.ts` |
| M | `src/lib/db/queries/ops.ts` |
| M | `src/lib/db/queries/precheck.ts` |
| M | `src/lib/db/queries/securityAlerts.ts` |
| M | `src/lib/db/queries/securityReports.ts` |
| M | `src/lib/db/schema.ts` |
| M | `src/lib/health/checks.ts` |
| M | `src/lib/matching/rarity.ts` |
| M | `src/lib/precheck/score.ts` |
| M | `src/lib/ratelimit.ts` |
| M | `src/lib/security/playbooks.ts` |
| M | `src/lib/sim/training-scenario.ts` |
| M | `src/lib/sim/training-schema.ts` |
| M | `src/lib/sim/training-session.ts` |
| M | `src/lib/sim/training.ts` |
| M | `src/middleware.ts` |
| M | `src/tests/access.test.ts` |
| M | `src/tests/analyst-audit-page.test.ts` |
| M | `src/tests/analyst-audit-query.test.ts` |
| A | `src/tests/api-role-matrix.test.ts` |
| M | `src/tests/auth.test.ts` |
| A | `src/tests/cases-patch-limits.test.ts` |
| M | `src/tests/cases.test.ts` |
| A | `src/tests/database-log-redaction.test.ts` |
| M | `src/tests/env.test.ts` |
| M | `src/tests/login-security.test.ts` |
| A | `src/tests/reason-display.test.ts` |
| M | `src/tests/schemas.test.ts` |
| M | `src/tests/seed-demo.test.ts` |
| A | `src/tests/seed-refresh.test.ts` |
| A | `src/tests/server-page-access.test.ts` |
| A | `src/tests/training-admin.test.ts` |
| A | `src/tests/training-assignment-query.test.ts` |
| M | `src/tests/training.test.ts` |
| M | `src/tests/user-login.test.ts` |
| A — sau mốc ứng dụng | `reports/final-polish.md` |
