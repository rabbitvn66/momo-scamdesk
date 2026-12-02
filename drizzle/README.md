# Drizzle Migrations

Thư mục này chứa các migration SQL được tạo bằng `npm run db:generate`
và rà soát trước khi áp dụng. `npm run db:push` đồng bộ schema trực tiếp;
lệnh này không tạo tệp migration và không thay thế việc kiểm tra SQL/quyền.

Các tệp migration sẽ được commit vào Git theo quy định phát triển.

`0003_drill_assignments.sql` bổ sung bảng diễn tập được owner duyệt, bật RLS
và thu hồi quyền của client `anon`/`authenticated`. Ứng dụng truy vấn bằng
kết nối Postgres phía server, qua guard chính xác cho vai trò admin/analyst.
Không tự chạy DDL trong build hoặc request của người dùng.
