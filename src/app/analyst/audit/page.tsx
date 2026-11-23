import React from "react";

/**
 * @file page.tsx
 * @description Trang xem nhật ký kiểm toán (Audit Events) dành cho Analyst/Auditor (W11).
 */

export default function AuditPage() {
  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <h1 className="text-2xl font-bold mb-2">Nhật ký Kiểm toán (Audit Log)</h1>
      <p className="text-sm text-slate-600 mb-6">
        Ghi nhận toàn bộ thao tác của con người và AI để đảm bảo tính minh bạch và trách nhiệm giải trình.
      </p>
    </div>
  );
}
