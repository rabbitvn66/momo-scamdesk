# TASK 036 — Phòng kiểm thử phòng vệ

## Thiết kế và phạm vi

Owner đã duyệt hai bảng riêng ngày 03/12/2026: `defense_test_runs` và `defense_proposals`. Không chạy migration trên Production. Fixture nằm trong `data/seed/defense-lab/`, có phiên bản và ground truth được chốt trước lần chạy đầu; không dùng bảng cases/reports, referral hay security_alerts để chạy Lab.

Runner gọi trực tiếp `scorePrecheck`, `analyzeUrl`, `extractUrls` và `explainPrecheck`. Rule + AI dùng nguyên pipeline giải thích hiện có qua `generateStructured` và prompt Precheck hiện tại; không tạo engine chấm điểm hay prompt mới. Intelligence là snapshot synthetic có phiên bản trong fixture, không đọc/thay đổi danh sách Lookup thật. Phạm vi đánh giá là Precheck văn bản/URL, không phải OCR, cross-case matching hay năng lực nhân viên.

## Lưu trữ và thực thi

- Runs: UUID, admin tạo, thời gian, chế độ, metadata phiên bản/cấu hình, fixture IDs, snapshot fixture synthetic, kết quả JSON, lịch sử thao tác. Snapshot giữ nguyên ground truth/đầu vào cũ khi bộ fixture thay đổi. Không lưu toàn văn đầu vào vào audit; đây là dữ liệu synthetic của Lab. Trang tải 20 run gần nhất để giới hạn payload, không tự xóa lịch sử.
- Proposals: UUID, baseline run/fixture, khoảng trống và bằng chứng, ảnh hưởng, giả thuyết, đề xuất, trạng thái, retest ID, ghi chú rà soát mới nhất và lịch sử review có admin/thời gian. Lịch sử JSON append trong cùng cập nhật transaction là audit riêng chỉ Admin, không đi vào nhật ký Analyst. Audit chỉ giữ thao tác/admin/thời gian, không toàn văn ghi chú; ghi chú mới nhất là dữ liệu đề xuất, không phải log.
- Mỗi request xử lý tối đa một fixture; UI điều phối tuần tự và hiển thị số kết quả thật. Không tự chạy AI khi mở trang. AI tối đa 5 fixture/run, rule-only tối đa bộ fixture; request AI có timeout hữu hạn và quota adapter hiện có. Không hàng đợi nền.
- Claim một fixture trước khi chạy, cập nhật bằng compare-and-swap; không giữ DB transaction trong lúc gọi AI. Claim quá hạn trở thành lỗi có thể xem, không tự gọi lại AI.
- DB chưa có bảng: trả lỗi chuẩn và hướng dẫn chuẩn bị schema, không dùng dữ liệu giả hoặc kho nhớ thay thế.

## Phân loại và chỉ số

Binary positive = `medium` hoặc `high`; negative = `low`. Ground truth `inconclusive` không nằm trong confusion matrix. Kết quả lỗi hoặc AI fallback không được coi PASS hay đưa vào mẫu số TP/TN/FP/FN. Rule baseline vẫn được hiển thị riêng trong chế độ AI.

PASS cần actual thuộc tập mức được chấp nhận và có đủ tín hiệu kỳ vọng. Vì thế một hàng TP vẫn có thể FAIL do thiếu tín hiệu; UI phân biệt hai khái niệm. Detection = TP/(TP+FN), miss = FN/(TP+FN), false positive = FP/(FP+TN); mỗi tỷ lệ hiển thị cả tử/mẫu, mẫu số 0 hiển thị chưa có dữ liệu.

So sánh chỉ khi cùng tập fixture, hash nội dung/phiên bản, cấu hình production, snapshot intelligence và chế độ. Phiên bản code runner được lưu riêng; không tự thay rule/weight. Đề xuất chỉ được verified từ accepted, có một retest mới sau khi accepted, cùng fixture/cấu hình/chế độ, baseline có sai lệch và retest PASS không fallback. Đây là bằng chứng retest trên synthetic, không chứng minh nguyên nhân hay chứng nhận an toàn thực tế.

## Phân quyền và ranh giới

`/admin/defense-lab` và `/api/admin/defense-lab/**` dùng guard Admin phía server. User/Analyst không kế thừa quyền. Chỉ chọn fixture ID đã đăng ký; không nhận script, command, URL hay input tùy ý. API validate Zod, giới hạn payload, số lần chạy, thời gian và số fixture. Chỉ có dữ liệu DEMO / `.example`, không gửi nội dung ra người thật.

## Nghiệm thu và demo

### Bộ fixture và baseline thật (03/12/2026)

36 fixture được chốt trong commit `f745f72` trước lần chạy engine: 20 positive, 10 negative, 6 inconclusive. Phân bố nhóm: authority 3, family 3, investment_job 3, unusual_payment 3, suspicious_link 3, fake_receipt 3, urgency 1, sensitive_data 1, legitimate 10, insufficient 6. Đây là nhãn do nhóm/agent tự soạn, chưa có đánh giá độc lập, không đại diện phân phối lừa đảo thực tế.

Baseline gọi `runFixture` rule-only trên toàn bộ fixture, không AI, không DB/mạng:

```json
{"TP":14,"TN":7,"FP":3,"FN":6,"inconclusive":6,"error":0}
```

PASS 21, FAIL 9, inconclusive 6; detection 14/20 = 70%, miss 6/20 = 30%, false positive 3/10 = 30%. Không đổi ground truth sau khi xem các kết quả này.

Ví dụ khoảng trống: `DEMO-LAB-003` mô tả giả danh có thẩm quyền nhưng ít từ khóa/context định lượng, engine trả low thay vì medium được kỳ vọng (FN). Quan sát là không kích hoạt tín hiệu; giả thuyết cần kiểm chứng là giới hạn biểu diễn/từ khóa của Precheck, không phải kết luận nguyên nhân đã xác minh. Đề xuất: rà soát thêm tín hiệu trên tập phát triển, đánh giá false positive và giữ fixture regression; không tự sửa engine trong task này. `DEMO-LAB-026` là lời nhắc không chia sẻ OTP hợp lệ nhưng bị cảnh báo, minh họa nhu cầu rà soát ngữ cảnh phủ định.

### Demo

1. Đăng nhập Admin, mở **Phòng kiểm thử phòng vệ**. Mở trang không gọi AI.
2. Chọn **Chỉ luật**, chạy `DEMO-LAB-003`, mở chi tiết, xem ground truth/tín hiệu/FN.
3. Nhập giả thuyết và đề xuất, ghi nhận; thêm ghi chú để chuyển open → reviewed → accepted.
4. Chạy lại cùng fixture. Nếu chưa thay đổi gì và vẫn FAIL, thử verified sẽ bị từ chối: không giả lập cải thiện để demo.
5. Chọn baseline và retest tương thích để xem không đổi/cải thiện/regression cùng FP/FN. Bộ/chế độ/cấu hình khác bị từ chối so sánh ngang bằng.
6. Chạy toàn bộ rule-only, lọc FN/FP và xem các nhóm. Chọn AI chỉ khi có cấu hình/hạn mức và chủ động chọn tối đa 5 fixture; fallback được đánh dấu degraded và loại khỏi mẫu số AI.

### Kiểm thử và migration

`npm run typecheck`, `npm run lint`, `npm test`, `npm run regression:rules`, `npm run build`.

E2E riêng: `npx playwright test e2e/defense-lab.spec.ts --config e2e/defense-lab.config.ts`. Bỏ tên spec để chạy cả regression E2E hiện có trên server cô lập (cần seed test). Mock không được gọi là backend thật. Muốn bật bài `@db`, phải có `E2E_WITH_DB=1`, DATABASE_URL = E2E_TEST_DATABASE_URL, host loopback, port tường minh, DB prefix `mori_e2e_` và không `BASE_URL`; cấu hình sai fail-closed trước thao tác DB. Server test riêng dùng port 3036, không reuse server khác. DB test cần schema hiện tại; xác thực test bằng SESSION_SECRET synthetic, không cần khóa Gemini để kiểm tra fallback.

Migration `drizzle/0004_defense_lab.sql` đã được áp dụng thật trên PostgreSQL 16 test mới, sau khi tạo đầy đủ schema ứng dụng. Kiểm tra đủ hai bảng/RLS; không áp dụng trên Production. E2E đã pass 3/3: UI mock; quyền thật từ signed cookies; và PostgreSQL thật cho runner/review/retest/comparison/audit/đối chiếu không đổi cases/eligible/security_alerts/security_reports/advisories. Lượt DB còn xác nhận thiếu khóa AI trả fallback/degraded, không PASS giả. Container test tạm được xóa sau chạy.

Regression hiện có vẫn `precheck 60/60`, `url 45/46`, `security 29/29`; U30 là mismatch baseline có sẵn, không chỉnh để làm đẹp kết quả.

### Giới hạn và triển khai

- Chưa đo cải thiện từ Gemini thật trong checkout Mori mới; test thành công/cached/lỗi dùng mock, E2E DB kiểm tra fallback thật khi không có khóa. Không tuyên bố AI cải thiện 70% baseline. Pipeline production hiện chỉ bổ sung tín hiệu/tăng mức, không hạ false positive.
- Cấu hình E2E cô lập đặt khóa/model Gemini rỗng trong tiến trình test/server để không vô tình dùng cấu hình cá nhân và tiêu quota. Các smoke yêu cầu Gemini thật phải được báo SKIP trong suite này, không coi là PASS.
- Fixture là văn bản/URL và snapshot intelligence synthetic, không kiểm tra OCR ảnh, cross-case matching hoặc phản ứng nhân viên. Không truy cập URL, không đọc Lookup DB thật.
- Owner xác nhận ngày 03/12/2026 DB dùng chung là development/staging tách Production và duyệt migration 0004 trên DB đó. Sau khi owner cấu hình DATABASE_URL local, migration đã áp dụng thành công trên staging trong transaction. Kiểm tra read-only: 2 bảng, 11 cột, cả hai bật RLS, không grant cho PUBLIC/anon/authenticated; runs=0, proposals=0. Không migrate Production, không tạo dữ liệu Lab trên staging. E2E có ghi dữ liệu vẫn chỉ chạy DB loopback cô lập theo §11 của task.
- Lịch sử tải 20 run và 100 đề xuất gần nhất, chưa có trang archive/retention; không tự xóa bằng chứng. Claim bị gián đoạn được xử lý khi Admin tiếp tục sau 90 giây, không có worker nền.
- Rule engine và ground truth không đổi trong task, nên retest rule-only tương thích thường không đổi. Không tạo ví dụ cải thiện hoặc verified giả. Trạng thái verified hợp lệ được kiểm tra bằng unit test với bằng chứng kiểm soát, còn E2E thật kiểm tra từ chối retest vẫn FAIL.

### Ảnh chụp kết quả thực

Ảnh từ Playwright trên PostgreSQL test cô lập, sau khi chạy đủ 36 fixture rule-only; không phải mock số liệu.

![Kết quả desktop](assets/defense-lab/desktop.png)

![Kết quả mobile](assets/defense-lab/mobile.png)

### Kết quả kiểm tra bản đồng bộ main

Bản code `d4c897a` đã đồng bộ `main` tại `bee003c`; các thay đổi tiếp theo trong báo cáo/ảnh/comment SQL không thay đổi mã chạy.

- `npm run typecheck`: PASS.
- `npm run lint`: 0 errors, 2 warnings `<img>` có sẵn tại trang chi tiết ca analyst.
- `npm test -- --maxWorkers=1`: 88 Test Files passed, 690 Tests passed. Lượt chạy đồng thời build/E2E trước đó có một timeout 5 giây trong `server-page-access.test.ts` (689 pass/1 fail); chạy riêng giữ nguyên test đã qua.
- `npm run build`: PASS trên worktree riêng, tạo 29/29 trang static; không dùng chung `.next` với server E2E.
- E2E toàn bộ trên DB cô lập: 58 passed, 2 failed, 1 skipped (9.9m). Riêng Lab 3/3 PASS, gồm PostgreSQL thật, engine thật, workflow review/retest, so sánh, quota, audit và đối chiếu bảng nghiệp vụ không đổi. Không gọi provider Gemini.
- Hai lỗi E2E ngoài Lab: `auth.spec.ts` kiểm tra homepage còn đòi câu cũ “tên thủ tục do người mạo danh tự dựng lên” sau khi main đổi copy; bài “Public subpages have a safe return route” vượt tổng timeout 30 giây. Không sửa landing page hoặc assertion đó trong TASK 036. Smoke P0 cần Gemini thật SKIP.
- Chạy lại riêng bài điều hướng bằng `npx playwright test e2e/auth.spec.ts --config e2e/defense-lab.config.ts --grep "Public subpages have a safe return route" --timeout 90000`: 1 passed (40.0s; test 20.6s). Đây là kiểm tra UI local không cấu hình DB, không thay thế suite PostgreSQL ở trên và không xóa kết quả hai lỗi của lượt đầy đủ.
- Trước khi đồng bộ những thay đổi main cuối cùng, suite đầy đủ đạt 60 passed / 1 skipped (6.0m). Không dùng kết quả đó để tuyên bố suite bản cuối xanh.

PR: https://github.com/rabbitvn66/mori/pull/28 (draft, không tự merge).

Preview: https://momo-scamdesk-git-task-t9-defense-test-lab-rabbitvn66s-projects.vercel.app . Deployment của `be1a818` thành công; health 200, trang Lab chưa đăng nhập 307 về login, API Lab chưa đăng nhập 401. Schema staging đã chuẩn bị; chưa xác nhận DATABASE_URL của Vercel Preview trỏ cùng DB này và chưa kiểm chứng chạy Lab có đăng nhập trên Preview. Không suy ra việc cấu hình local tự cập nhật biến Vercel. Đây chưa phải nghiệm thu cuối TASK 035.

Cập nhật: owner đã xác nhận Preview trỏ đúng DB staging. Deployment `ae3195d` thành công; các guard chưa đăng nhập vẫn đúng. Kiểm tra đăng nhập Admin qua API thực tế trả 503 `degraded`, message “Cấu hình đăng nhập chưa sẵn sàng”. Theo route login, đây là lỗi validate cấu hình Auth trước khi đọc Lab, không phải bằng chứng lỗi hai bảng. Chưa đọc được snapshot Lab sau đăng nhập. Cần kiểm tra SESSION_SECRET (ít nhất 32 ký tự), các cặp email/password demo trên môi trường Preview (email hợp lệ, password ít nhất 8 ký tự, cặp cấu hình đầy đủ); không sửa auth code hoặc bỏ qua guard. Không tạo run/proposal hay gọi Gemini trên staging trong lượt kiểm tra này.
