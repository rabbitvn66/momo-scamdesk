import React from "react";

/**
 * @file StatusBadge.tsx
 * @description Badge hiển thị trạng thái ca hoặc trạng thái liên kết.
 */

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; color: string }> = {
    processing: { label: "Đang xử lý AI", color: "bg-blue-100 text-blue-800" },
    needs_confirmation: { label: "Cần xác nhận", color: "bg-amber-100 text-amber-800" },
    ready: { label: "Sẵn sàng", color: "bg-green-100 text-green-800" },
    in_progress: { label: "Đang xử lý", color: "bg-indigo-100 text-indigo-800" },
    closed: { label: "Đã đóng", color: "bg-slate-100 text-slate-800" },
    degraded: { label: "Suy giảm AI", color: "bg-rose-100 text-rose-800" },
  };

  const item = map[status] || { label: status, color: "bg-gray-100 text-gray-800" };

  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${item.color}`}>
      {item.label}
    </span>
  );
}
