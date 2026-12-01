# Quyết định dự án ScamDesk

**Cập nhật lần cuối:** 29/11/2026. Đây là nguồn sự thật duy nhất cho các quyết định đã chốt. Khi có thay đổi, thêm dòng mới, không xóa dòng cũ.

| Mã | Quyết định | Trạng thái |
|---|---|---|
| D01 | Thu thập chỉ từ nguồn công khai trong allowlist (data/sources/sources.json), không crawl internet. | Chốt |
| D02 | Kiểm tra robots.txt cho từng URL. content_policy mặc định metadata_only; VOV và PLO đặt manual. | Chốt |
| D03 | Không lưu toàn văn bài báo. Chỉ lưu metadata, URL và tóm tắt do nhóm tự viết. | Chốt |
| D04 | Tách ba loại dữ liệu: bằng chứng sự kiện, kiến thức thủ đoạn, ca synthetic. | Chốt |
| D05 | Dữ liệu Hugging Face chỉ tham khảo cấu trúc, không nạp vào kho. Bỏ ThaiScamCall. | Chốt |
| D06 | Seed demo dùng 7 nguồn: SRC-004, 005, 013, 014, 015, 016, 017. SRC-003 và SRC-007 không tạo ca. | Chốt |
| D07 | Bằng chứng phải là nguyên văn trong đầu vào. Trường không có bằng chứng là null, và level không được high. | Chốt |
| D08 | verified_verbatim tính bằng code (raw_text.includes(excerpt)). Nhãn nguồn gốc lấy từ input. Đã commit trên main, chờ kiểm chứng. | Chốt |
| D09 | Gemini là mặc định. adapter.ts là điểm gọi LLM duy nhất. Không dùng mô hình local. Provider thứ hai chỉ sau smoke test. | Chốt |
| D10 | Không thêm bảng DB mới trước đóng băng. Schema tactic-profile.v1 giữ nguyên. | Chốt |
| D11 | Không theo dõi màn hình hay cuộc gọi của nạn nhân. Chỉ dùng tín hiệu app quan sát được lúc chuyển tiền. Là hướng phát triển. | Chốt |
| D12 | Tố giác và liên hệ ngân hàng, công an là việc của nạn nhân. Hệ thống không gửi thay. | Chốt |
| D13 | Trang hướng dẫn cho nạn nhân là tùy chọn, P2. | Mở |
| D14 | Thư viện kịch bản công khai là P2. Chỉ đăng kịch bản đã xác nhận, không công khai định danh hay chi tiết nhận diện. | Chốt, chưa làm |
| D15 | Không tự khóa tài khoản. | Chốt |
| D16 | Quota fail-closed khi DB lỗi. Không bỏ kiểm tra quota. | Chốt |
| D17 | Đổi prompt phải tăng version. Cache khóa theo prompt_version và input. | Chốt |
| D18 | Bản nháp extract.v2 là nguồn sau hậu xử lý và analyst duyệt 6 ghi chú. | Chốt |
| D19 | Cảnh báo thời gian thực cho analyst là hướng phát triển, không thuộc MVP. | Chốt |

## Đã loại bỏ
- Crawl toàn bộ internet.
- Dùng báo cáo nạn nhân thật làm dữ liệu seed.
- Mô hình local làm đường dự phòng.
- Theo dõi màn hình hoặc cuộc gọi của nạn nhân.
- Tự khóa tài khoản.
- Hệ thống tự gửi thông tin cho công an hoặc ngân hàng.
- Dùng bài báo nguyên văn làm đầu vào.

## Đang mở
- Pháp lý theo 91/2025/QH15 cho việc lưu và công khai dữ liệu. Chưa có tư vấn.
- Kết quả smoke test Gemini.
- Có làm trang hướng dẫn nạn nhân trước 01/12 hay không (D13).
- Quota dùng chung cho IP "script" khi chạy batch.

- **D20 (01/12/2026):** Đổi D-cắt Precheck: làm Transfer Precheck-lite (W16) mô phỏng, chấm điểm bằng code, AI chỉ giải thích, mức cao chuyển staff duyệt; không chặn thật, không kết nối MoMo.

- **D21 (01/12/2026):** Định nghĩa duy nhất "chỉ báo đã xác nhận" = `entities.lookup_eligible = true` (dùng chung cho Precheck và Lookup-lite, bỏ điều kiện `cases.outcome` khỏi truy vấn Precheck). Quy tắc đủ điều kiện: ca có `outcome = 'confirmed_scam'` + analyst thao tác tường minh đưa vào danh sách tra cứu kèm lý do + cùng `(type, value_normalized)` xuất hiện ở >= 2 ca phân biệt (loại `sim`). Ngoại lệ có nhãn: entity của ca seed synthetic giữ `lookup_eligible = true` sẵn để phục vụ demo. Hạn chế: reporter ẩn danh nên 2 ca trùng chưa chứng minh được báo cáo độc lập; analyst là chốt chặn cuối.

- **D22 (01/12/2026):** Baseline bảo mật: throttle đăng nhập theo IP băm (không khóa tài khoản), vá open redirect, header bảo mật, ưu tiên header IP của nền tảng, audit đăng nhập; giới hạn đã biết: kẻ có nhiều IP vượt được throttle, CSP chưa chặn script vì Next.js cần inline.

- **D23 (01/12/2026):** Thêm module cảnh báo bảo mật hệ thống (W17): một bảng `security_alerts` (ngoại lệ có chủ đích của D10), luật minh họa (`SECURITY_RULES_V1`), AI chỉ ghi chú theo yêu cầu analyst từ số liệu tổng hợp; không tự chặn; chỉ phạm vi ScamDesk demo.

- **D24 (01/12/2026):** Precheck kiểm tra liên kết bằng heuristic xác định (`url-check.ts`), không truy cập mạng, không danh sách thương hiệu; trần `+40`; khớp domain đã xác nhận (`lookup_eligible = true`) ép `high`; hạn chế: heuristic dễ bị né, chưa đánh giá độ chính xác, thiếu public-suffix list nên chỉ khớp chính xác hoặc tên miền con của domain đã xác nhận.

- **D25 (01/12/2026):** Mở rộng seed demo bằng các cụm synthetic; hai cụm `synthetic pre-confirmed` là ngoại lệ có nhãn của D21, không chứng minh thao tác promote đã chạy. Bộ hồi quy luật xác định chỉ so với đặc tả, không phải độ chính xác trên dữ liệu lừa đảo thật. Nhãn kỳ vọng được viết và commit trước lần chạy đầu; sai lệch giữ nguyên trong dataset v1, ghi baseline và câu hỏi đặc tả.

- **D26 (01/12/2026):** Cổng báo cáo sự cố bảo mật công khai tối giản (`/security-report`): bảng `security_reports` (ngoại lệ D10 lần hai), AI không đọc nội dung công khai, chặn bí mật, honeypot, rate limit chặt (3/giờ/IP băm), trần backlog (300 toàn hệ thống / 5 theo IP), lưu 30 ngày; chỉ phạm vi ScamDesk demo.

- **D27 (01/12/2026):** Lookup dùng định nghĩa chỉ báo chung D21; Lookup/Practice ghi sự kiện bảo mật đã băm, Practice không chặn lựa chọn vì tín hiệu injection. Health công khai chỉ trả trạng thái và thời điểm; chẩn đoán chi tiết chỉ analyst, không lộ giá trị môi trường, không gọi LLM. Phạm vi a11y/di động: chín trang công khai và đăng nhập, bổ sung thuộc tính/CSS, giữ nguyên chữ hiện có.

- **D27 (01/12/2026):** Tách hai không gian User (`(public)/layout.tsx`, `/login`, `/me`) và Staff (`analyst/layout.tsx`, `/analyst/login`, Trung tâm vận hành `/analyst`), giữ nguyên mọi URL hiện có; tài khoản user demo cố định (`USER_DEMO_EMAIL` / `USER_DEMO_PASSWORD`) và chế độ khách; trang chủ nhấn mạnh định hướng staff.

- **D28 (01/12/2026):** Bảng tin cảnh báo sống & Advisory Studio: thêm bảng `advisories` (ngoại lệ D10 lần ba); staff biên soạn, lint và duyệt xuất bản trước khi công khai; "liên tục" = làm mới theo chu kỳ 60 giây; tình huống tổng hợp từ hệ thống có nhãn; nguồn báo chỉ tóm tắt có dẫn nguồn; giới hạn pháp lý đang mở.
