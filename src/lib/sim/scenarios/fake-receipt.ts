/**
 * @file fake-receipt.ts
 * @description Kịch bản gốc chiến dịch biên lai chuyển khoản giả / bill giả (100% synthetic).
 */

export const FAKE_RECEIPT_SCENARIO = {
  id: "sim_receipt_v1",
  scenario_family: "fake_receipt",
  definition: {
    persona: "Người mua hàng chuyển khoản nhầm / ứng tiền",
    steps: [
      "Gửi ảnh chụp màn hình biên lai chuyển tiền thành công giả",
      "Hối thúc giao hàng hoặc chuyển trả lại số tiền thừa",
    ],
    markers: ["Mã giao dịch DEMO-TXN-FAKE-01"],
    url_pattern: "xacnhan-chuyentien.example",
  },
};
