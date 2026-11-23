import React from "react";

/**
 * @file page.tsx
 * @description Màn hình chi tiết ca xử lý của Analyst (W10, W11).
 * Gồm 4 phần:
 * 1. Tactic Profile & Hồ sơ trích xuất
 * 2. Bằng chứng tham chiếu (Evidence List)
 * 3. Ứng viên liên kết (Link Candidates) & Quyết định (confirm/reject/remove)
 * 4. Soạn thảo gói đề nghị xử lý (Owner Action Package)
 */

export default async function CaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      <div className="border-b pb-4 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Hồ sơ Ca #{id.slice(0, 8)}</h1>
          <p className="text-xs text-slate-500 font-mono">ID: {id}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-lg border">
          <h2 className="text-lg font-bold mb-4">Tactic Profile (Thủ đoạn)</h2>
          <p className="text-sm text-slate-500">Thông tin thủ đoạn có cấu trúc được trích xuất bằng AI.</p>
        </div>

        <div className="bg-white p-6 rounded-lg border">
          <h2 className="text-lg font-bold mb-4">Ứng viên Liên kết Chiến thuật</h2>
          <p className="text-sm text-slate-500">Các ca có dấu hiệu cùng chiến dịch theo thuật toán matching.</p>
        </div>
      </div>
    </div>
  );
}
