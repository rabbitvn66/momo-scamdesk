# Manifest dữ liệu demo synthetic

## Bản tin và liên kết phục vụ demo

`node --import tsx scripts/seed-advisories.ts` kiểm tra 10 bản tin báo chí, nguồn allowlist và giấy phép ảnh mà không ghi database. Lệnh `--apply` chỉ được dùng với database test cô lập; seed tạo **bản nháp**, không xuất bản. Vì bảng tin người dùng chỉ đọc bản tin `published`, một database mới nạp seed sẽ hiển thị trạng thái trống cho đến khi chuyên viên duyệt từng bản tin qua editor. Danh sách cần owner xét duyệt: toàn bộ 10 mục trong `advisories.news.json` (2 mục có ảnh tư liệu, 8 mục không ảnh). Không tự xuất bản hàng loạt.

`node --import tsx scripts/seed-demo-links.ts` kiểm tra ngoại tuyến các cặp hồ sơ có cùng định danh giả lập. Hiện có 12 cặp ứng viên duy nhất từ 37 ca seed. Chỉ chạy `--apply` sau khi đã nạp ca vào PostgreSQL test local `mori_e2e_*`, với `DATABASE_URL` trùng `E2E_TEST_DATABASE_URL`. Script chỉ tạo liên kết **nghi vấn** cho hai ca seed hợp lệ, dùng so sánh trường enum và cách tính điểm hiện có; không gọi AI, không xác nhận liên kết, không tạo cạnh cho ca không liên quan. Chạy lại không tạo trùng hoặc ghi đè quyết định đã có. Chuyên viên cần đọc bằng chứng và phản chứng trước khi xác nhận hoặc từ chối. Với database demo dùng chung, reviewer cần quy trình nạp riêng được phê duyệt; không dùng cờ `--apply` của script test để ghi vào đó.

Toàn bộ ca là dữ liệu hư cấu, `source = seed`, `is_synthetic = true`; UI tiếp tục gắn nhãn dữ liệu mô phỏng. Bản chốt `seed-polish.v1` ngày 02/12/2026 viết lại lời kể và hồ sơ của **37 ca duy nhất**: 9 ca trong `cases.seed.json`, 28 ca trong `cases.demo.json`. `cases.new.json` giữ bản sao đồng nhất của 7 ca đã ghép vào kho gốc; không nạp hai lần.

Giữ nguyên toàn bộ **id, entities và scenario_family** so với bản trước. Lời kể dùng độ dài, cách viết, kênh và thời điểm khác nhau; tên đơn vị hư cấu, tài khoản/số điện thoại vẫn có tiền tố `DEMO`, domain vẫn là `.example`. Zalo/Facebook/Telegram chỉ mô tả kênh mà người báo kể lại, không giả mạo hoặc tuyên bố tích hợp với các nền tảng đó.

Mỗi trường có giá trị trong `tactic_profile` đều có đoạn trích **nguyên văn** từ `raw_text`, kiểm tra bằng `verify.ts` và `seed-demo.test.ts`. `in_material/high` dành cho nội dung được chép lại; lời nhớ/kể của người báo dùng `reporter_statement/medium`; thiếu thông tin để `null`, `inferred/low`, không tự điền. Hồ sơ được biên tập sẵn cho demo, ghi `model_name = manual-seed`, `prompt_version = seed-polish.v1`, không giả là kết quả của lời gọi AI vừa chạy.

Phân bố kho mới: 16 ca sẵn sàng, 10 đang xử lý, 3 cần xác nhận, 8 đã đóng; trong 8 ca đóng có 4 kết luận lừa đảo dựng sẵn, 3 không phải lừa đảo và 1 chưa đủ căn cứ. Ngày tạo trải từ 18/11 đến 02/12/2026, giờ/phút không đều; ưu tiên nằm trên thang 0–10. Trạng thái là dữ liệu dựng sẵn, không phải lịch sử xử lý đã quan sát trên môi trường thật.

## Cập nhật môi trường đã có seed

```bash
npm run db:seed -- --refresh-content
```

Script chỉ cập nhật nội dung, hồ sơ, số tiền/thời điểm giao dịch và evidence của ID có sẵn với `source = seed` **và** `is_synthetic = true`, trong cùng transaction. Giữ nguyên trạng thái, outcome, thời điểm tạo/đóng, owner, entity và quyết định promote của ca hiện có. Ca mới dùng phân bố trong JSON. Ca reporter/sim hoặc ca không synthetic dù trùng ID sẽ không được sửa. Chạy lại không nhân bản evidence.

Không dùng `--reset` để cập nhật nội dung trên DB đang trình diễn: cờ đó xóa ca seed cũ. Không dùng đồng thời `--reset` và `--refresh-content`. Các liên kết/gói đề nghị đã tạo trước khi đổi lời kể được giữ lại; cần chạy lại matching và kiểm tra bằng chứng từ UI trước khi quay demo, không mặc định kết quả cũ đã khớp văn bản mới.

**Ngoại lệ D21 có nhãn:** hai cụm `synthetic pre-confirmed` đã đóng với `confirmed_scam` và `lookup_eligible = true` để trình diễn. Chúng không đi qua thao tác promote; không dùng làm bằng chứng rằng quy trình promote đã chạy.

| ID seed | Họ kịch bản | Vai trò | Định danh chia sẻ | Bước demo phục vụ |
|---|---|---|---|---|
| c0000000-0000-0000-0000-000000000001 | police_impersonation | Ca gốc | DEMO-ACC-0012, DEMO-PHONE-0001, kiemtra-hoso.example | Nền so khớp ban đầu |
| c0000000-0000-0000-0000-000000000002 | investment_or_job | Ca gốc | DEMO-ACC-0088, job-vip-online.example | Nền so khớp ban đầu |
| c0000000-0000-0000-0000-000000000104 | other | Ca gốc | DEMO-PHONE-0104, buudien-capnhat.example | Nền so khớp ban đầu |
| c0000000-0000-0000-0000-000000000105 | other | Ca gốc | DEMO-PHONE-0105, dienluc-thanhtoan.example | Nền so khớp ban đầu |
| c0000000-0000-0000-0000-000000000113 | investment_or_job | Ca gốc | DEMO-ACC-0113 | Nền so khớp ban đầu |
| c0000000-0000-0000-0000-000000000114 | investment_or_job | Ca gốc | DEMO-ACC-0114, DEMO-ACC-0214 | Nền so khớp ban đầu |
| c0000000-0000-0000-0000-000000000115 | police_impersonation | Ca gốc | DEMO-PHONE-0115, DEMO-ACC-0115 | Nền so khớp ban đầu |
| c0000000-0000-0000-0000-000000000116 | police_impersonation | Ca gốc | DEMO-PHONE-0116 | Nền so khớp ban đầu |
| c0000000-0000-0000-0000-000000000117 | police_impersonation | Ca gốc | DEMO-PHONE-0117 | Nền so khớp ban đầu |
| c0000000-0000-0000-0000-000000000201 | police_impersonation | Cụm khớp định danh A | DEMO-ACC-0301 | So khớp tài khoản giữa ba ca |
| c0000000-0000-0000-0000-000000000202 | police_impersonation | Cụm khớp định danh A | DEMO-ACC-0301 | So khớp tài khoản giữa ba ca |
| c0000000-0000-0000-0000-000000000203 | police_impersonation | Cụm khớp định danh A | DEMO-ACC-0301 | So khớp tài khoản giữa ba ca |
| c0000000-0000-0000-0000-000000000204 | investment_or_job | Cụm khớp định danh B | DEMO-PHONE-0302 | So khớp số liên hệ giữa ba ca |
| c0000000-0000-0000-0000-000000000205 | investment_or_job | Cụm khớp định danh B | DEMO-PHONE-0302 | So khớp số liên hệ giữa ba ca |
| c0000000-0000-0000-0000-000000000206 | investment_or_job | Cụm khớp định danh B | DEMO-PHONE-0302 | So khớp số liên hệ giữa ba ca |
| c0000000-0000-0000-0000-000000000207 | fake_receipt | Cụm khớp định danh C | demo-receipt-0303.example | So khớp domain giữa ba ca |
| c0000000-0000-0000-0000-000000000208 | fake_receipt | Cụm khớp định danh C | demo-receipt-0303.example | So khớp domain giữa ba ca |
| c0000000-0000-0000-0000-000000000209 | fake_receipt | Cụm khớp định danh C | demo-receipt-0303.example | So khớp domain giữa ba ca |
| c0000000-0000-0000-0000-000000000210 | police_impersonation | Cụm khớp thủ đoạn A | Không | So thủ đoạn khi tài khoản khác nhau |
| c0000000-0000-0000-0000-000000000211 | police_impersonation | Cụm khớp thủ đoạn A | Không | So thủ đoạn khi tài khoản khác nhau |
| c0000000-0000-0000-0000-000000000212 | police_impersonation | Cụm khớp thủ đoạn A | Không | So thủ đoạn khi tài khoản khác nhau |
| c0000000-0000-0000-0000-000000000213 | investment_or_job | Cụm khớp thủ đoạn B | Không | So thủ đoạn khi tài khoản khác nhau |
| c0000000-0000-0000-0000-000000000214 | investment_or_job | Cụm khớp thủ đoạn B | Không | So thủ đoạn khi tài khoản khác nhau |
| c0000000-0000-0000-0000-000000000215 | investment_or_job | Cụm khớp thủ đoạn B | Không | So thủ đoạn khi tài khoản khác nhau |
| c0000000-0000-0000-0000-000000000216 | other | Hard negative | Không | Kiểm tra liên kết sai |
| c0000000-0000-0000-0000-000000000217 | other | Hard negative | Không | Kiểm tra liên kết sai |
| c0000000-0000-0000-0000-000000000218 | other | Hard negative | Không | Kiểm tra liên kết sai |
| c0000000-0000-0000-0000-000000000219 | other | Hard negative | Không | Kiểm tra liên kết sai |
| c0000000-0000-0000-0000-000000000220 | other | Easy negative | Không | Kiểm tra ca không liên quan |
| c0000000-0000-0000-0000-000000000221 | other | Easy negative | Không | Kiểm tra ca không liên quan |
| c0000000-0000-0000-0000-000000000222 | other | Easy negative | Không | Kiểm tra ca không liên quan |
| c0000000-0000-0000-0000-000000000223 | police_impersonation | Synthetic pre-confirmed A | DEMO-ACC-0701 | Tra DEMO-ACC-0701 trong /precheck và /alerts |
| c0000000-0000-0000-0000-000000000224 | police_impersonation | Synthetic pre-confirmed A | DEMO-ACC-0701 | Tra DEMO-ACC-0701 trong /precheck và /alerts |
| c0000000-0000-0000-0000-000000000225 | fake_receipt | Synthetic pre-confirmed B | demo-check-0702.example | Tra demo-check-0702.example trong /precheck và /alerts |
| c0000000-0000-0000-0000-000000000226 | fake_receipt | Synthetic pre-confirmed B | demo-check-0702.example | Tra demo-check-0702.example trong /precheck và /alerts |
| c0000000-0000-0000-0000-000000000227 | investment_or_job | Cặp demo trực tiếp D21 | DEMO-ACC-0801, demo-task-0801.example | Đóng ca, promote, rồi tra DEMO-ACC-0801 |
| c0000000-0000-0000-0000-000000000228 | investment_or_job | Cặp demo trực tiếp D21 | DEMO-ACC-0801, demo-task-0801.example | Đóng ca, promote, rồi tra DEMO-ACC-0801 |

## Gợi ý trình diễn 3 phút

1. Mở `/alerts` và chỉ ra dữ liệu từ hai cụm synthetic pre-confirmed. Nhắc rõ đây là nhãn dựng sẵn phục vụ demo.
2. Mở `/precheck`, nhập `DEMO-ACC-0701`; kỳ vọng mức `high` do định danh pre-confirmed. Thử `demo-check-0702.example` ở ô liên kết.
3. Trong hàng đợi analyst, mở hai ca cuối `...000227` và `...000228`; so sánh tài khoản `DEMO-ACC-0801` cùng domain `demo-task-0801.example`. Đóng một ca là `confirmed_scam`, nhập lý do rồi promote định danh. Kỳ vọng Precheck chỉ ra `high` sau promote; trước đó hai entity có `lookup_eligible = false`.
4. Mở cụm khớp thủ đoạn `...000210`–`...000212`; cho thấy tài khoản khác nhau và giải thích kết quả matching thực tế nếu đã chạy pipeline. Dùng ca hard negative để nêu giới hạn nếu có liên kết sai.

Kết quả matching và promote phải được kiểm chứng trên DB demo trước khi quay; manifest mô tả dữ liệu và kỳ vọng, không phải kết quả đo.

## Ví dụ xuyên suốt trên trang chủ

- Ca `...210`: lời kể có câu “Họ gọi đây là «đối chiếu 47», dặn giữ máy, không hỏi người nhà rồi chuyển 2.350.000đ vào tài khoản tạm giữ.”, tài khoản `DEMO-ACC-0401`.
- Ca `...211`: “Tin nhắn Zalo ghi «đối chiếu 47»: giữ cuộc gọi, không trao đổi với người nhà, chuyển khoản tạm giữ để kiểm tra.”, tài khoản `DEMO-ACC-0402`, số tiền 4.780.000đ.
- Dấu hiệu để đề xuất đối chiếu: cùng tên hư cấu Ban hồ sơ Mây Bắc, cụm “đối chiếu 47” và trình tự giữ cuộc gọi → cô lập khỏi người nhà → chuyển tiền tạm giữ. Tài khoản và số tiền khác nhau là khác biệt cần xem xét. Lời kể tự báo cáo chưa chứng minh cùng thủ phạm; analyst phải tự xem và quyết định, ví dụ trang chủ không phải liên kết đã được xác nhận tự động.

## Kiểm tra nhãn và hồi quy

`pairs.dev.json` và `pairs.holdout.json` tham chiếu `scenario_id`/`variant_type`/`seed` do simulator sinh, không tham chiếu ID hoặc câu chữ của 37 ca này. Không đổi nhãn, trọng số hay ngưỡng để chiều theo lời kể mới. Ghi chú bị lỗi mã hóa trong nhãn được sửa lại tiếng Việt, không đổi ý nghĩa.

Hồi quy luật sau chỉnh sửa vẫn là Precheck **60/60**, URL **45/46**, bảo mật **29/29**; không có sai khác mới. Baseline giữ nguyên 0/1/0. Trường hợp URL U30 là sai khác đã ghi nhận từ baseline v1 về cách parser xử lý dấu gạch chéo ngược; chưa đổi nhãn hay đặc tả trong đợt này. Đây là đối chiếu luật với bộ ca dựng sẵn, không phải độ chính xác ngoài thực tế.
