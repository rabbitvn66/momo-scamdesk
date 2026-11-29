import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getAuditEventsPage } from "@/lib/db/queries/audit";
import {
  AUDIT_ACTOR_LABELS,
  auditPageHref,
  formatAuditDetail,
  formatAuditTime,
  parseAuditFilters,
  type AuditSearchParams,
} from "@/components/analyst/AuditModel";

export const dynamic = "force-dynamic";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<AuditSearchParams>;
}) {
  const session = await getSession();
  if (session.role !== "analyst") redirect("/analyst/login");
  const filters = parseAuditFilters(await searchParams);
  let data: Awaited<ReturnType<typeof getAuditEventsPage>> | null = null;
  try {
    data = await getAuditEventsPage(filters);
  } catch {
    /* Không lộ thông tin kết nối. */
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-8" data-testid="audit-page">
      <Link href="/analyst" className="text-blue-700 underline">
        Quay lại hàng đợi
      </Link>
      <h1 className="text-2xl font-bold">Nhật ký kiểm toán</h1>
      <p className="text-sm text-slate-600">
        Mới nhất trước · 50 dòng mỗi trang · Giờ Việt Nam. Nội dung người dùng được ẩn; văn bản dài
        được cắt và ẩn.
      </p>
      <form method="get" className="flex flex-wrap items-end gap-4">
        <label>
          Người thực hiện
          <select
            name="actor"
            defaultValue={filters.actor ?? ""}
            className="block rounded border p-2"
          >
            <option value="">Tất cả</option>
            {Object.entries(AUDIT_ACTOR_LABELS).map(([actor, label]) => (
              <option key={actor} value={actor}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Hành động
          <input
            name="action"
            defaultValue={filters.action ?? ""}
            maxLength={100}
            placeholder="Ví dụ: create_package"
            className="block rounded border p-2"
          />
        </label>
        <button className="rounded bg-blue-700 px-4 py-2 text-white">Lọc</button>
        <Link href="/analyst/audit" className="py-2 text-blue-700 underline">
          Xóa bộ lọc
        </Link>
      </form>
      {!data ? (
        <p role="alert" data-testid="audit-error">
          Không thể tải nhật ký. Vui lòng thử lại sau.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto rounded border bg-white">
            <table className="w-full text-left text-sm" data-testid="audit-table">
              <thead className="bg-slate-100">
                <tr>
                  {[
                    "Thời gian",
                    "Người thực hiện",
                    "Hành động",
                    "Đối tượng",
                    "Chi tiết (JSON rút gọn)",
                  ].map((label) => (
                    <th key={label} scope="col" className="p-3">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.events.map((event) => (
                  <tr key={event.id} className="border-t align-top">
                    <td className="whitespace-nowrap p-3">
                      <time dateTime={event.created_at.toISOString()}>
                        {formatAuditTime(event.created_at)}
                      </time>
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded px-2 py-1 ${{ ai: "bg-violet-100 text-violet-900", analyst: "bg-blue-100 text-blue-900", reporter: "bg-amber-100 text-amber-900", system: "bg-slate-100 text-slate-900" }[event.actor]}`}
                      >
                        {AUDIT_ACTOR_LABELS[event.actor]}
                      </span>
                    </td>
                    <td className="break-all p-3">{event.action.slice(0, 100)}</td>
                    <td className="p-3">
                      {event.target_type.slice(0, 60)} · {event.target_id.slice(0, 8)}
                      {event.target_id.length > 8 ? "…" : ""}
                    </td>
                    <td className="p-3">
                      <pre className="max-w-sm whitespace-pre-wrap break-all">
                        {formatAuditDetail(event.detail)}
                      </pre>
                    </td>
                  </tr>
                ))}
                {!data.events.length && (
                  <tr>
                    <td colSpan={5} className="p-6 text-center">
                      Không có sự kiện phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <nav aria-label="Phân trang nhật ký" className="flex gap-4">
            {filters.page > 1 && (
              <Link
                href={auditPageHref(filters, filters.page - 1)}
                className="text-blue-700 underline"
              >
                Trang trước
              </Link>
            )}
            <span>Trang {filters.page}</span>
            {data.hasNext && (
              <Link
                href={auditPageHref(filters, filters.page + 1)}
                className="text-blue-700 underline"
              >
                Trang tiếp
              </Link>
            )}
          </nav>
        </>
      )}
    </main>
  );
}
