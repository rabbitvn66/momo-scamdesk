import React from "react";

/**
 * @file page.tsx
 * @description Trang xem lại ca và xác nhận/sửa đổi các trường trích xuất của Reporter (W9).
 * Sử dụng access_token bí mật cấp khi tạo ca.
 */

export default async function ReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      <h1 className="text-2xl font-bold mb-2">Xác nhận thông tin ca #{id.slice(0, 8)}</h1>
      <p className="text-sm text-slate-600 mb-6">
        Vui lòng kiểm tra lại các trường AI đã trích xuất từ nội dung bạn cung cấp.
      </p>
    </div>
  );
}
