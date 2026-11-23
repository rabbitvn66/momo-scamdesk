import React from "react";

/**
 * @file SyntheticBanner.tsx
 * @description Banner bắt buộc xuất hiện ở đầu mọi trang cảnh báo môi trường dữ liệu synthetic.
 * Tuân thủ quy tắc bất biến số 3 trong AGENTS.md.
 */

export function SyntheticBanner() {
  return (
    <div className="bg-amber-500 text-black px-4 py-2 text-xs font-semibold text-center flex items-center justify-center space-x-2">
      <span className="uppercase tracking-wider px-2 py-0.5 bg-black text-amber-400 rounded text-[10px]">
        100% Synthetic Demo
      </span>
      <span>
        Môi trường thử nghiệm AI - Toàn bộ thông tin cá nhân, tài khoản, số điện thoại và đường dẫn đều là giả lập (DEMO / .example).
      </span>
    </div>
  );
}
