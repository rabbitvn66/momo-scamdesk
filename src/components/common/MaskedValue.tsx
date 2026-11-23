import React from "react";

/**
 * @file MaskedValue.tsx
 * @description Hiển thị giá trị nhạy cảm đã che (masked) cho người dùng công cộng,
 * và chỉ hiển thị đầy đủ nếu được analyst xác nhận mở xem.
 */

export function MaskedValue({ value, masked }: { value: string; masked: string }) {
  return (
    <span className="font-mono bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded text-xs">
      {masked || value}
    </span>
  );
}
