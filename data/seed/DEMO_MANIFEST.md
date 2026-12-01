# Manifest dữ liệu demo synthetic

Toàn bộ ca trong file mới là dữ liệu hư cấu, `source = seed`, `is_synthetic = true`. Chín ca gốc được giữ nguyên.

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
