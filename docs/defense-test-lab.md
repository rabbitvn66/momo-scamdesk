# TASK 036 — Phòng kiểm thử phòng vệ

## Thiết kế và phạm vi

Owner đã duyệt hai bảng riêng ngày 03/12/2026: `defense_test_runs` và `defense_proposals`. Không chạy migration trên Production. Fixture nằm trong `data/seed/defense-lab/`, có phiên bản và ground truth được chốt trước lần chạy đầu; không dùng bảng cases/reports, referral hay security_alerts để chạy Lab.

Runner gọi trực tiếp `scorePrecheck`, `analyzeUrl`, `extractUrls` và `explainPrecheck`. Rule + AI dùng nguyên pipeline giải thích hiện có qua `generateStructured` và prompt Precheck hiện tại; không tạo engine chấm điểm hay prompt mới. Intelligence là snapshot synthetic có phiên bản trong fixture, không đọc/thay đổi danh sách Lookup thật. Phạm vi đánh giá là Precheck văn bản/URL, không phải OCR, cross-case matching hay năng lực nhân viên.

## Lưu trữ và thực thi

- Runs: UUID, admin tạo, thời gian, chế độ, metadata phiên bản/cấu hình, fixture IDs, kết quả JSON, lịch sử thao tác. Không lưu toàn văn đầu vào vào audit; đầu vào có sẵn trong fixture repo.
- Proposals: UUID, baseline run/fixture, khoảng trống và bằng chứng, ảnh hưởng, giả thuyết, đề xuất, trạng thái, retest ID và lịch sử review có admin/thời gian. Lịch sử JSON append trong cùng cập nhật transaction là audit riêng chỉ Admin, không đi vào nhật ký Analyst.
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

Kết quả chạy, ảnh, lệnh kiểm tra và giới hạn sẽ được bổ sung từ lần chạy thực tế; không đặt mục tiêu tất cả PASS, không chỉnh ground truth theo kết quả.
