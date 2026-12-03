# Báo cáo Security Hardening & Privacy Audit — TASK 038

## 1. Phạm vi audit và commit được kiểm tra

- Repository: `rabbitvn66/mori`
- Base: `main` tại commit `6648d5b` (Merge PR #24).
- Nhánh làm việc: `task/t10-security-hardening`.
- Phạm vi: middleware, lớp auth (session, token, access, redirect, login), toàn bộ 60+ API route, cấu hình Next.js (headers, cookie), IP/rate-limit, dependency.
- Không kiểm tra: PR #19, PR #23, Defense Test Lab (TASK 036), luồng Analyst UX (027), rule engine, prompt production, Vercel environment, Production.

## 2. Ma trận phân quyền (tóm tắt)

Middleware chặn trang theo vai trò: `/admin` (admin), `/analyst` và `/practice` (analyst), `/me` (user). Admin không kế thừa quyền analyst. API tự xác thực ở handler.

| Nhóm route | Chưa đăng nhập | User | Analyst | Admin | Ghi chú |
|---|---|---|---|---|---|
| `/api/admin/drills/*` | 401 | 401 | 401 | ✔ | `requireAdmin` |
| `/api/practice` | 401 | 401 | ✔ | 401 | Chỉ analyst thực hiện nghiệp vụ |
| `/api/advisories/*`, `/api/security/alerts/*`, `/api/security/reports/[id]`, `/api/cases` GET | 401 | 401 | ✔ | 401 | `requireAnalyst` |
| `/api/cases/[id]` PATCH `analyst_update`, `analyst_confirm` | 401 | 401 | ✔ | 401 | `getSession` + kiểm tra role |
| `/api/cases/[id]` PATCH `reporter_confirm`, GET (reporter) | 404 | 404 | — | — | Yêu cầu `x-case-token`, so sánh hash |
| `/api/cases/[id]/links`, `/packages`, `/feedback`, `/referral` | 401 | 401 | ✔ | 401 | Đã kiểm tra role |
| `/api/precheck/referrals/[id]` | 404 | 404 | 404 | 404 | Chỉ token của requester, allowlist field |
| `/api/me` | 401 | ✔ | 401 | 401 | `requireUser` |
| `/api/lookup`, `/api/precheck`, `/api/precheck/refer`, `/api/cases` POST, `/api/security/reports` POST, `/api/alerts*` | ✔ | ✔ | ✔ | ✔ | Công khai, có rate limit |

Kết luận: không tìm thấy IDOR hoặc vượt quyền trong các route đã đọc. Referral token, reporter token và `access_token` đều chỉ lưu hash, và `getCaseById` không trả `access_token`. Phản hồi chưa gửi (`feedback.draft`) không xuất hiện trong endpoint của người dùng, chỉ `sent` mới được trả. Drill chỉ trả `result` khi trạng thái là `completed`.

## 3. Bản đồ bề mặt bảo mật

- Session: JWT HS256 qua `jose`, thuật toán bị ghim bằng `algorithms: ["HS256"]`, hạn 8 giờ, cookie `httpOnly`, `sameSite: lax`, `secure` ở production.
- Đăng nhập: một cổng cho ba vai trò, so sánh constant-time bằng SHA-256 + `timingSafeEqual`, throttle theo IP băm.
- Redirect: `sanitizeRedirectPath` chặn open redirect, protocol-relative, backslash, scheme, `..` và ký tự điều khiển.
- Headers: `X-Frame-Options: DENY`, `nosniff`, HSTS, COOP, `frame-ancestors 'none'`. `no-store` cho `/analyst` và `/api/auth`.
- Rate limit: bảng `rate_limits`, khóa băm HMAC bằng `SESSION_SECRET`.
- AI: mọi lời gọi qua `src/lib/ai/adapter.ts`, có cache, quota theo `context.ip`.

## 4. Danh sách findings

| ID | Severity | Trạng thái | Mô tả | File |
|---|---|---|---|---|
| SEC-038-01 | P1 | confirmed, đã sửa | Client giả mạo `X-Forwarded-For` để vượt rate limit và quota AI theo IP. Ba route dùng bộ đọc IP riêng, ưu tiên phần tử đầu của XFF thay vì `x-vercel-forwarded-for`. | `src/app/api/precheck/route.ts`, `src/app/api/precheck/refer/route.ts`, `src/app/api/alerts/route.ts` |
| SEC-038-02 | P2 | confirmed (dependency), chưa sửa | `zod@3.25.76` có GHSA-mrhx-c7xc-m3w5 (cạn bộ nhớ khi xác thực collection lớn). 17 route gọi `req.json()` trực tiếp, không có giới hạn kích thước body. | `package.json`, các route trong `src/app/api` |
| SEC-038-03 | P2 | confirmed (dependency), chưa sửa | `next@15.5.29` (direct) thuộc dải ảnh hưởng advisory moderate. Bản vá cần Next 16 (major). `sharp` và `postcss` (high) là transitive. | `package.json` |
| SEC-038-04 | P3 | confirmed (dev only), chưa sửa | 8 lỗi nằm ở dev tooling (`vitest` critical, `cross-spawn` critical, `tinypool` critical, `esbuild`, `drizzle-kit`, `@vitest/mocker`, `@esbuild-kit/*`). Không đi vào bundle production. | `package.json`, lockfile |
| SEC-038-05 | P3 | informational | Logout chỉ dùng POST và dựa vào `SameSite=lax`, không có CSRF token riêng. | `src/app/api/auth/logout/route.ts` |
| SEC-038-06 | P3 | informational | CSP hiện chỉ có `frame-ancestors`, `base-uri`, `form-action`, `object-src`. Không có `script-src`, do Next.js cần inline script. | `next.config.ts` |
| SEC-038-07 | P3 | informational | `npm run regression:rules` có 1 mismatch `url/U30` (kỳ vọng `url_userinfo`, thực tế không có signal). Đã kiểm tra trên `main` sạch: lỗi có sẵn, không do bản vá này. | `scripts/regression-rules.ts`, `src/lib/security/*` |

## 5. Các bản vá đã thực hiện

**SEC-038-01 — thống nhất chính sách IP.** Thay bộ đọc IP tự viết trong ba route bằng `extractClientIp` từ `src/lib/http/ip.ts`, cùng helper đã được AI adapter và các route khác dùng. Hàm này ưu tiên `x-vercel-forwarded-for`, rồi `x-real-ip`, rồi XFF sau khi kiểm tra định dạng IP. Fallback vẫn là `"unknown"`, không đổi contract API. Không đổi logic rate limit, không đổi response.

Chi tiết tác động: `precheck/route.ts` truyền `clientIp` vào `explainPrecheck`, và từ đó vào `generateStructured` với `context.ip`. Quota AI đã được theo IP bị giả mạo, nay theo IP do nền tảng đặt.

## 6. Regression test

- `src/tests/security-client-ip-consistency.test.ts` (3 test):
  - `extractClientIp` ưu tiên `x-vercel-forwarded-for` hơn XFF do client gửi.
  - Header rác rơi về fallback an toàn.
  - Quét toàn bộ `src/app/api/**/route.ts`, không file nào còn đọc `x-forwarded-for` hoặc `x-real-ip` trực tiếp. Test này sẽ FAIL trên mã trước bản vá.
- Test IP hiện có `src/tests/ip.test.ts` vẫn PASS.

## 7. Dependency audit

Chạy trên lockfile hiện tại (không sửa lockfile, không chạy `npm audit fix`):

- Tổng: 12 lỗi (6 moderate, 3 high, 3 critical). Khớp với baseline trong TASK. Production (`--omit=dev`): 4 lỗi (1 moderate, 3 high).

| Package | Severity | Loại | Ảnh hưởng tới Mori | Bản vá | Khuyến nghị |
|---|---|---|---|---|---|
| `zod` | high | direct, runtime | Mori dùng Zod ở mọi biên API, nên DoS bằng payload lớn là có thể. Giảm nhẹ một phần bằng giới hạn 64 KB ở PATCH cases, nhưng 17 route khác không có giới hạn. | `zod@4.6.7` (major) | Owner duyệt nâng cấp, kèm test toàn bộ schema |
| `next` | moderate | direct, runtime | Advisory thuộc dải ảnh hưởng của 15.5.29. Không xác định được đường khai thác từ Mori trong phạm vi này. | `next@16.5.0` (major) | Owner duyệt, lên kế hoạch riêng |
| `sharp` | high | transitive, runtime | Chỉ dùng cho tối ưu ảnh của Next. Mori không dùng `next/image`, nên mức ảnh hưởng thực tế thấp. | Có bản vá không major | Cập nhật khi owner duyệt lockfile |
| `postcss` | high | transitive, build | Parse CSS lúc build, Mori không parse CSS do người dùng cung cấp. | Qua `next` 16 | Đi cùng nâng cấp Next |
| `vitest`, `cross-spawn`, `tinypool`, `esbuild`, `drizzle-kit`, `@vitest/mocker`, `@esbuild-kit/*` | critical/high/moderate | dev | Chỉ ảnh hưởng máy phát triển và CI, không vào bundle. | `vitest@4` (major) và các bản vá nhỏ | Lên kế hoạch sau nộp |

Không dùng `npm audit fix --force`. Không nâng major khi chưa được duyệt.

## 8. Findings chuyển cho agent khác

- `src/app/api/security/reports/route.ts` và `src/app/api/cases/route.ts` (POST công khai): chưa kiểm tra lại trong phạm vi này. Hai route này thuộc luồng báo cáo, nên chuyển cho owner của luồng đó rà soát giới hạn body.
- `src/app/api/alerts/feed/route.ts` và `src/app/api/advisories/*`: thuộc PR #19, chuyển cho Agent 2 kiểm tra `incomplete` và trường công khai.
- Luồng package và `PackagesPanel` thuộc PR #23, chuyển cho Agent 1 xác nhận `exported` không có đường gửi ra ngoài.

## 9. Những vấn đề cần owner quyết định

1. Duyệt nâng cấp `zod` lên 4.x (SEC-038-02). Đây là major, cần chạy lại toàn bộ test schema.
2. Duyệt kế hoạch nâng `next` lên 16.x (SEC-038-03), kèm `sharp`/`postcss`.
3. Duyệt việc thêm giới hạn kích thước body chung cho các route `req.json()`, hoặc để owner từng module quyết định.
4. Xác nhận nhánh làm việc. `AGENTS.md` mục 13 quy định làm việc trên `final/polish`, còn TASK 038 yêu cầu `task/t10-security-hardening` từ `main`. Báo cáo này dùng nhánh theo TASK 038.
5. Xác nhận lỗi `url/U30` (SEC-038-07) có thuộc phạm vi sửa hay không.

## 10. Rủi ro còn tồn tại

- SEC-038-02 và SEC-038-03 chưa được xử lý. Đây là rủi ro DoS và dependency runtime.
- Không có giới hạn kích thước body chung. Nhiều route dùng `req.json()` trực tiếp.
- Lỗi IP chỉ được sửa đúng nếu trên Vercel có `x-vercel-forwarded-for`. Ngoài Vercel, rate limit theo IP vẫn chỉ là biện pháp làm chậm, đúng như chú thích trong `ip.ts`.
- Logout chưa có CSRF token riêng.

## 11. Giới hạn kiểm thử

- `npm run typecheck`: PASS.
- `npm run lint`: PASS (0 lỗi, 2 cảnh báo `<img>` có sẵn).
- `npm test`: PASS, 82 file, 641 test (bao gồm 3 test regression mới).
- `npm run regression:rules`: 1 mismatch có sẵn trên `main` (SEC-038-07).
- `npm run build`: NOT RUN đầy đủ. Sandbox không truy cập được `fonts.googleapis.com` nên `next/font` không tải được. Đây là giới hạn môi trường, không phải lỗi code.
- Không chạy E2E/PostgreSQL: môi trường không có Docker hoặc database test. Không chạy kiểm thử chủ động trên Production hoặc bên thứ ba.
- Không thử nghiệm AI thật, không tiêu tốn quota Gemini.
- Chưa push lên GitHub: môi trường không có thông tin xác thực ghi vào repo. Commit nằm trên nhánh local.
