import type { Metadata } from "next";
import "./globals.css";
import Link from "next/link";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";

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
      <body className="antialiased min-h-screen bg-slate-50 text-slate-900 flex flex-col">
        <SyntheticBanner />
        <header className="border-b bg-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="font-bold text-lg text-primary tracking-tight">ScamDesk</span>
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
              MoMo Hackathon
            </span>
          </div>
          <nav className="flex space-x-4 text-sm font-medium">
            <Link href="/report" className="hover:text-primary">
              Báo cáo
            </Link>
            <Link href="/analyst" className="hover:text-primary">
              Analyst Workspace
            </Link>
            <Link href="/practice" className="hover:text-primary text-slate-500">
              Luyện tập (P1)
            </Link>
          </nav>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t bg-white px-6 py-4 text-center text-xs text-slate-500">
          ScamDesk © 2026. Cuộc thi MoMo &ldquo;Imagine the Future Workspace&rdquo;. Dữ liệu 100%
          synthetic.
        </footer>
      </body>
    </html>
  );
}