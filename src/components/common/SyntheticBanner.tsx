/** Explicit demo disclosure. The blind practice route never renders this component. */
export function SyntheticBanner() {
  return <div className="flex flex-wrap items-center justify-center gap-2 bg-warning-bg px-4 py-2 text-center text-xs leading-5 text-warning">
    <span className="shrink-0 rounded-full border border-warning px-2.5 py-0.5 font-bold">100% dữ liệu giả lập</span>
    <span>Môi trường thử nghiệm AI. Thông tin cá nhân, tài khoản, số điện thoại và đường dẫn đều là giả lập (DEMO / .example).</span>
  </div>;
}
