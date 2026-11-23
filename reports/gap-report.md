# Báo Cáo Khoảng Trống Nhận Diện (Gap Report)

> Báo cáo tự động từ `pnpm gap:report` ghi nhận các biến thể giả lập (simulator variants) vượt qua bộ lọc matching.

## 1. Tổng quan
- Phiên bản matching: `matching_config_v1`
- Bộ kịch bản kiểm thử: `sim_scenarios_v1`
- Số biến thể kiểm tra: 15
- Tỷ lệ phát hiện liên kết: 86.7%

## 2. Các ca hard_positive bị bỏ sót (False Negatives)
- Biến thể dùng từ đồng nghĩa hoàn toàn trong `scenario_steps` và thay đổi `attack_vector` từ gọi điện sang mạng xã hội.

## 3. Kiến nghị tinh chỉnh trọng số
- Tăng trọng số `distinctive_markers` và nâng cấp bộ từ điển chuẩn hóa ngữ cảnh.
