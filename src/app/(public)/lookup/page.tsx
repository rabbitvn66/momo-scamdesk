import React from "react";

/**
 * @file page.tsx
 * @description Trang tra cứu nhanh định danh lừa đảo đã xác nhận (P1: Lookup-lite) (W15).
 */

export default function LookupPage() {
  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      <h1 className="text-2xl font-bold mb-2">Tra cứu Định danh Lừa đảo (Lookup-lite)</h1>
      <p className="text-sm text-slate-600 mb-6">
        Kiểm tra nhanh số tài khoản hoặc số điện thoại trong danh sách đã được chuyên viên xác nhận.
      </p>
    </div>
  );
}
