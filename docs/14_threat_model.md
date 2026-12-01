# Mô hình mối đe dọa (Threat Model) — ScamDesk Demo

## 1. Phạm vi và nguyên tắc
- Tài liệu này chỉ áp dụng cho **ScamDesk bản demo** (dữ liệu 100% synthetic, tiền tố `DEMO`, domain `.example`).
- Không tuyên bố bảo vệ hệ thống MoMo hay bên thứ ba; không tuyên bố tuân thủ chuẩn (OWASP, MITRE, ISO); không tuyên bố độ chính xác hay "đã bảo mật".
- Mọi biện pháp nêu dưới đây đều ánh xạ trực tiếp tới file code và unit test hiện có trong repo.

## 2. Tài sản cần bảo vệ
1. Danh sách chỉ báo đã xác nhận (`entities.lookup_eligible = true`).
2. Hàng đợi ca báo cáo (`cases`, `case_files`, `case_links`, `owner_action_packages`).
3. Hàng đợi bảo mật và báo cáo sự cố (`security_alerts`, `security_reports`).
4. Nhật ký kiểm toán (`audit_events`).
5. Khóa API và biến môi trường (`GEMINI_API_KEY`, `SESSION_SECRET`, `ANALYST_DEMO_PASSWORD`, `DATABASE_URL`).
6. Phiên đăng nhập analyst (JWT cookie) và hạn mức Gemini.

## 3. Ranh giới tin cậy và luồng dữ liệu
```text
[Người dùng / Reporter ẩn danh (Không tin cậy)]
   |--> POST /api/cases, /api/precheck, /api/security/reports, GET /api/alerts
   v
[Lớp API công khai (Zod + RateLimit + Sanitize + Secret Check)]
   |--> [DB Postgres (Drizzle + RLS)]
   |--> [AI Adapter (src/lib/ai/adapter.ts)] --> [Gemini API]
   v
[Analyst đã xác thực (/analyst/* qua middleware + JWT)]
```

## 4. Bảng mối đe dọa (T1–T13)

| Mã | Mối đe dọa | Đường tấn công | Biện pháp hiện có trong code | Rủi ro còn lại | Trạng thái |
|---|---|---|---|---|---|
| T1 | Prompt injection | Văn bản `/report`, memo/URL `/precheck`, ảnh | Khối dữ liệu không tin cậy + hậu kiểm (`src/lib/precheck/explain.ts`, `src/lib/security/injection.ts`, `src/tests/precheck-explain.test.ts`, `src/tests/security-injection.test.ts`) | Mẫu câu mới chưa có trong regex | Giảm thiểu một phần |
| T2 | Đầu độc danh sách chỉ báo | Nộp nhiều báo cáo giả | Ngưỡng `MIN_DISTINCT_CASES = 2` + analyst duyệt (`src/lib/indicators/eligibility.ts`, `src/app/api/cases/[id]/indicators/route.ts`, `src/tests/indicators-eligibility.test.ts`) | Reporter ẩn danh, 2 ca trùng không chứng minh độc lập | Giảm thiểu một phần |
| T3 | Dò danh sách chỉ báo | Thử hàng loạt SĐT/STK/domain ở `/precheck` | Rate limit + ghi `sec_indicator_probe` (`src/lib/security/events.ts`, `src/lib/security/rules.ts`, `src/tests/security-rules.test.ts`) | Kẻ có nhiều IP vượt được rate limit | Giảm thiểu một phần |
| T4 | Nhồi hàng đợi analyst / cổng sự cố | Spam `POST /api/cases`, `/api/precheck/refer`, `/api/security/reports` | Rate limit (`src/lib/ratelimit.ts`), honeypot + trần backlog (`src/app/api/security/reports/route.ts`, `src/tests/security-report-api.test.ts`) | Kẻ có nhiều IP vẫn gửi được ở mức thấp | Giảm thiểu một phần |
| T5 | Lộ dữ liệu sang nhà cung cấp LLM | Gửi nội dung lên Gemini | Chỉ gửi dữ liệu synthetic; ghi chú AI bảo mật chỉ gửi số liệu tổng hợp (`src/lib/security/explain.ts`, `src/tests/security-api.test.ts`) | Nội dung reporter tự nhập vẫn đi qua `adapter.ts` khi trích xuất | Chấp nhận (demo synthetic) |
| T6 | Dò mật khẩu & chiếm phiên analyst | Brute-force `/api/auth/login` | Throttle 8 lần/giờ/IP băm (`src/lib/auth/login-throttle.ts`), cookie `httpOnly` + `HS256` (`src/lib/auth/session.ts`, `src/tests/login-security.test.ts`) | Tài khoản demo dùng chung, nhiều IP vượt được throttle | Giảm thiểu một phần |
| T7 | Open redirect, clickjacking, thiếu header | `?from=...`, nhúng iframe | `sanitizeRedirectPath` (`src/lib/auth/redirect.ts`, `src/tests/redirect.test.ts`), security headers (`next.config.ts`, `src/tests/security-headers.test.ts`) | CSP chưa siết `script-src` do Next.js cần inline | Đã giảm thiểu |
| T8 | SSRF qua URL | Nhập URL nội bộ vào `/precheck` | Chỉ phân tích chuỗi bằng `URL` chuẩn, không fetch/DNS (`src/lib/precheck/url-check.ts`, `src/tests/precheck-url.test.ts`) | Không có | Đã giảm thiểu |
| T9 | Sai sót hoặc lạm quyền của analyst | Đóng ca / promote chỉ báo sai | Bắt buộc `reason` + `audit` (`src/app/api/cases/[id]/indicators/route.ts`, `src/app/api/cases/[id]/route.ts`, `src/tests/indicators-api.test.ts`) | Analyst có thể thao tác sai trên dữ liệu | Giảm thiểu một phần |
| T10 | Lộ bí mật trong repo / log | Commit `.env`, dán key vào báo cáo | `.gitignore` chặn `.env*`, `detectSecretLikeContent` (`src/lib/security/report-input.ts`, `src/tests/security-report-input.test.ts`) | Chưa có secret scanner tự động trên CI | Giảm thiểu một phần |
| T11 | Lạm dụng cổng báo cáo sự cố | Spam, XSS, dán bí mật | Honeypot, rate limit 3/giờ, chặn bí mật 422, trần backlog, văn bản thuần (`src/app/api/security/reports/route.ts`, `src/components/analyst/SecurityReportsClient.tsx`) | Không có xác minh danh tính người báo | Đã giảm thiểu |
| T12 | Chuỗi cung ứng phụ thuộc npm | Lỗ hổng trong package bên thứ ba | Chưa chạy `npm audit` tự động trong môi trường sandbox | Cần người thật chạy `npm audit` trước khi nộp | Chưa làm |
| T13 | Đầu ra LLM sai / gây hiểu lầm | AI bịa hotline, URL, hứa hoàn tiền | Hậu kiểm đầu ra + fallback mẫu (`src/lib/precheck/explain.ts`, `src/lib/security/explain.ts`) | Có thể bỏ sót biến thể câu mới | Giảm thiểu một phần |

## 5. Phát hiện tự động và phản ứng (`SECURITY_RULES_V1`)
- `login_brute_force` (`sec_login_failed`, `sec_login_throttled`) -> Checklist xem lại `/analyst/audit`, cân nhắc đổi mật khẩu demo.
- `rate_limit_abuse` (`sec_rate_limited`) -> Checklist kiểm tra scope và hạn mức AI.
- `injection_attempts` (`sec_injection_suspected`) -> Checklist kiểm tra ca liên quan.
- `upload_abuse` (`sec_upload_rejected`) -> Checklist kiểm tra bộ lọc tệp.
- `unauthorized_probe` (`sec_unauthorized_access`) -> Checklist xác nhận middleware 401.
- `indicator_probe` (`sec_indicator_probe`) -> Checklist kiểm tra rate limit công khai.
*(Lưu ý: Mọi ngưỡng đều là quy tắc minh họa `illustrative`, chưa đánh giá độ chính xác.)*

## 6. Ánh xạ khái niệm chu trình Phát hiện – Truy vết – Phản ứng
- **Tactic Profile** -> mô tả thủ đoạn; **Định danh** -> chỉ báo (indicator); **Ca & liên kết** -> truy vết chiến dịch; **Gói đề nghị & hàng đợi bảo mật** -> phản ứng có người duyệt. *(Đây là ánh xạ khái niệm, không phải tuân thủ MITRE/OWASP/STIX.)*

## 7. Giới hạn đã biết & điều KHÔNG làm
- Không quét lỗ hổng, không phát hiện xâm nhập mạng, không SIEM, không tự chặn IP/khóa tài khoản, không tích hợp MoMo, không bảo vệ hệ thống ngoài phạm vi ScamDesk demo.

## 8. Việc người thật cần làm trước khi nộp
- [ ] Chạy `npm audit` và xử lý cảnh báo nghiêm trọng.
- [ ] Đổi mật khẩu demo sau khi chấm điểm.
- [ ] Quét bí mật trong gói nộp và lịch sử git.
- [ ] Kiểm tra security headers trên bản deploy bằng `curl -I`.
- [ ] Xác nhận `npm run db:push` và `npm run db:verify` đã chạy cho `security_alerts` và `security_reports`.

## 9. Nội dung đề xuất cho 1 slide
- ScamDesk demo áp dụng phòng thủ theo lớp: rate limit theo IP băm, kiểm tra URL tĩnh (chống SSRF), vá open redirect và security headers.
- Vòng lặp chỉ báo: định danh chỉ vào danh sách tra cứu khi analyst xác nhận đủ >= 2 ca (D21), không tự động khóa tài khoản.
- Hai hàng đợi cho staff: xử lý ca lừa đảo và theo dõi cảnh báo bảo mật hệ thống (`security_alerts`) kèm báo cáo sự cố công khai (`security_reports`).
- AI chỉ hỗ trợ giải thích từ dữ liệu tổng hợp hoặc dữ liệu không tin cậy có hậu kiểm, không tự quyết định mức độ hay hành động.
