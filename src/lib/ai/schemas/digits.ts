import { z } from "zod";

/**
 * @file digits.ts
 * @description Zod schema cho kết quả đọc chữ số lần 2 từ hình ảnh (Task T1 / B7).
 */

export const DigitsReadingSchema = z.object({
  account_number: z.string().nullable().describe("Số tài khoản thụ hưởng nhìn thấy trong ảnh hoặc null"),
  amount_vnd: z.string().nullable().describe("Số tiền giao dịch VND hoặc null"),
  transaction_time: z.string().nullable().describe("Thời điểm giao dịch hoặc null"),
});

export type DigitsReading = z.infer<typeof DigitsReadingSchema>;
