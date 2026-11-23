import Link from "next/link";

/**
 * @file page.tsx
 * @description Trang chủ ScamDesk: Giới thiệu giải pháp + 3 lối vào chính
 * 1. Báo cáo lừa đảo (Public form F1/F3)
 * 2. Analyst Workspace (Hàng đợi, Tactic Profile, Matching, Action Package)
 * 3. Phòng luyện tập AI (P1: Practice-lite)
 */

export default function HomePage() {
  return (
    <div className="max-w-5xl mx-auto px-6 py-12">
      <div className="text-center space-y-4 mb-12">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
          AI Workspace Phòng Chống Lừa Đảo Số
        </h1>
        <p className="text-lg text-slate-600 max-w-2xl mx-auto">
          Biến các báo cáo lừa đảo rời rạc thành hồ sơ Tactic Profile có cấu trúc, tự động liên kết chiến thuật
          xuyên ca và soạn thảo gói đề nghị xử lý có người duyệt.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-6 bg-white rounded-lg border shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold mb-2">1. Gửi Báo Cáo Lừa Đảo</h3>
            <p className="text-sm text-slate-500 mb-4">
              Dành cho nạn nhân hoặc CSKH tiếp nhận. Tải lên ảnh chụp chat/biên lai hoặc văn bản mô tả. AI trích xuất tự động.
            </p>
          </div>
          <Link href="/report" className="w-full text-center py-2 px-4 bg-primary text-white rounded font-medium hover:bg-blue-600">
            Gửi báo cáo
          </Link>
        </div>

        <div className="p-6 bg-white rounded-lg border shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-lg font-bold mb-2">2. Analyst Workspace</h3>
            <p className="text-sm text-slate-500 mb-4">
              Dành cho chuyên viên phòng chống gian lận (Risk & Fraud). Quản lý hàng đợi, xem Tactic Profile, đối soát liên kết và duyệt Action Package.
            </p>
          </div>
          <Link href="/analyst" className="w-full text-center py-2 px-4 bg-slate-900 text-white rounded font-medium hover:bg-slate-800">
            Vào Workspace
          </Link>
        </div>

        <div className="p-6 bg-white rounded-lg border shadow-sm flex flex-col justify-between">
          <div>
            <span className="text-xs font-semibold px-2 py-0.5 bg-slate-100 rounded text-slate-600 mb-2 inline-block">Tính năng P1</span>
            <h3 className="text-lg font-bold mb-2">3. Chế Độ Luyện Tập</h3>
            <p className="text-sm text-slate-500 mb-4">
              Tương tác với AI đóng vai kẻ lừa trong môi trường giả lập an toàn để nâng cao nhận thức và nhận diện dấu hiệu.
            </p>
          </div>
          <Link href="/practice" className="w-full text-center py-2 px-4 bg-slate-100 text-slate-700 rounded font-medium hover:bg-slate-200">
            Thử luyện tập
          </Link>
        </div>
      </div>
    </div>
  );
}
