# 05. User Journey & Workflow

## 1. Hành trình Risk/Security Analyst (chính)

1. **Đăng nhập** bằng tài khoản demo → vào `/analyst`.
2. **Hàng đợi ca:** xem danh sách theo mức ưu tiên/thời gian; lọc theo trạng thái, họ kịch bản, `is_synthetic`.
3. **Mở một ca:** xem tóm tắt, Tactic Profile, bằng chứng và `provenance`; sửa/xác nhận các trường quan trọng (ghi `analyst_confirmed`).
4. **Xem ca có thể liên quan:** mỗi ứng viên hiển thị điểm, trường khớp/lệch/chưa rõ, lý do, `counter_evidence`, định danh trùng (nếu có).
5. **Quyết định liên kết:** `confirm` / `reject` / `remove` kèm lý do bắt buộc. Có audit event.
6. **Soạn gói đề nghị:** chọn recipient → AI tạo bản nháp → analyst kiểm tra, đánh dấu phần cần che, chuyển `reviewed`, xuất bản nháp (copy/tải) để tự gửi qua kênh chính thức.
7. **Theo dõi:** cập nhật owner, hạn, trạng thái; đóng ca với outcome.

> AI hỗ trợ trích xuất, tổng hợp và đề xuất. Analyst chịu trách nhiệm xác nhận bằng chứng, quyết định liên kết và duyệt nội dung trước khi sử dụng.

## 2. Hành trình CS/Operations (phối hợp)

1. Nhận ca hoặc yêu cầu phối hợp được Risk/Security phân công; chỉ xem thông tin phù hợp với quyền được cấp.
2. Kiểm tra phần thông tin vận hành được yêu cầu, bổ sung ghi chú hoặc cập nhật tiến độ xử lý.
3. Chuyển dấu hiệu mới hoặc thông tin cần đánh giá lại cho Risk/Security Analyst; không tự kết luận một định danh là gian lận chỉ dựa trên kết quả tra cứu.
4. Theo dõi trạng thái và hướng dẫn đã được duyệt để phối hợp hỗ trợ người dùng.

CS/Operations không tự phê duyệt kết quả phân tích, không tự gửi Owner Action Package chưa được analyst duyệt và không thực hiện khóa tài khoản/chặn giao dịch từ MVP.

## 3. Hành trình Reporter

1. Mở `/report` (không cần đăng nhập), đọc lưu ý chỉ gửi dữ liệu mô phỏng trong môi trường MVP.
2. Dán văn bản và/hoặc tải ảnh (đã nén phía client).
3. Hệ thống xử lý (hiển thị tiến trình). Nếu AI không khả dụng → `degraded`: cho nhập tay các trường chính.
4. Reporter xem các trường đã đọc được, **xác nhận/sửa số tài khoản, số tiền, thời gian**.
5. Nhận trang xác nhận kèm mã ca và hướng dẫn an toàn ban đầu mang tính chung (không bịa số hotline/quy trình).

## 4. Hành trình Staff Trainee — Staff Security Training (P1)

1. Nhân viên mở `/practice`, chọn một chủ đề/kịch bản huấn luyện được cung cấp.
2. Hệ thống đưa ra tình huống synthetic và các bằng chứng giả lập; giao diện luôn hiển thị rõ đây là môi trường thực hành, không phải tương tác với đối tượng thật.
3. Nhân viên thực hiện các nhiệm vụ theo từng bước: nhận diện dấu hiệu, chọn thông tin cần kiểm tra, phân loại mức độ cần chuyển cấp và chọn hành động xử lý phù hợp với quy trình giả định.
4. Hệ thống ghi nhận lựa chọn và câu trả lời theo rubric đã định nghĩa; không đánh giá chỉ dựa trên nhận xét tự do của LLM.
5. Kết thúc → nhận phản hồi theo từng tiêu chí: dấu hiệu đã nhận ra/bỏ sót, căn cứ cần xem xét, lựa chọn phù hợp hơn và giải thích.
6. Có thể xem lại kết quả để tự học; dữ liệu luyện tập chỉ phục vụ huấn luyện/đánh giá trong MVP.

**Ranh giới an toàn:** tình huống dùng tên, tài khoản, số điện thoại và domain giả lập; không dùng thông tin người dùng thật, không gửi tin nhắn ra ngoài và không hướng dẫn tạo chiến dịch lừa đảo có thể sử dụng ngoài đời.

## 5. Hành trình Lookup — Lookup-lite (P1)

1. Người dùng mở `/lookup`, nhập một định danh cần kiểm tra.
2. Hệ thống đối chiếu với tập dữ liệu indicator được phép tra cứu trong MVP.
3. Nhận một trong các trạng thái: `known_confirmed_indicator` (kèm cảnh báo chung đã duyệt) / `no_confirmed_match` / `temporarily_unavailable`.
4. Luôn kèm lưu ý: không có kết quả ≠ an toàn; kết quả tra cứu không thay thế việc xác minh qua kênh chính thức.

Lookup-lite không truy cập dữ liệu tài khoản/giao dịch nội bộ và không tự động khóa, hạn chế hay can thiệp vào tài khoản.

## 6. Luồng xử lý hệ thống (MVP)

```text
[Reporter gửi ca synthetic]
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

[Risk/Security Analyst]
  → xác nhận/từ chối/gỡ liên kết (audit)
  → chọn recipient → AI tạo Owner Action Package (draft)
  → analyst review → export (không gửi)
  → đóng ca (outcome) → dữ liệu dùng cho bộ đánh giá

[CS/Operations — phối hợp theo phân quyền]
  → nhận phần việc được phân công
  → bổ sung thông tin vận hành / cập nhật tiến độ
  → chuyển dấu hiệu cần đánh giá lại cho Risk/Security

[Simulator & Staff Training — synthetic]
  scenario library → sim:variants → ca synthetic có nhãn (hard +/−)
  → eval:run (ma trận nhầm lẫn) → gap:report
  → Staff Security Training (P1): scenario → nhiệm vụ → rubric → feedback
```

**Ngoài phạm vi luồng MVP:** phát hiện đa tín hiệu từ tài khoản/giao dịch thật, tích hợp hệ thống MoMo/bên thứ ba, cảnh báo real-time và hành động tự động như khóa tài khoản/chặn giao dịch. Đây là định hướng phát triển sau này, cần tích hợp được cấp quyền và cơ chế phê duyệt phù hợp.

## 7. Trạng thái

**Case:** `processing` → `needs_confirmation` → `ready` → `in_progress` → `closed` (và `degraded` khi AI lỗi, cho phép nhập tay).

**Liên kết:** `suspected_link` → `confirmed_link` | `rejected_link`; `confirmed_link` → `removed_link` (khi phát hiện sai).

**Gói đề nghị:** `draft` → `reviewed` → `exported`.

**Training attempt:** bắt đầu → đang thực hành → hoàn tất → có kết quả theo rubric. Trạng thái chi tiết cần được chốt theo implementation của module practice.

## 8. Kịch bản demo (video ≤ 3 phút, tối đa 4 cảnh)

1. **Báo cáo:** giám khảo (hoặc người quay) gửi ảnh/văn bản synthetic họ kịch bản A → AI trích xuất, Tactic Profile hiển thị kèm bằng chứng.
2. **Liên kết:** gửi **ca thứ hai tự chọn** (có thể khác định danh, khác câu chữ) → hệ thống đề xuất liên kết kèm lý do theo trường; cho thấy một **hard negative** (cùng họ kịch bản nhưng không liên kết) kèm lý do tại sao không.
3. **Điều phối:** analyst xác nhận liên kết, AI soạn Owner Action Package, analyst duyệt; thể hiện phần phối hợp CS/Operations nếu thời lượng cho phép.
4. **Huấn luyện:** hiển thị một nhiệm vụ Staff Security Training ngắn và phản hồi theo rubric; nếu module P1 chưa hoàn thiện thì trình bày gap report của simulator, không giả lập tính năng đã hoạt động.

Yêu cầu demo:
- Quay trên **bản deploy thật**; có ít nhất một ca do chính luồng AI xử lý trực tiếp trong video.
- Có sẵn vài tình huống mẫu để giám khảo bấm thử; có màn hình "không tìm thấy liên kết" vẫn đẹp và có giải thích.
- Dữ liệu synthetic được nói rõ trong video và slide.
- Không mô tả lookup-lite, Staff Security Training hay tích hợp ngoài phạm vi như tính năng đã hoàn thiện nếu chưa được triển khai và kiểm thử.
