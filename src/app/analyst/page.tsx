import React from "react";
import Link from "next/link";

/**
 * @file page.tsx
 * @description Hàng đợi ca xử lý của Analyst (Case Queue) (W10).
 * Hiển thị danh sách các ca với điểm ưu tiên (urgency_score), trạng thái, Tactic Profile tóm tắt.
 */

export default function AnalystQueuePage() {
  return (
    <div className="max-w-6xl mx-auto px-6 py-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">Hàng đợi Ca lừa đảo</h1>
          <p className="text-sm text-slate-500">Danh sách các ca đang chờ phân tích và đối soát liên kết</p>
        </div>
        <Link href="/analyst/audit" className="text-sm text-primary hover:underline">
          Xem Nhật ký Kiểm toán (Audit)
        </Link>
      </div>

      <div className="bg-white border rounded-lg overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b text-xs uppercase text-slate-500 font-semibold">
            <tr>
              <th className="px-4 py-3">Mã ca</th>
              <th className="px-4 py-3">Ưu tiên</th>
              <th className="px-4 py-3">Chiến dịch / Kịch bản</th>
              <th className="px-4 py-3">Số tiền</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y text-slate-700">
            <tr>
              <td className="px-4 py-3 font-mono font-medium">#c0000001</td>
              <td className="px-4 py-3"><span className="text-rose-600 font-bold">8.5 / 10</span></td>
              <td className="px-4 py-3">Giả công an đe dọa rửa tiền</td>
              <td className="px-4 py-3 font-mono">50,000,000 đ</td>
              <td className="px-4 py-3"><span className="bg-green-100 text-green-800 text-xs px-2 py-0.5 rounded">Sẵn sàng</span></td>
              <td className="px-4 py-3">
                <Link href="/analyst/cases/c0000000-0000-0000-0000-000000000001" className="text-primary hover:underline font-medium">
                  Xem chi tiết
                </Link>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
