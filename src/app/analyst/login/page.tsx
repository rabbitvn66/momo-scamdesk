import React from "react";

/**
 * @file page.tsx
 * @description Trang đăng nhập tài khoản Analyst Demo (W3).
 */

export default function AnalystLoginPage() {
  return (
    <div className="max-w-sm mx-auto px-6 py-12">
      <h1 className="text-2xl font-bold mb-4 text-center">Đăng nhập Analyst</h1>
      <form className="space-y-4 bg-white p-6 rounded-lg border">
        <div>
          <label className="block text-sm font-medium mb-1">Mật khẩu Demo</label>
          <input
            type="password"
            className="w-full p-2 border rounded text-sm"
            placeholder="Nhập mật khẩu demo..."
          />
        </div>
        <button
          type="button"
          className="w-full py-2 bg-slate-900 text-white rounded text-sm font-medium"
        >
          Đăng nhập
        </button>
      </form>
    </div>
  );
}
