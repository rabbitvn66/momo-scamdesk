# Hướng dẫn demo Mori — hai phiên đăng nhập

**Trạng thái:** kế hoạch trình diễn, chưa xác nhận kết quả trên Preview. Dùng môi trường test được owner chấp thuận, không reset database dùng chung, không chạy seed xuất bản tự động. Mọi giao dịch, hồ sơ và định danh trong demo đều synthetic; không có kết nối hoặc giao dịch MoMo thật.

## Chuẩn bị

- Phiên A: trình duyệt thường hoặc profile riêng, đăng nhập vai trò **user** qua `/login`. Chỉ dùng tài khoản demo đã được cấp qua cấu hình môi trường, không chép mật khẩu vào video/tài liệu.
- Phiên B: trình duyệt ẩn danh hoặc profile thứ hai, đăng nhập vai trò **analyst** qua `/login`; mở `/analyst`. Không dùng chung cookie giữa hai phiên.
- Tùy chọn phiên C: admin vào `/admin/drills` để diễn tập. Không thể coi admin là analyst hoặc dùng admin để xem kết quả user.
- Kiểm tra `/api/health` (chỉ trạng thái công khai), nguồn seed demo có nhãn trong `data/seed/DEMO_MANIFEST.md`, và các bản tin đã được chuyên viên duyệt ở `/alerts`.
- Không chạy `db:seed --reset`, `--refresh-content`, backfill hoặc `seed-advisories --publish` trên DB dùng chung. Tập seed mới T3 ở trạng thái **draft**, không được tự xuất bản.

## Kịch bản quay (khoảng ba phút, cắt phần không có dữ liệu)

1. **User — xem nguồn cảnh báo.** Mở `/alerts`. Quan sát tin tham khảo (có nhà xuất bản/nguồn/ngày) khác tổng hợp synthetic của hệ thống, nhấn đọc nội dung đầy đủ. Chỉ trông đợi bản tin `published` đã được reviewer duyệt; seed draft không xuất hiện ở đây. Nếu chưa có ảnh cấp phép, fallback trung thực, không đặt ảnh AI hoặc ảnh không có attribution.
2. **User — tra cứu.** Mở `/lookup`; chọn ví dụ `DEMO-ACC-0701`, nhấn **Tra cứu**. Mẫu này nằm trong cụm pre-confirmed D21 của seed; chỉ kỳ vọng khớp **nếu DB test đã nạp đúng seed**. Lặp với `DEMO-ACC-UNLISTED`, kỳ vọng không có match trong tập đã duyệt, tuyệt đối không nói an toàn. So sánh công cụ tra chỉ báo và `/precheck` đánh giá tín hiệu ngữ cảnh.
3. **User gửi yêu cầu, analyst tiếp nhận.** Tại `/precheck`, chọn ca mẫu synthetic mức trung bình/cao rồi thực hiện kiểm tra trước. Bấm **Gửi chuyên viên xem xét**; chụp **mã HS thực tế** từ response. Nếu backend không trả hoặc lỗi, ghi nhận lỗi và dừng cảnh quay; không tự đặt mã. Phiên B chuyển sang `/analyst`, tìm đúng hồ sơ đã tạo bằng mã/ID ở dữ liệu được phép xem. Nếu mới tạo mà thiếu thông tin xác nhận, nói rõ “đã gửi yêu cầu, đang chờ chuyên viên”, không giả vờ analyst đã xác minh. Workflow Phase 1 chịu ảnh hưởng PR #17; kiểm tra trạng thái thực khi PR này được tích hợp.
4. **Analyst — liên kết/gói xử lý.** Chỉ sử dụng hồ sơ có sẵn và quyết định đã tồn tại. Xem cụm liên kết **confirmed** từ dashboard; mở từng hồ sơ và lưu ý ca đại diện là mới nhất, không phải rủi ro nhất. Với hồ sơ hợp lệ, xem mẫu quản lý rủi ro và pháp chế ở **Đề nghị phối hợp xử lý**; chỉ nói `draft → reviewed → exported`, không nói đã gửi công văn. Nếu thời gian cho phép, cho thấy `/analyst/intel` soạn và xem trước bản tin.
5. **Diễn tập (nếu được duyệt).** Admin tạo đợt ở `/admin/drills` sau thông báo cấp chương trình; analyst nhận WorkNotice rồi làm tình huống. Trước reveal không công khai đáp án/nhãn/kịch bản. Kết quả theo rubric mới hiển thị sau hoàn tất hoặc kết thúc. Admin xem ở `/admin/results` với cùng mã đợt, không giả kết quả.

## Kiểm thử cần xác nhận trước khi bàn giao

| Kiểm tra | Kết quả thực |
| --- | --- |
| `npm run typecheck` | Chưa chạy |
| `npm run lint` | Chưa chạy |
| `npm test` | Chưa chạy |
| `npm run regression:rules` | Chưa chạy |
| `npm run build` | Chưa chạy |
| `npm run e2e:new` | Chưa chạy |
| Desktop và mobile: user / analyst / admin | Chưa chạy |
| API: chỉ xuất bản hiển thị user, seed draft không lộ | Chưa chạy |
| Ảnh: đường dẫn tĩnh, giấy phép, attribution, fallback | Chưa chạy |
| Precheck: mã case, trung bình/cao, chống trùng, trạng thái chờ | Chưa chạy |
| Diễn tập: mù trước reveal, admin/analyst phân quyền, rubric | Chưa chạy |
| Deploy Preview + `/api/health` | Chưa xác minh |

**Cách ghi kết quả:** điền chính xác câu lệnh, timestamp, commit SHA/Preview URL, pass/fail/skip, ảnh chụp và lỗi đã che dữ liệu. Skip không phải pass. Bộ fixture synthetic không phải bằng chứng khả năng ngăn tấn công thật.

## Giới hạn và quyết định owner

- PR #17 đang thay đổi nghiệp vụ xác nhận Phase 1; không tự đưa ca chưa xác nhận vào trạng thái đã xác minh.
- Đối với gửi giao dịch từ `/precheck`: backend chưa bảo đảm idempotency xuyên thiết bị/phiên và chưa lưu đầy đủ trường/tokens để user tự theo dõi. Không công bố tính năng phản hồi người dùng khi chưa có access-token-gated route được duyệt.
- Gói đề nghị của hồ sơ `closed`: cần chốt API/UI được phép tạo hay không. Không tự chuyển role hay gửi email.
- Nguồn tin báo chí và quyền ảnh cần owner duyệt trước khi xuất bản. Tin draft không được tính là nội dung đã lên trang.
- Không reset hay tác động DB chung trong quá trình nghiệm thu.
