import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import { Menu } from "lucide-react";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  fallback: ["system-ui", "sans-serif"],
  adjustFontFallback: false,
  display: "swap",
});

const siteLinks = [
  { href: "/", label: "Trang chủ" },
  { href: "/report", label: "Báo cáo" },
  { href: "/precheck", label: "Mô phỏng chuyển tiền" },
  { href: "/alerts", label: "Cảnh báo lừa đảo" },
  { href: "/analyst", label: "Analyst Workspace" },
  { href: "/practice", label: "Luyện tập (P1)" },
];

const focusClass =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function SiteNav({ className }: { className: string }) {
  return (
    <nav className={className}>
      {siteLinks.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          className={`flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium text-ink-600 hover:bg-primary-50 hover:text-primary ${focusClass}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

export const metadata: Metadata = {
  title: "ScamDesk - AI Workspace Phòng Chống Lừa Đảo Số",
  description:
    "Không gian làm việc AI hỗ trợ đội Risk & CSKH liên kết thủ đoạn và điều phối xử lý lừa đảo số",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body
        className={`${beVietnamPro.className} flex min-h-screen flex-col bg-bg text-[15px] leading-6 text-ink-900 antialiased`}
      >
        <SyntheticBanner />
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 md:px-6">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-lg font-bold tracking-tight text-primary">ScamDesk</span>
              <span className="inline-flex h-6 items-center rounded-full bg-primary-100 px-2 text-xs font-semibold text-plum-900">
                MoMo Hackathon
              </span>
            </div>
            <SiteNav className="hidden items-center gap-1 md:flex" />
            <details className="relative shrink-0 md:hidden">
              <summary
                aria-label="Menu điều hướng"
                className={`flex size-11 cursor-pointer list-none items-center justify-center rounded-lg text-primary hover:bg-primary-50 [&::-webkit-details-marker]:hidden ${focusClass}`}
              >
                <Menu aria-hidden="true" className="size-5" />
              </summary>
              <SiteNav className="absolute right-0 top-full z-10 mt-2 grid w-max gap-1 rounded-xl border border-line bg-surface p-2" />
            </details>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-surface px-4 py-5 text-center text-[13px] leading-5 text-ink-600 md:px-6">
          ScamDesk © 2026. Cuộc thi MoMo &ldquo;Imagine the Future Workspace&rdquo;. Dữ liệu 100%
          synthetic.
        </footer>
      </body>
    </html>
  );
}
