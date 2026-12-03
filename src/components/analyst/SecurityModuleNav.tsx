"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/analyst/security", label: "Cảnh báo tự động" },
  { href: "/analyst/security/reports", label: "Ghi nhận thủ công" },
];

export function SecurityModuleNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Điều hướng an ninh hệ thống" className="flex flex-wrap gap-2 rounded-xl border border-line bg-surface p-2">
      {tabs.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
          className={`flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold ${pathname === href ? "bg-primary-100 text-plum-900" : "text-ink-600 hover:bg-primary-50 hover:text-primary"}`}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
