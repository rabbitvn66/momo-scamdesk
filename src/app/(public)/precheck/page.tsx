import { PrecheckClient } from "@/components/precheck/PrecheckClient";

export default function PrecheckPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-6 md:py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-plum-900 md:text-3xl">
          Mô phỏng kiểm tra trước chuyển tiền
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-ink-600">
          Nhập thông tin giao dịch mô phỏng để xem cảnh báo rủi ro dựa trên quy tắc và dữ liệu đã
          được chuyên viên xác nhận.
        </p>
      </header>
      <PrecheckClient />
    </div>
  );
}
