"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  sanitizeRedirectPath,
  USER_REDIRECT_PREFIXES,
} from "@/lib/auth/redirect";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

function UserLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromUrl = sanitizeRedirectPath(searchParams.get("from"), {
    allowedPrefixes: USER_REDIRECT_PREFIXES,
    defaultPath: "/me",
  });

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/user/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? "Đăng nhập thất bại. Vui lòng thử lại.");
        setLoading(false);
        return;
      }

      router.push(
        sanitizeRedirectPath(fromUrl, {
          allowedPrefixes: USER_REDIRECT_PREFIXES,
          defaultPath: "/me",
        })
      );
      router.refresh();
    } catch {
      setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-[400px] rounded-2xl border border-line bg-surface p-6 shadow-sm md:p-8">
      <div className="mb-5 text-center">
        <h1 className="text-2xl font-bold leading-8 text-plum-900">Đăng nhập người dùng</h1>
        <p className="mt-1 text-sm text-ink-600">
          Tài khoản demo cố định dùng để trải nghiệm hồ sơ mô phỏng
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Email (Demo)</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="user@demo.example"
            disabled={loading}
            className="block h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm focus:border-primary focus:outline-none"
          />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[13px] font-semibold">Mật khẩu</span>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            className="block h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm focus:border-primary focus:outline-none"
          />
        </label>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {error}
          </div>
        )}

        <button type="submit" disabled={loading} className={`${primaryButton} w-full`}>
          {loading ? "Đang đăng nhập..." : "Đăng nhập"}
        </button>

        <Link href="/report" className={`${secondaryButton} w-full text-center`}>
          Tiếp tục với tư cách khách
        </Link>
      </form>
    </div>
  );
}

export default function UserLoginPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <Suspense fallback={<div className="text-sm text-ink-600">Đang tải...</div>}>
        <UserLoginForm />
      </Suspense>
    </div>
  );
}
