import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { SiteChrome } from "@/components/common/SiteChrome";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  fallback: ["system-ui", "sans-serif"],
  adjustFontFallback: false,
  display: "swap",
});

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
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}
