import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { getAuditEventsPage } from "@/lib/db/queries/audit";
import { colorTransition, controlFocus, primaryButton } from "@/components/ui/button-styles";
import {
  AUDIT_ACTOR_LABELS,
  AUDIT_ACTION_LABELS,
  auditPageHref,
  auditDetailSummary,
  formatAuditTime,
  parseAuditFilters,
  type AuditSearchParams,
} from "@/components/analyst/AuditModel";
import { auditTargetReference, isUuid, shortReference } from "@/lib/analyst/references";

export const dynamic = "force-dynamic";
const actorColors = {
  ai: "bg-primary-100 text-plum-900",
  analyst: "bg-bg text-info",
  reporter: "bg-warning-bg text-warning",
  system: "bg-line text-ink-600",
};
const filterClass = `mt-1 block h-12 w-full rounded-xl border border-line bg-surface px-3 text-sm text-ink-900 placeholder:text-ink-600 ${colorTransition} ${controlFocus}`;
const auditLink = `inline-flex min-h-11 items-center rounded-sm text-sm font-semibold text-primary underline underline-offset-2 hover:text-primary-700 ${colorTransition} ${controlFocus}`;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<AuditSearchParams>;
}) {
  const session = await getSession();
  if (session.role !== "analyst") redirect("/login");
  const filters = parseAuditFilters(await searchParams);
  let data: Awaited<ReturnType<typeof getAuditEventsPage>> | null = null;
  try {
    data = await getAuditEventsPage(filters);
  } catch {
    /* Không lộ thông tin kết nối. */
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 md:px-6 md:py-8" data-testid="audit-page">
      <Link href="/analyst" className={auditLink}>
        Quay lại hàng đợi
      </Link>
      <h1 className="text-3xl font-bold text-plum-900">Nhật ký kiểm toán</h1>
      <p className="text-sm text-ink-600">
        Mới nhất trước · 50 dòng mỗi trang · Giờ Việt Nam. Chỉ hiển thị thông tin thao tác; nội dung người dùng được ẩn.
      </p>
      <form method="get" className="grid items-end gap-3 rounded-2xl border border-line bg-surface p-4 md:grid-cols-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_auto_auto]">
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Mã hồ sơ / sự kiện / đối tượng
          <input
            type="search"
            name="target_id"
            defaultValue={filters.target_id ?? ""}
            placeholder="HS-…, NK-… hoặc UUID"
            className={filterClass}
          />
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Người thực hiện
          <select
            name="actor"
            defaultValue={filters.actor ?? ""}
            className={filterClass}
          >
            <option value="">Tất cả</option>
            {Object.entries(AUDIT_ACTOR_LABELS).map(([actor, label]) => (
              <option key={actor} value={actor}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Hành động
          <select
            name="action"
            defaultValue={filters.action ?? ""}
            className={filterClass}
          >
            <option value="">Tất cả</option>
            {Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Từ ngày
          <input type="date" name="from" defaultValue={filters.from ?? ""} className={filterClass} />
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Đến ngày
          <input type="date" name="to" defaultValue={filters.to ?? ""} className={filterClass} />
        </label>
        <button className={primaryButton}>Lọc</button>
        <Link href="/analyst/audit" className={`${auditLink} justify-self-start md:self-center`}>
          Xóa bộ lọc
        </Link>
      </form>
      {!data ? (
        <p role="alert" data-testid="audit-error" className="rounded-xl border-l-4 border-danger bg-danger-bg p-4 text-danger">
          Không thể tải nhật ký. Vui lòng thử lại sau.
        </p>
      ) : (
        <>
          <div role="region" aria-label="Bảng nhật ký kiểm toán" tabIndex={0} className={`overflow-x-auto rounded-2xl border border-line bg-surface ${controlFocus}`}>
            <table className="w-full min-w-[42rem] text-left text-sm" data-testid="audit-table">
              <thead className="border-b border-line bg-primary-50 text-xs uppercase text-ink-600">
                <tr>
                  {[
                    "Thời gian",
                    "Người thực hiện",
                    "Hành động",
                    "Đối tượng",
                    "Thông tin thao tác",
                  ].map((label) => (
                    <th key={label} scope="col" className="px-3 py-2">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.events.map((event) => (
                  <tr key={event.id} className={`align-top hover:bg-bg ${colorTransition}`}>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                      <time dateTime={event.created_at.toISOString()}>
                        {formatAuditTime(event.created_at)}
                      </time>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex min-h-6 items-center rounded-full px-2 py-1 text-xs font-semibold ${actorColors[event.actor]}`}
                      >
                        {AUDIT_ACTOR_LABELS[event.actor]}
                      </span>
                    </td>
                    <td className="min-w-28 break-words px-3 py-2">{AUDIT_ACTION_LABELS[event.action] ?? "Cập nhật hệ thống"}</td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {event.target_type === "case" ? "Hồ sơ" : event.target_type === "owner_action_package" ? "Gói đề nghị" : "Hoạt động"} · {event.target_type === "case" && isUuid(event.target_id) ? <Link href={`/analyst/cases/${event.target_id}`} className={auditLink}>{auditTargetReference(event.target_type, event.target_id)}</Link> : auditTargetReference(event.target_type, event.target_id)}
                      <p className="mt-1 text-xs text-ink-600">Sự kiện {shortReference("NK", event.id)}</p>
                    </td>
                    <td className="min-w-56 px-3 py-2">
                      <p className="max-w-sm break-words text-xs text-ink-600">{auditDetailSummary(event.detail)}</p>
                    </td>
                  </tr>
                ))}
                {!data.events.length && (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-ink-600">
                      Không có sự kiện phù hợp.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <nav aria-label="Phân trang nhật ký" className="flex flex-wrap items-center gap-4 text-sm text-ink-600">
            {filters.page > 1 && (
              <Link
                href={auditPageHref(filters, filters.page - 1)}
                className={auditLink}
              >
                Trang trước
              </Link>
            )}
            <span>Trang {filters.page}</span>
            {data.hasNext && (
              <Link
                href={auditPageHref(filters, filters.page + 1)}
                className={auditLink}
              >
                Trang tiếp
              </Link>
            )}
          </nav>
        </>
      )}
    </div>
  );
}
