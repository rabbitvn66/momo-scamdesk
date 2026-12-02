# 10. MVP Scope

> **Nguồn sự thật về phạm vi.** Nếu tài liệu khác mâu thuẫn, file này thắng (về phạm vi).

## 1. Ngân sách

- Từ **23/11 đến 02/12/2026** = 10 ngày × 3 giờ × 3 người ≈ **90 giờ**.
- Hạn nộp 03/12; **mục tiêu nộp xong 02/12**; 03/12 chỉ để dự phòng. **Đóng băng tính năng 01/12.**
- Chi phí: **0 đồng**.

| Nhóm | Giờ |
|---|---|
| Việc P0 (W1–W13) | 54 |
| Tài liệu nộp bài (D1–D4) | 19 |
| Kiểm thử, sửa lỗi, họp (Q) | 10 |
| **Tổng bắt buộc** | **83** |
| Còn lại cho P1 (W14, W15) | ~7 |

Chỉ một trong hai việc P1 có thể kịp một cách thoải mái. Ưu tiên đã chốt: **W14 – Staff Security Training trước W15 – Lookup-lite**. Chỉ bắt đầu W15 nếu W14 đã hoàn tất, P0 vẫn ổn định và còn đủ thời gian thực tế; không đảo thứ tự nếu chưa có quyết định mới của nhóm. Nếu P0 chưa ổn đến 30/11, **cắt hết P1**.

## 2. Việc bắt buộc (P0)

Mỗi việc có tiêu chí **"xong khi"**.

| ID | Việc | Giờ | Xong khi |
|---|---|---|---|
| W1 | Dựng repo Next.js + TS strict + lint; deploy trang rỗng lên Vercel; kết nối Supabase; biến môi trường; **spike**: gọi Gemini với 1 ảnh, đo thời gian, kiểm tra giới hạn serverless | 3 | URL công khai chạy; `/api/health` đọc được DB; kết quả spike ghi vào `09_technical_stack.md` mục 6 |
| W2 | Schema Drizzle + migration + script seed (synthetic, có nhãn) | 3 | `db:push` và `db:seed` chạy; bảng theo `08_data_design.md`; ca seed có `is_synthetic = true` |
| W3 | Auth analyst demo (cookie ký), reporter ẩn danh, rate limit lưu DB, giới hạn loại/kích thước tệp | 2 | `/analyst` yêu cầu đăng nhập; vượt hạn mức trả 429; tệp sai loại/quá lớn bị từ chối |
| W4 | LLM adapter: timeout, retry giới hạn, cache theo hash, chặn vượt hạn mức, ghi usage, `degraded` | 3 | Một hàm `generateStructured`; lỗi trả `degraded` thay vì crash; test với mock |
| W5 | Trích xuất + Tactic Profile (văn bản và ảnh), validate Zod | 6 | Với 5 ca văn bản và 3 ảnh mẫu trả JSON hợp lệ; trường thiếu là `null`; có `evidence` và `provenance` |
| W6 | Kiểm tra xác định: excerpt nguyên văn; hai lần đọc chữ số; kiểm tra định dạng | 2 | Excerpt không nguyên văn bị loại/hạ `level`; chữ số lệch → `needs_confirmation`; có unit test |
| W7 | Matching: retrieval (K ≤ 5), so từng trường, LLM đánh giá trường tự do (1 lần/cặp, cache), điểm trọng số độ hiếm, `counter_evidence` | 7 | Hai ca trùng định danh → hiển thị `shared_indicators` riêng; cặp hard_positive mẫu → `suspected_link` kèm lý do theo trường; hard_negative mẫu < `t_suspect`; unit test cho điểm độ hiếm |
| W8 | Owner Action Package: 2 mẫu **minh họa** (Risk lead, Pháp chế) | 3 | Bản nháp từ ca đã có; liệt kê thiếu/che; nhãn `illustrative`; **không có chức năng gửi** |
| W9 | UI `/report`: nhập văn bản/ảnh, nén ảnh, tiến trình, xác nhận/sửa trường | 4 | Gửi ca → thấy kết quả đọc; sửa số tài khoản/số tiền; `degraded` cho nhập tay |
| W10 | UI analyst: hàng đợi, chi tiết ca, ca liên kết (điểm, lý do, `counter_evidence`), confirm/reject/remove kèm lý do | 7 | Quyết định lưu và ghi audit; liên kết `removed` gỡ khỏi hiển thị; trạng thái, owner, hạn cập nhật được |
| W11 | UI gói đề nghị (duyệt/xuất bản nháp) + trang xem audit | 2 | Chuyển `draft` → `reviewed` → `exported`; audit xem được |
| W12 | Thư viện 3 họ kịch bản + trình sinh biến thể (`sim:variants`) | 6 | Sinh biến thể có nhãn `hard_positive/hard_negative/easy_negative`; mọi định danh `DEMO`/`.example`; metadata nguồn |
| W13 | ~20 cặp đánh giá (viết mù) + `eval:run` + `gap:report` | 6 | Cặp có nhãn, người gán, `dataset_version`; in ma trận nhầm lẫn holdout + baseline định danh; gap report Markdown; ca sai được liệt kê |

## 3. Việc P1 (chỉ làm khi P0 ổn định)

Thứ tự đã chốt: **W14 – Staff Security Training trước; W15 – Lookup-lite sau**. W15 là phần có thể cắt, không được làm ảnh hưởng P0 hoặc W14.

| ID | Việc | Giờ | Xong khi |
|---|---|---|---|
| W14 | Staff Security Training – Controlled Blind Simulation: tình huống synthetic trong ứng dụng + reveal và feedback sau tương tác | 5 | Nhân viên đã được thông báo về chương trình đào tạo ở cấp tổ chức nhưng không biết trước thời điểm/kịch bản; một buổi ≤ N lượt; không tiết lộ nhãn mô phỏng trước khi hoàn tất; sau đó reveal và tổng kết theo rubric có sẵn; có kịch bản dự phòng khi LLM từ chối/lỗi |
| W15 | Lookup-lite: endpoint + panel, tra cứu chính xác chỉ báo `lookup_eligible`, không LLM | 3 | Trả `known_confirmed_indicator` / `no_confirmed_match` / `temporarily_unavailable`; rate limit; không lộ thông tin ca; có lưu ý "không có kết quả ≠ an toàn" |

**Ranh giới W14:** chỉ triển khai trong ứng dụng với dữ liệu/kịch bản synthetic; không gửi email/SMS giả ra bên ngoài, không dùng thương hiệu hoặc định danh thật, không yêu cầu mật khẩu/thông tin thanh toán. Tổ chức thông báo trước về chương trình, nhưng không tiết lộ lịch và kịch bản cụ thể. `Scenario Generator` và `Behavior Evaluator` là hai vai trò logic; điểm cuối được tính bằng code theo rubric. User Awareness vẫn là P2, không triển khai Blind Simulation cho khách hàng trong MVP.

## 4. Tài liệu nộp bài (bắt buộc)

| ID | Việc | Giờ | Xong khi |
|---|---|---|---|
| D1 | Slide ≤ 10 trang (PDF); **viết sau khi đóng băng tính năng** để mô tả đúng cái đã chạy | 7 | Có đối tượng người dùng, vấn đề, giải pháp, phần chạy thật vs synthetic, giới hạn; không tuyên bố quá mức |
| D2 | Video ≤ 3 phút (MP4), quay trên bản deploy thật | 7 | ≤ 3 phút; có ít nhất một ca xử lý trực tiếp; nói rõ dữ liệu synthetic |
| D3 | Tờ hướng dẫn 1 trang A4 (PDF): link, tài khoản demo, 3 bước thử nhanh | 2 | Link mở được; tài khoản đăng nhập được |
| D4 | README + khai báo thư viện/công cụ AI/tài sản; nén `.zip` | 3 | Chạy được theo README; mục khai báo đầy đủ; zip không chứa `.env` hay dữ liệu thật |
| Q | Kiểm thử đầu-cuối, sửa lỗi, họp nhóm | 10 | Smoke test qua trên bản deploy; danh sách lỗi đã biết ghi vào README |

## 5. Cắt khỏi MVP (chỉ trong slide hoặc phần giới hạn)

Precheck đầy đủ và màn chuyển tiền mô phỏng · Radar crawler · backtest quy tắc · dashboard metric · campaign view riêng (gộp thành danh sách ca liên kết trong chi tiết ca) · merchant workflow · cảnh báo người thân · chia sẻ tín hiệu liên tổ chức · thử nghiệm người dùng · quản lý khóa mã hóa riêng · tích hợp hệ thống MoMo.

## 6. Mốc thời gian

| Ngày | Mục tiêu |
|---|---|
| 23–24/11 | Mốc khởi động đã qua: chốt quyết định; W1–W3; **chốt schema Tactic Profile**; bắt đầu W12 (không phụ thuộc code). Nhóm phải đối chiếu trạng thái thực tế, không mặc định các việc đã hoàn thành. |
| 25–28/11 | Giai đoạn đang diễn ra tại thời điểm rà soát 26/11: W4–W11 chạy song song theo 3 luồng; viết đề cương slide. Ưu tiên xử lý phần còn thiếu theo phụ thuộc, không coi lịch là bằng chứng hoàn thành. |
| 29/11 | **Nối đầu-cuối lần 1 + smoke test** |
| 30/11 | Xong W13; quyết định có làm P1 hay không (chỉ làm nếu smoke test qua) |
| 01/12 | **Đóng băng tính năng**; quay video; hoàn thiện slide, A4, README |
| 02/12 | Kiểm tra cuối, đóng gói, **nộp** |
| 03/12 | Dự phòng (không dựa vào ngày này) |

## 7. Phân luồng mặc định (3 người; có AI agent hỗ trợ)

Chia theo luồng độc lập để ít vướng nhau; không dựa vào sở trường.

| Luồng | Việc | Giờ ước tính |
|---|---|---|
| **1. Lõi AI/backend** | W2, W4, W5, W6, W7 | 3+3+6+2+7 = 21 (+ W1 nếu chưa chuyển) |
| **2. Giao diện và workflow** | W1, W3, W8, W9, W10, W11 | 3+2+3+4+7+2 = 21 |
| **3. Dữ liệu, đánh giá, tài liệu nộp** | W12, W13, D1–D4, rồi W14/W15 nếu P0 ổn | 6+6+19 = 31 (+ P1) |

Luồng 1 là **nút thắt**: nếu trễ, mọi thứ trễ. Chuyển W8 và W1 cho luồng 2 như trên. Người ở luồng 3 hỗ trợ viết prompt/mẫu và cặp đánh giá cho luồng 1 sau khi tài liệu cơ bản xong.

Đồng bộ: họp nhóm ngắn mỗi ngày (≤ 15 phút) ghi lại việc xong/vướng/quyết định. Mỗi việc xong là một commit/nhánh nhỏ; không ghi đè việc của người khác.

## 8. Phụ thuộc chính

```text
W1 → W2 → W4 → W5 → W6 → W7 → W10 → W11
          ↘ W3 ↗       ↘ W8 ↗
W12 (độc lập ban đầu) → W13 (cần W5/W7 để chạy; cặp có thể chuẩn bị song song)
D1 (đề cương sớm, nội dung cuối sau đóng băng) · D2 sau đóng băng · D3/D4 cuối
```

Quyết định cần chốt sớm vì ảnh hưởng nhiều việc: schema Tactic Profile (trước W5/W7/W12), cách xử lý bất đồng bộ (kết quả spike W1), cách tạo cặp đánh giá viết mù.

## 9. Rủi ro tiến độ và cách xử lý

| Rủi ro | Xử lý |
|---|---|
| Trễ luồng 1 | Cắt P1; dùng ca seed đã xử lý sẵn để UI không bị chặn; không thêm tính năng |
| Hết hạn mức Gemini free | Cache, rate limit, ca mẫu dựng sẵn, `degraded` + nhập tay |
| Hard-positive mẫu không đạt ngưỡng | Điều chỉnh trọng số trên **tập phát triển**; không chỉnh trên holdout; nếu vẫn không đạt, trình bày trung thực trong gap report |
| Vision đọc sai chữ số trong video demo | Chuẩn bị ảnh mẫu rõ nét đã kiểm tra; bước xác nhận của reporter là một phần của demo |
| Không kịp quay video | Kịch bản + ca mẫu chuẩn bị từ 29/11; quay 01/12; chừa 1 giờ dựng |

> **Cập nhật 01/12/2026 (D20):** Bổ sung **W16 — Transfer Precheck-lite** (màn chuyển tiền mô phỏng `/precheck`, chấm điểm bằng code, AI chỉ giải thích qua adapter, mức cao/vừa chuyển staff duyệt). Phần còn lại của Precheck đầy đủ vẫn bị cắt.

> **Cập nhật 01/12/2026 (D23):** Bổ sung **W17 — Module phát hiện tấn công vào hệ thống & hàng đợi bảo mật** (`/analyst/security`, `security_alerts`, thu sự kiện bảo mật, luật minh họa, ghi chú AI theo yêu cầu).

> **Cập nhật 01/12/2026 (D26):** Bổ sung **W18 — Cổng báo cáo sự cố bảo mật công khai tối giản** (`/security-report`, `security_reports`, `/analyst/security/reports`) và `docs/14_threat_model.md`.

## 10. Chốt code 02/12/2026 — phạm vi owner duyệt

Năm nhóm thay đổi được duyệt cho nhánh `final/polish`: (1) đăng nhập chung ba vai user/analyst/admin và kiểm tra quyền ở từng API; (2) admin giao diễn tập mù, duy nhất bảng mới `drill_assignments`; (3) trang chủ minh họa cơ chế lõi bằng ca seed; (4) viết lại seed có bằng chứng nguyên văn, giữ ID/định danh/họ kịch bản và nhãn eval; (5) rà lỗi, kiểm thử, tài liệu và đóng gói. Không mở rộng LMS hoặc thêm tính năng khác.

**Tiêu chí W14 cập nhật:** admin tạo/hủy pending; analyst nhận thông báo công việc và đi qua tối đa ba lượt; trước kết thúc không lộ nhãn, tên đợt, người tạo hoặc DEMO; kết thúc reveal, chấm bằng code, lưu kết quả từng tiêu chí và feedback_source để admin xem. Tách quyền admin/analyst; drill audit chỉ admin thấy. Thông báo chương trình ở cấp tổ chức; không checkbox từng lượt.

**Kiểm thử chốt:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run regression:rules`, `npm run e2e:new`. E2E cấu hình thật được báo riêng với mock/skip; không gọi skip là pass. Push để tạo Preview, kiểm tra health và chức năng trước khi đề nghị duyệt; không tự merge main.
