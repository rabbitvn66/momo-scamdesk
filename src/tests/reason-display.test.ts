import { describe, expect, it } from "vitest";
import { displayReason } from "@/lib/analyst/labels";

describe("matching reason display keeps source evidence intact", () => {
  it("localizes known enum values in the actual matching reason format", () => {
    const examples = [
      ["Hành động yêu cầu: Trùng khớp (transfer_money)", "Hành động yêu cầu: Trùng khớp (Chuyển tiền)"],
      ["Kênh chuyển tiền: Trùng khớp (bank_transfer)", "Kênh chuyển tiền: Trùng khớp (Chuyển khoản)"],
      ["Phương thức tiếp cận: Trùng khớp (call)", "Phương thức tiếp cận: Trùng khớp (Cuộc gọi)"],
      ["Công cụ yêu cầu sử dụng: Trùng khớp (zalo)", "Công cụ yêu cầu sử dụng: Trùng khớp (Zalo)"],
      ["Vai trò mạo danh: Trùng khớp (other)", "Vai trò mạo danh: Trùng khớp (Khác)"],
    ];
    for (const [reason, expected] of examples) expect(displayReason(reason)).toBe(expected);
  });

  it("handles code-generated differences, missing data and counter-evidence prefixes", () => {
    expect(displayReason("Khác biệt ở trường: Phương thức tiếp cận: Khác nhau (call vs social_chat)"))
      .toBe("Khác biệt ở trường: Phương thức tiếp cận: Khác nhau (Cuộc gọi với Mạng xã hội / trò chuyện)");
    expect(displayReason("Công cụ yêu cầu sử dụng: Thiếu dữ liệu ở ít nhất một ca (không rõ vs zalo)"))
      .toBe("Công cụ yêu cầu sử dụng: Thiếu dữ liệu ở ít nhất một ca (không rõ với Zalo)");
  });

  it("keeps AI/free text and quoted evidence byte-for-byte even when they contain known enums", () => {
    const reasons = [
      'Kênh call. Trích “chọn transfer_money, dùng bank_transfer” và "call"; «other»; ‘zalo’; \'review_officer\'',
      String.raw`Hành động yêu cầu: Trùng khớp ("transfer_money") và "ghi \"call\" trên bank_transfer".`,
      'Trích “Hành động yêu cầu: Trùng khớp (transfer_money)”',
      'Hành động yêu cầu: Trùng khớp (transfer_money). Bằng chứng: “call và bank_transfer',
    ];
    for (const reason of reasons) expect(displayReason(reason)).toBe(reason);
  });

  it("does not rewrite identifiers, unknown tokens or text outside the exact code formats", () => {
    const reasons = [
      "https://call.example/bank_transfer DEMO-call callback unlisted_token constructor",
      "Hành động yêu cầu: Trùng khớp (unlisted_token)",
      "Vai trò mạo danh: Trùng khớp (constructor)",
      "Hành động yêu cầu: Trùng khớp (transfer_money vs bank_transfer)",
      "Hành động yêu cầu: Khác nhau (transfer_money)",
    ];
    for (const reason of reasons) expect(displayReason(reason)).toBe(reason);
  });

  it("formats a copy without changing the stored reason or evidence fields", () => {
    const field = { reason: "Hành động yêu cầu: Trùng khớp (transfer_money)", evidence_a: "transfer_money", evidence_b: "bank_transfer" };
    const before = JSON.stringify(field);
    expect(displayReason(field.reason)).toBe("Hành động yêu cầu: Trùng khớp (Chuyển tiền)");
    expect(JSON.stringify(field)).toBe(before);
  });
});
