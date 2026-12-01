"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogoutButton({
  redirectTo,
  className,
}: {
  redirectTo: string;
  className?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push(redirectTo);
      router.refresh();
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      disabled={loading}
      onClick={handleLogout}
      className={
        className ??
        "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink-600 hover:bg-primary-50 hover:text-primary"
      }
    >
      {loading ? "Đang thoát..." : "Đăng xuất"}
    </button>
  );
}
