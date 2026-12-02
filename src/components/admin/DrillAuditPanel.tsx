"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { z } from "zod";
import { drillAuditLabels, drillReference, formatDrillTime } from "@/lib/admin/drill-view";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { secondaryButton } from "@/components/ui/button-styles";

const AuditPageSchema = z.object({
  events: z.array(z.object({ id: z.string().uuid(), action: z.string(), created_at: z.string(), assignment_id: z.string().uuid().nullable() })),
  hasNext: z.boolean(),
});

export function DrillAuditPanel({ initialAssignmentId = "" }: { initialAssignmentId?: string }) {
  const [query, setQuery] = useState(initialAssignmentId);
  const [assignmentId, setAssignmentId] = useState(initialAssignmentId);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<z.infer<typeof AuditPageSchema> | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setData(null);
    const params = new URLSearchParams({ page: String(page) });
    if (assignmentId) params.set("assignmentId", assignmentId);
    async function load() {
      try {
        const response = await fetchClient(`/api/admin/drills/audit?${params}`, { cache: "no-store", signal: controller.signal });
        const next = await readClientJson(response, AuditPageSchema);
        if (!controller.signal.aborted) setData(next);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Không tải được nhật ký.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [page, assignmentId, retry]);

  return (
    <section className="space-y-4" aria-busy={loading}>
      <form className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4" onSubmit={event => {
        event.preventDefault(); setPage(1); setAssignmentId(query.trim()); setRetry(value => value + 1);
      }}>
        <label className="min-w-0 flex-1 text-sm font-medium">UUID đợt diễn tập
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Mã đầy đủ của đợt" className="mt-1 block min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
        </label>
        <button className={secondaryButton} type="submit">Tìm nhật ký</button>
        <button className={secondaryButton} type="button" onClick={() => { setQuery(""); setAssignmentId(""); setPage(1); setRetry(value => value + 1); }}>Xóa lọc</button>
      </form>
      {loading && <p role="status">Đang tải nhật ký...</p>}
      {error && <div className="space-y-2 rounded-xl bg-danger-bg p-4"><p role="alert" className="text-danger">{error}</p><button type="button" className={secondaryButton} onClick={() => setRetry(value => value + 1)}>Thử lại</button></div>}
      {data && data.events.length === 0 && <p className="rounded-xl border border-line bg-surface p-4 text-ink-600">Không có sự kiện phù hợp.</p>}
      {data && data.events.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl border border-line bg-surface px-4">
          {data.events.map(event => (
            <li className="flex flex-wrap items-start justify-between gap-3 py-4" key={event.id}>
              <div className="min-w-0">
                <p className="font-semibold text-plum-900">{drillAuditLabels[event.action] ?? "Cập nhật chương trình"}</p>
                <p className="mt-1 text-xs text-ink-600">{formatDrillTime(event.created_at)}</p>
                <p className="mt-1 break-all text-xs text-ink-600">Sự kiện: {event.id}</p>
              </div>
              {event.assignment_id && <Link href={`/admin/drills/${event.assignment_id}`} className="break-all text-sm font-semibold text-primary underline" title={event.assignment_id}>{drillReference(event.assignment_id)}</Link>}
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={secondaryButton} disabled={loading || page === 1} onClick={() => setPage(value => value - 1)}>Trang trước</button>
        <span className="text-sm text-ink-600">Trang {page}</span>
        <button type="button" className={secondaryButton} disabled={loading || !data?.hasNext} onClick={() => setPage(value => value + 1)}>Trang sau</button>
      </div>
    </section>
  );
}
