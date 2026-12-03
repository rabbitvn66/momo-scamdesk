import { listSecurityDrillRuns } from "@/lib/db/queries/securityDrills";
import { SecurityDrillRunsClient } from "@/components/admin/SecurityDrillRunsClient";

export const dynamic = "force-dynamic";
export default async function SecurityDrillsPage() {
  let items: Awaited<ReturnType<typeof listSecurityDrillRuns>> = [];
  let ready = true;
  try { items = await listSecurityDrillRuns(); } catch { ready = false; }
  return <main className="space-y-5">
    <h1 className="text-2xl font-bold">Đợt diễn tập nhân viên</h1>
    <p className="text-sm text-ink-600">Tạo đợt diễn tập đa loại hoặc chỉ hỗ trợ CNTT. Phân tích từng tình huống được lưu trên máy chủ; đáp án chỉ hiện sau khi cả đợt kết thúc.</p>
    <SecurityDrillRunsClient initialItems={items} ready={ready} />
  </main>;
}
