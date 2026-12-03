# TASK 030B — Chạy nghiệm thu referral trên PostgreSQL test riêng

Tạo PostgreSQL local riêng (ưu tiên Docker) và một database mới có tên bắt đầu bằng `mori_e2e_`, ví dụ `mori_e2e_task030b`. Chỉ dùng dữ liệu synthetic. Không trỏ vào Production hoặc DB dùng chung: bộ test tạo ca, sửa trạng thái/lookup và tạm tạo trigger lỗi để kiểm tra rollback.

Thiết lập biến môi trường **trong shell local**, không ghi vào repo:

```bash
export DATABASE_URL='postgresql://<local-user>:<local-password>@127.0.0.1:<port>/mori_e2e_task030b'
export E2E_TEST_DATABASE_URL="$DATABASE_URL"
export E2E_WITH_DB=1
# Thiết lập SESSION_SECRET và tài khoản demo user/analyst/admin cho DB test.
```

`E2E_TEST_DATABASE_URL` phải khớp chính xác `DATABASE_URL`; host phải là loopback, tên DB phải có tiền tố `mori_e2e_`, port phải rõ ràng và không được đặt `BASE_URL`. Nếu bật `E2E_WITH_DB=1` mà thiếu điều kiện nào, suite TASK 030 dừng với lỗi cấu hình. Việc đặt tên không thay thế kiểm tra vận hành: xác nhận Docker container và DB thực sự tách biệt trước khi chạy.

`/api/precheck` trả assessment có chữ ký server, gắn với đầu vào đã chuẩn hóa, phiên bản luật, tín hiệu AI và thời hạn 15 phút. Gửi referral mới cần assessment hợp lệ; retry idempotency của hồ sơ đã lưu vẫn khôi phục được sau khi assessment hết hạn. Token này chỉ nằm trong body request/response riêng tư, không đưa vào URL hoặc báo cáo test.

Trên **DB test mới tạo**:

```bash
npm ci
npm run db:push
npx tsx -e 'import { runSeed } from "./scripts/seed.ts"; runSeed()'
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e:new -- --reporter=list
```

Seed phải hoàn tất trước E2E. Tài khoản demo ba vai trò dùng biến môi trường test, không dùng tài khoản hoặc khóa Production. Không chạy `db:push` hay seed trên DB chung. Regression U30 có baseline riêng và không được thay chỉ để đạt PASS.
