# Hồi quy luật xác định

HỒI QUY SO VỚI ĐẶC TẢ, KHÔNG PHẢI ĐỘ CHÍNH XÁC THỰC TẾ

Commit: `7f2e41da307ae1ad642f0d1650423104d9862fcb`; chạy UTC: 2026-12-02T06:44:45.235Z.
Config: Precheck precheck_config_v2; URL precheck_config_v2; bảo mật security_rules_v1.

- precheck: 60/60 khớp; 0 không khớp
- url: 45/46 khớp; 1 không khớp
- security: 29/29 khớp; 0 không khớp
- Ma trận Precheck (kỳ vọng → thực tế):
- {"low":{"low":27,"medium":0,"high":0},"medium":{"low":0,"medium":14,"high":0},"high":{"low":0,"medium":0,"high":19}}
- url/U30: expected={"host":"demo-user.example","signals":["url_userinfo"]} actual={"host":"safe.example","signals":[]}

## Câu hỏi đặc tả

U30: nhãn ban đầu kỳ vọng host sau dấu gạch chéo ngược là userinfo. URL parser hiện hành chuẩn hóa \ thành dấu phân cách đường dẫn và trả host safe.example. Đây là nhãn sai hoặc đặc tả chưa rõ, không có bằng chứng là lỗi code. Giữ nguyên nhãn v1 và baseline 1; nếu đổi nhãn phải bump phiên bản và commit riêng.
