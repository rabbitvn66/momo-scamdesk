"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminAssignmentSchema } from "@/lib/sim/training-schema";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { drillReference, drillStatusLabels, formatDrillTime, type AdminAssignment } from "@/lib/admin/drill-view";
import { secondaryButton } from "@/components/ui/button-styles";
import { DrillResultContent } from "./DrillAssignmentCard";

export function DrillDetailPanel({ id }: { id: string }) {
  const [item, setItem] = useState<AdminAssignment | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setItem(null);
    async function load() {
      try {
        const res = await fetchClient(`/api/admin/drills/${encodeURIComponent(id)}`, { cache: "no-store", signal: controller.signal });
        const next = await readClientJson(res, AdminAssignmentSchema);
        if (!controller.signal.aborted) setItem(next);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Không tải được chi tiết.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [id, retry]);

  return (
    <section className="space-y-5" aria-busy={loading}>
      <header>
        <p className="text-sm font-medium text-primary">{drillReference(id)}</p>
        <h1 className="mt-1 text-2xl font-bold text-plum-900">Chi tiết đợt diễn tập</h1>
        <p className="mt-1 break-all text-xs text-ink-600">{id}</p>
      </header>
      <button type="button" className={secondaryButton} disabled={loading} onClick={() => setRetry(value => value + 1)}>Tải lại chi tiết</button>
      {loading && <p role="status">Đang tải chi tiết...</p>}
      {error && <p role="alert" className="rounded-xl bg-danger-bg p-4 text-danger">{error}</p>}
      {item && <>
        <div className="space-y-2 rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-lg font-semibold text-plum-900">Tình huống hỗ trợ CNTT</h2>
          <p>Trạng thái: {drillStatusLabels[item.status]}</p>
          <p className="text-sm text-ink-600">Tạo: {formatDrillTime(item.created_at)} · Bắt đầu: {formatDrillTime(item.started_at)} · Hoàn tất: {formatDrillTime(item.completed_at)}</p>
          <Link href={`/admin/audit?assignmentId=${item.id}`} className={secondaryButton}>Xem nhật ký đợt này</Link>
        </div>
        <DrillResultContent item={item} />
      </>}
    </section>
  );
}
