# 01. Problem Context

## 1. Bối cảnh cuộc thi

Cuộc thi do MoMo tổ chức, chủ đề **"Imagine the Future Workspace (Human Centered. AI Powered)"**: AI thay đổi cách đội ngũ fintech làm việc, qua đó thay đổi cách con người mua sắm, thanh toán, quản lý tài chính và tự bảo vệ trên không gian số.

Ràng buộc từ đề bài:

- Thuộc ít nhất một chủ đề: **Trợ lý AI**, **An ninh mạng**, **Chống lừa đảo**.
- Sản phẩm **chạy online thật**, không chỉ là bản trình diễn; giám khảo tự dùng thử, không phụ thuộc máy local.
- **AI là thành phần cốt lõi**, không phải tính năng phụ.
- Nêu rõ đối tượng người dùng trong tài liệu mô tả.
- Bài nộp: hướng dẫn 1 trang A4 (PDF, có link và tài khoản demo), mã nguồn `.zip` + README (cách chạy, công nghệ, danh sách tài sản/thư viện/công cụ AI đã dùng), slide ≤ 10 trang (PDF, **không sửa sau khi nộp**), video ≤ 3 phút (MP4, quay sản phẩm chạy thật).
- **Hạn nộp: 03/12/2026.** Mục tiêu nộp xong 02/12.

ScamDesk thuộc: **Chống lừa đảo** (chính), **Trợ lý AI** (AI analyst copilot), **An ninh mạng** (điều tra và phối hợp phản ứng).

## 2. Vấn đề

Lừa đảo chuyển tiền là một trong những rủi ro lớn của ví điện tử/ngân hàng số. Kẻ gian thao túng tâm lý (giả công an, giả CSKH, đầu tư, việc nhẹ lương cao, biên lai giả...), khiến nạn nhân tự chuyển tiền. Tiền thường chạy qua nhiều tài khoản trung gian và bị rút nhanh.

Các điểm nghẽn ScamDesk nhắm tới (phía đội vận hành):

1. **Thông tin đầu vào phân mảnh.** Báo cáo đến dưới dạng ảnh chụp hội thoại, biên lai, lời kể, đường dẫn. Nhân viên phải đọc, nhập lại, hỏi bổ sung.
2. **Khó nhìn ra mối liên hệ.** Nhiều báo cáo riêng lẻ có thể thuộc cùng một chiến dịch, nhưng việc tìm và đối chiếu làm thủ công.
3. **Thiếu luồng xử lý xuyên suốt.** Bằng chứng, người phụ trách, hành động đã duyệt và trạng thái nằm rải rác.
4. **Thủ đoạn đổi định danh nhưng giữ kịch bản.** Số điện thoại, tài khoản, domain thay đổi liên tục; chỉ dựa vào danh sách định danh dễ bỏ sót cách thức lặp lại.
5. **Tín hiệu rủi ro nằm ở nhiều nguồn.** Dấu hiệu trong nội dung báo cáo, định danh và hành vi tài khoản/giao dịch có thể bổ trợ cho nhau, nhưng thường không được xem xét trong cùng một quy trình. Đây là khoảng phát triển dài hạn; repo hiện chưa có dữ liệu giao dịch thật để triển khai phát hiện hành vi.
6. **Khó học từ kết quả.** Kết quả xử lý ít khi trở thành tín hiệu có cấu trúc hoặc được chuyển thành tình huống đào tạo cho nhân viên.

## 3. Hiện trạng và khoảng trống

Kết quả tra cứu công khai cho thấy:

- Nhiều ngân hàng đã có **cảnh báo khi chuyển tiền tới tài khoản nghi ngờ** (ví dụ hệ thống giám sát SIMO). Vì vậy "cảnh báo tài khoản nhận" **không phải** điểm khác biệt của ScamDesk.
- Các công cụ cộng đồng kiểm tra link/ảnh (ví dụ chatbot trên Zalo/Telegram của chongluadao.vn) đã phổ biến. Mảng "dán link để kiểm tra" đã bão hòa.
- Một số cuộc thi quốc tế về chống lừa đảo (ví dụ hackathon ở Đài Loan) tập trung vào phát hiện và cảnh báo phía người dùng, và vào việc cập nhật thủ đoạn mới từ nguồn công khai.

**Khoảng trống ScamDesk nhắm tới trong MVP:** khâu **sau khi có báo cáo** — chuẩn hóa hồ sơ, **liên kết ca theo thủ đoạn (không chỉ theo định danh)**, và điều phối xử lý có người chịu trách nhiệm — cùng simulator để đánh giá năng lực matching và đào tạo analyst/CSKH.

**Định hướng phát triển của sản phẩm:** tiến tới kết hợp threat intelligence với tín hiệu rủi ro từ tài khoản/giao dịch để hỗ trợ phát hiện sớm và phòng ngừa. Đây chưa phải năng lực được triển khai trong MVP: hiện nhóm chỉ dùng dữ liệu synthetic, không có quyền truy cập hệ thống hay dữ liệu nội bộ MoMo/ngân hàng.

> Cần kiểm chứng trước khi nói trong slide: MoMo đã có tính năng tương tự nào chưa (xem ứng dụng/trang an toàn bảo mật chính thức của MoMo). Không trình bày giả định về hệ thống nội bộ của MoMo như sự thật.

## 4. Đối tượng bị ảnh hưởng

- **Đội Risk/Security của tổ chức tài chính** (người dùng chính): phân tích threat intelligence, điều tra cảnh báo và điều phối phản ứng.
- **Đội CS/Operations:** tiếp nhận thông tin và phối hợp xử lý theo phân quyền.
- **Security Manager / Risk Manager:** theo dõi tình hình đe dọa, tiến độ xử lý và năng lực phòng vệ.
- **Người báo cáo/nạn nhân:** cung cấp thông tin đầu vào; không phải persona vận hành chính.
- **Người dùng cuối:** là đối tượng được tổ chức bảo vệ; trong MVP chỉ có thể tiếp cận gián tiếp qua dữ liệu tra cứu đã được analyst xác nhận nếu P1 kịp triển khai.

## 5. Ràng buộc dự án

| Ràng buộc | Chi tiết |
|---|---|
| Thời gian | 23/11 → 02/12 (10 ngày); đóng băng tính năng 01/12 |
| Nhân lực | 3 người × ~3 giờ/ngày ≈ 90 giờ; ~54–61 giờ cho code |
| Chi phí | **0 đồng**; chỉ dịch vụ miễn phí, không cần thẻ tín dụng |
| Dữ liệu | Chỉ synthetic; không có dữ liệu giao dịch hay hệ thống nội bộ MoMo |
| Pháp lý | Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 và Nghị định 356/2025/NĐ-CP (hiệu lực 01/01/2026); demo chỉ dùng synthetic; dùng dữ liệu thật cần rà soát pháp lý riêng. Tài liệu này không phải tư vấn pháp lý |
