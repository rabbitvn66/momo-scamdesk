"use client";

import { useResultFocus } from "@/lib/client/use-result-focus";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { sanitizeRedirectPath } from "@/lib/auth/redirect";

/**
 * @file page.tsx
 * @description Trang đăng nhập tài khoản Analyst Demo (W3).
 */

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromUrl = sanitizeRedirectPath(searchParams.get("from"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const focusResult = useResultFocus(errorMsg);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error?.message || "Đăng nhập thất bại");
        setLoading(false);
        return;
      }

      // Đăng nhập thành công -> chuyển về trang analyst
      router.push(sanitizeRedirectPath(fromUrl));
      router.refresh();
    } catch {
      setErrorMsg("Không thể kết nối đến máy chủ. Vui lòng thử lại sau.");
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[400px] rounded-2xl border border-line bg-surface p-6 shadow-sm md:p-8">
      <div className="mb-5 text-center">
        <h1 className="text-2xl font-bold leading-8 text-plum-900">Đăng nhập nhân viên</h1>
        <p className="mt-1 text-sm text-ink-600">Khu vực dành cho nhân viên vận hành</p>
        <p className="mt-1 text-xs text-ink-600">
          <a href="/login" className="text-primary underline underline-offset-2">
            Bạn là người dùng? Đăng nhập tại đây
          </a>
        </p>
      </div>

      <p className="mb-5 rounded-xl border border-primary-100 bg-primary-50 p-3 text-sm text-plum-900">
        <span className="block font-semibold">Tài khoản demo:</span>
        <span className="block break-words font-mono text-xs sm:text-sm">analyst@scamdesk.example</span>
      </p>

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">
            Email công vụ (Demo)
          </span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="block h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm placeholder:text-ink-600 transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary-100 disabled:cursor-not-allowed disabled:bg-bg motion-reduce:transition-none"
            placeholder="analyst@scamdesk.example"
            disabled={loading}
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">
            Mật khẩu
          </span>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="block h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm placeholder:text-ink-600 transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary-100 disabled:cursor-not-allowed disabled:bg-bg motion-reduce:transition-none"
            placeholder="••••••••"
            disabled={loading}
          />
        </label>

        {errorMsg && (
          <div ref={focusResult} tabIndex={-1} role="alert" className="flex items-start gap-2 rounded-xl border-l-4 border-danger bg-danger-bg p-3 text-sm text-danger">
            <span aria-hidden="true" className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-current text-xs font-bold">!</span>
            <span className="min-w-0 break-words">{errorMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex min-h-12 w-full items-center justify-center rounded-full bg-primary px-4 py-2 text-center text-sm font-semibold text-white transition-colors duration-150 hover:bg-primary-700 focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary focus-visible:ring-[3px] focus-visible:ring-primary-100 disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-600 disabled:hover:bg-line motion-reduce:transition-none"
        >
          {loading ? "Đang xác thực..." : "Đăng nhập vào Workspace"}
        </button>
      </form>
    </div>
  );
}

export default function AnalystLoginPage() {
  return (
    <div className="grid min-h-[calc(100svh-14rem)] place-items-center px-4 py-8 md:min-h-[calc(100svh-10rem)]">
      <Suspense fallback={<div role="status" className="p-8 text-center text-ink-600">Đang tải biểu mẫu...</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
