# 05. User Journey & Workflow

## 1. Hành trình Analyst (chính)

1. **Đăng nhập** bằng tài khoản demo → vào `/analyst`.
2. **Hàng đợi ca:** danh sách theo mức ưu tiên/thời gian; lọc theo trạng thái, họ kịch bản, `is_synthetic`.
3. **Mở một ca:** xem tóm tắt, Tactic Profile, bằng chứng và `provenance`; sửa/xác nhận các trường quan trọng (ghi `analyst_confirmed`).
4. **Xem ca có thể liên quan:** mỗi ứng viên hiển thị điểm, trường khớp/lệch/chưa rõ, lý do, `counter_evidence`, định danh trùng (nếu có).
5. **Quyết định liên kết:** `confirm` / `reject` / `remove` kèm lý do bắt buộc. Có audit event.
6. **Soạn gói đề nghị:** chọn recipient → AI tạo bản nháp → analyst kiểm tra, đánh dấu phần che, chuyển `reviewed`, xuất bản nháp (copy/tải) để tự gửi qua kênh chính thức.
7. **Theo dõi:** cập nhật owner, hạn, trạng thái; đóng ca với outcome.

## 2. Hành trình Reporter

1. Mở `/report` (không cần đăng nhập), đọc lưu ý "chỉ dùng dữ liệu mô phỏng".
2. Dán văn bản và/hoặc tải ảnh (đã nén phía client).
3. Hệ thống xử lý (hiển thị tiến trình). Nếu AI không khả dụng → `degraded`: cho nhập tay các trường chính.
4. Reporter xem các trường đã đọc được, **xác nhận/sửa số tài khoản, số tiền, thời gian**.
5. Nhận trang xác nhận kèm mã ca và hướng dẫn an toàn ban đầu mang tính chung (không bịa số hotline/quy trình).

## 3. Hành trình Trainee (P1)

1. Mở `/practice`, chọn họ kịch bản.
2. Hội thoại với persona kẻ lừa mô phỏng (banner "Mô phỏng phục vụ huấn luyện").
3. Kết thúc → nhận giải thích: các dấu hiệu đã xuất hiện, thời điểm nên dừng, cách xác minh qua kênh chính thức.

## 4. Hành trình Lookup (P1)

1. Mở `/lookup`, nhập một định danh.
2. Nhận `known_confirmed_indicator` (kèm cảnh báo chung đã duyệt) / `no_confirmed_match` / `temporarily_unavailable`.
3. Luôn kèm lưu ý: không có kết quả ≠ an toàn.

## 5. Luồng xử lý hệ thống

```text
[Reporter gửi ca]
  → validate (loại/kích thước tệp, rate limit theo IP trong DB)
  → lưu ca status=processing, ảnh (đã nén) vào DB
  → LLM adapter: trích xuất + Tactic Profile (JSON, validate Zod)
  → kiểm tra xác định:
        - extracted_excerpt có nguyên văn trong input?
        - chữ số tài khoản/số tiền từ ảnh khớp qua 2 lần đọc?
        → lệch ⇒ needs_confirmation
  → chuẩn hóa định danh (tài khoản, SĐT, domain)
  → reporter xác nhận/sửa các trường quan trọng
  → matching:
        1. candidate retrieval (định danh trùng ∪ cùng họ kịch bản/trường phân biệt, K ≤ 5)
        2. LLM đánh giá từng trường văn bản tự do (1 lần gọi/cặp, cache theo hash cặp)
        3. code tính điểm có trọng số theo độ hiếm
        4. tạo case_links trạng thái suspected_link + giải thích + counter_evidence
  → đưa vào hàng đợi analyst

[Analyst]
  → xác nhận/từ chối/gỡ liên kết (audit)
  → chọn recipient → AI tạo Owner Action Package (draft)
  → analyst review → export (không gửi)
  → đóng ca (outcome) → dữ liệu dùng cho bộ đánh giá

[Simulator — offline/nội bộ]
  scenario library → sim:variants → ca synthetic có nhãn (hard +/−)
  → eval:run (ma trận nhầm lẫn) → gap:report
```

## 6. Trạng thái

**Case:** `processing` → `needs_confirmation` → `ready` → `in_progress` → `closed` (và `degraded` khi AI lỗi, cho phép nhập tay).

**Liên kết:** `suspected_link` → `confirmed_link` | `rejected_link`; `confirmed_link` → `removed_link` (khi phát hiện sai).

**Gói đề nghị:** `draft` → `reviewed` → `exported`.

## 7. Kịch bản demo (video ≤ 3 phút, tối đa 4 cảnh)

1. **Báo cáo:** giám khảo (hoặc người quay) gửi ảnh/văn bản synthetic họ kịch bản A → AI trích xuất, Tactic Profile hiển thị kèm bằng chứng.
2. **Liên kết:** gửi **ca thứ hai tự chọn** (có thể khác định danh, khác câu chữ) → hệ thống đề xuất liên kết kèm lý do theo trường; cho thấy một **hard negative** (cùng họ kịch bản nhưng không liên kết) kèm lý do tại sao không.
3. **Điều phối:** analyst xác nhận liên kết, AI soạn Owner Action Package, analyst duyệt.
4. **Mô phỏng:** gap report từ simulator (và, nếu kịp, một lượt luyện tập ngắn hoặc lookup-lite).

Yêu cầu demo:
- Quay trên **bản deploy thật**; có ít nhất một ca do chính luồng AI xử lý trực tiếp trong video.
- Có sẵn vài tình huống mẫu để giám khảo bấm thử; có màn hình "không tìm thấy liên kết" vẫn đẹp và có giải thích.
- Dữ liệu synthetic được nói rõ trong video và slide.
