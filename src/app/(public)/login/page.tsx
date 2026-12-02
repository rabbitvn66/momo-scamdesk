"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { z } from "zod";
import { redirectForRole } from "@/lib/auth/redirect";
import { useResultFocus } from "@/lib/client/use-result-focus";
import { primaryButton } from "@/components/ui/button-styles";
import { Eye, EyeOff } from "lucide-react";
import { MoriLogo } from "@/components/brand/MoriLogo";
import { NightScene } from "@/components/brand/NightScene";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromUrl = searchParams.get("from");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const focusResult = useResultFocus(error);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, ...(fromUrl && fromUrl.length <= 200 ? { from: fromUrl } : {}) }),
      });

      const data: unknown = await res.json();
      if (!res.ok) {
        const errorResult = z.object({ error: z.object({ message: z.string() }) }).safeParse(data);
        setError(res.status === 429 ? "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau." : errorResult.success ? errorResult.data.error.message : "Đăng nhập thất bại. Vui lòng thử lại.");
        setLoading(false);
        return;
      }
      const result = z.object({
        role: z.enum(["user", "analyst", "admin"]),
        redirectTo: z.string(),
      }).safeParse(data);
      if (!result.success) throw new Error("invalid_response");
      router.push(redirectForRole(result.data.role, result.data.redirectTo));
      router.refresh();
    } catch {
      setError("Lỗi kết nối máy chủ. Vui lòng thử lại.");
      setLoading(false);
    }
  }

  return (
    <div className="mori-light-card w-full max-w-[400px] rounded-2xl border border-line bg-surface p-6 text-ink-900 sm:p-8">
      <h1 className="text-[28px] font-bold leading-9 tracking-tight text-plum-900">Đăng nhập</h1>
      <p className="mb-7 mt-2 text-sm leading-6 text-ink-600">Sử dụng tài khoản đã được cấp để tiếp tục.</p>
      <form onSubmit={handleSubmit} className="space-y-5" aria-busy={loading}>
        <div>
          <label htmlFor="login-email" className="mb-2 block text-[13px] font-semibold">Email</label>
          <input id="login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="ten@mori.example" autoComplete="username" disabled={loading}
            className="block h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm focus:border-primary"/>
        </div>
        <div>
          <label htmlFor="login-password" className="mb-2 block text-[13px] font-semibold">Mật khẩu</label>
          <div className="relative">
            <input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password"
              required value={password} onChange={(e) => setPassword(e.target.value)} disabled={loading}
              className="block h-12 w-full rounded-xl border border-line bg-surface pl-3 pr-12 text-sm focus:border-primary"/>
            <button type="button" aria-label={showPassword ? "Ẩn nội dung mật khẩu" : "Hiện nội dung mật khẩu"} aria-pressed={showPassword}
              onClick={() => setShowPassword((value) => !value)} disabled={loading}
              className="absolute right-1 top-0.5 flex size-11 items-center justify-center rounded-lg text-ink-600 hover:bg-primary-50 hover:text-primary">
              {showPassword ? <EyeOff aria-hidden="true" className="size-5"/> : <Eye aria-hidden="true" className="size-5"/>}
            </button>
          </div>
        </div>
        {error && <div ref={focusResult} tabIndex={-1} role="alert" className="rounded-xl border border-danger bg-danger-bg px-3 py-3 text-sm text-danger">{error}</div>}
        <button type="submit" disabled={loading} className={`${primaryButton} w-full`}>{loading ? "Đang đăng nhập…" : "Đăng nhập"}</button>
      </form>
      <Link href="/report" className="mt-5 inline-flex min-h-11 w-full items-center justify-center text-center text-sm font-semibold text-primary underline-offset-4 hover:underline">Gửi báo cáo không cần đăng nhập</Link>
    </div>
  );
}

export default function LoginPage() {
  return (
    <section className="mori-login">
      <div className="mori-login-grid">
        <div className="mori-login-intro mori-dark relative isolate min-w-0 overflow-hidden text-white">
          <NightScene/>
          <div className="mori-login-copy relative z-10 mx-auto w-full max-w-[580px]">
            <Link href="/" className="inline-flex w-fit rounded-lg text-[38px] leading-none text-primary-50"><MoriLogo /></Link>
            <div className="mt-9 hidden md:block"><span className="rounded-full border border-primary-100/40 px-3 py-1.5 text-xs font-medium text-primary-50">MoMo Hackathon</span></div>
            <p className="mt-4 max-w-xl text-[22px] font-medium leading-[1.35] tracking-tight text-primary-50 md:mt-7 md:text-[clamp(2rem,3.3vw,3.8rem)] md:leading-[1.18]">Lần theo dấu vết, nối các ca lẻ thành một chiến dịch.</p>
            <p className="mt-5 hidden max-w-md text-sm leading-7 text-primary-50 md:block">Khi những lời kể riêng lẻ được đặt cạnh nhau, dấu hiệu lặp lại dần trở nên rõ hơn.</p>
            <ol className="mt-8 hidden max-w-md divide-y divide-primary-100/20 md:block">
              {[
                ["01", "Một manh mối", "Giữ lại lời kể và những chi tiết quan trọng."],
                ["02", "Những dấu vết gặp nhau", "Nhìn ra điểm chung giữa các câu chuyện."],
                ["03", "Cân nhắc bằng chứng", "Đề xuất cần được kiểm tra trước khi xác nhận."],
              ].map(([number,title,description]) => <li key={number} className="flex gap-4 py-4">
                <span className="shrink-0 text-sm font-bold tabular-nums text-primary-100">{number}</span>
                <div><p className="text-sm font-semibold text-white">{title}</p><p className="mt-1 text-xs leading-6 text-primary-50">{description}</p></div>
              </li>)}
            </ol>
          </div>
        </div>
        <div className="mori-login-card flex min-w-0 items-center justify-center bg-primary-50">
          <Suspense fallback={<div className="mori-light-card rounded-2xl bg-surface p-6 text-ink-600">Đang tải…</div>}><LoginForm /></Suspense>
        </div>
      </div>
    </section>
  );
}
