import React from "react";
import { displayLabel } from "@/lib/analyst/labels";

/**
 * @file StatusBadge.tsx
 * @description Badge hiển thị trạng thái ca hoặc trạng thái liên kết.
 */

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; color: string }> = {
    processing: { label: "Đang xử lý AI", color: "bg-bg text-info" },
    needs_confirmation: { label: "Cần xác nhận", color: "bg-warning-bg text-warning" },
    ready: { label: "Sẵn sàng", color: "bg-bg text-success" },
    in_progress: { label: "Đang xử lý", color: "bg-primary-100 text-plum-900" },
    closed: { label: "Đã đóng", color: "bg-bg text-ink-600" },
    degraded: { label: "Cần nhập tay", color: "bg-danger-bg text-danger" },
  };

  const item = map[status] || { label: displayLabel(status), color: "bg-bg text-ink-600" };

  return (
    <span className={`inline-flex min-h-6 items-center rounded-full px-2 text-xs font-semibold ${item.color}`}>
      {item.label}
    </span>
  );
}
