import React from "react";

/**
 * @file page.tsx
 * @description Form tiếp nhận báo cáo lừa đảo từ người dùng / CSKH (F1, F3, W9).
 * Hỗ trợ nhập văn bản hoặc kéo thả ảnh (nén client-side trước khi upload).
 */

export default function ReportPage() {
  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      <h1 className="text-2xl font-bold mb-2">Tiếp nhận thông tin lừa đảo</h1>
      <p className="text-sm text-slate-600 mb-6">
        Vui lòng cung cấp nội dung tin nhắn, cuộc gọi hoặc hình ảnh biên lai. Hệ thống AI sẽ tự động trích xuất các dữ kiện quan trọng.
      </p>

      <form className="space-y-6 bg-white p-6 rounded-lg border">
        <div>
          <label className="block text-sm font-medium mb-1">Mô tả vụ việc hoặc dán nội dung chat</label>
          <textarea
            rows={5}
            className="w-full p-2.5 border rounded-md text-sm"
            placeholder="Ví dụ: Đối tượng tự xưng công an gọi điện yêu cầu chuyển 50,000,000 VND vào tài khoản DEMO-ACC-0012..."
          />
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Hình ảnh đính kèm (Biên lai / Đoạn chat)</label>
          <div className="border-2 border-dashed rounded-lg p-6 text-center hover:bg-slate-50 cursor-pointer">
            <p className="text-xs text-slate-500">Kéo thả ảnh mẫu synthetic hoặc click để chọn tệp</p>
          </div>
        </div>

        <button
          type="button"
          className="w-full py-2.5 bg-primary text-white rounded font-medium hover:bg-blue-600 text-sm"
        >
          Gửi thông tin để AI phân tích
        </button>
      </form>
    </div>
  );
}
