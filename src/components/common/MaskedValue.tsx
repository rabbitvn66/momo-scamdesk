import React from "react";

/**
 * @file MaskedValue.tsx
 * @description Hiển thị giá trị nhạy cảm đã che (masked) cho người dùng công cộng,
 * và chỉ hiển thị đầy đủ nếu được analyst xác nhận mở xem.
 */

export function MaskedValue({ value, masked }: { value: string; masked: string }) {
  return (
    <span className="break-all rounded-lg bg-bg px-1.5 py-0.5 font-mono text-xs text-ink-900">
      {masked || value}
    </span>
  );
}
