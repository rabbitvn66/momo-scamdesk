"use client";

import Link from "next/link";
import { useState } from "react";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";
import { drillStatusLabels, filterDrills, type DrillStatus } from "@/lib/admin/drill-view";
import { DrillAssignmentCard } from "./DrillAssignmentCard";
import { useAdminDrills } from "./useAdminDrills";

type AdminView = "overview" | "drills" | "results";
const statusOptions: DrillStatus[] = ["pending", "in_progress", "completed", "cancelled"];

export function DrillAdminPanel({ view }: { view: AdminView }) {
  const { data, busy, error, notice, refresh, mutate } = useAdminDrills();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<DrillStatus | "all">("all");
  const items = data?.assignments ?? [];
  const filtered = filterDrills(items, query, view === "results" ? "completed" : status);
  const overview = view === "overview";
  return (
    <section className="space-y-5" aria-busy={busy || (!data && !error)}>
      {view === "drills" && (
        <div className="rounded-2xl border border-line bg-surface p-4 text-sm leading-6 text-ink-900">
          <h2 className="font-bold text-plum-900">Cách theo dõi một đợt diễn tập</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Chỉ kích hoạt sau khi nhân viên được thông báo về chương trình ở cấp tổ chức. Đợt mới vào hàng chờ, chưa tiết lộ kịch bản cho chuyên viên.</li>
            <li>Lọc theo trạng thái: đang chờ, đang thực hiện, đã hoàn tất hoặc đã hủy. Chỉ đợt đang chờ mới hủy được.</li>
            <li>Khi chuyên viên hoàn tất hoặc chủ động kết thúc, xem kết quả tại mục Kết quả. Điểm được tính từ rubric, không do AI quyết định.</li>
            <li>Xem nhật ký ở mục Nhật ký diễn tập. Không chia sẻ nhãn, nội dung tình huống hay đáp án trước bước reveal.</li>
          </ol>
          <p className="mt-2 text-xs text-ink-600">Các đợt trong danh sách là dữ liệu diễn tập nội bộ synthetic, không phải kết quả kiểm thử bảo mật hệ thống thật.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-600">Phạm vi: tối đa 100 đợt gần nhất, không phải tổng số toàn hệ thống.</p>
        <button type="button" className={secondaryButton} disabled={busy} onClick={() => void refresh()}>Làm mới kết quả</button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-danger-bg p-4 text-danger">{error}</p>}
      {notice && <p role="status" className="rounded-xl bg-primary-50 p-4 text-plum-900">{notice}</p>}
      {!data && !error && <p role="status">Đang tải dữ liệu...</p>}
      {overview && <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {statusOptions.map(key => <div key={key} className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm text-ink-600">{drillStatusLabels[key]}</p>
            <p className="mt-2 text-3xl font-bold tabular-nums text-plum-900">{data ? items.filter(item => item.status === key).length : "—"}</p>
          </div>)}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["/admin/drills", "Quản lý diễn tập", "Kích hoạt, theo dõi và hủy đợt đang chờ."],
            ["/admin/results", "Kết quả", "Xem tiêu chí và phản hồi sau khi hoàn tất."],
            ["/admin/audit", "Nhật ký diễn tập", "Truy vết lịch sử chương trình."],
          ].map(([href,label,description]) => <Link href={href} key={href} className="rounded-2xl border border-line bg-surface p-5 hover:border-primary">
            <h2 className="font-semibold text-plum-900">{label}</h2><p className="mt-2 text-sm leading-6 text-ink-600">{description}</p>
          </Link>)}
        </div>
      </>}
      {view === "drills" && <div className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-lg font-semibold text-plum-900">Kích hoạt diễn tập</h2>
        <p className="mt-2 text-sm leading-6 text-ink-600">Tình huống được đưa vào hàng chờ chung. Chỉ kích hoạt sau khi đã thông báo chương trình cho nhân viên.</p>
        <button type="button" className={`${primaryButton} mt-4`} disabled={busy} onClick={() => void mutate()}>{busy ? "Đang xử lý…" : "Kích hoạt diễn tập"}</button>
      </div>}
      {!overview && <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4">
        <label className="min-w-0 flex-1 text-sm font-medium text-ink-900">Tìm mã đợt
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="DT-… hoặc UUID" className="mt-1 block min-h-11 w-full rounded-lg border border-line bg-bg px-3" />
        </label>
        {view === "drills" && <label className="text-sm font-medium text-ink-900">Trạng thái
          <select value={status} onChange={event => setStatus(statusOptions.find(key => key === event.target.value) ?? "all")} className="mt-1 block min-h-11 rounded-lg border border-line bg-bg px-3">
            <option value="all">Tất cả</option>
            {statusOptions.map(key => <option key={key} value={key}>{drillStatusLabels[key]}</option>)}
          </select>
        </label>}
      </div>}
      {data && <div className="space-y-3">
        <h2 className="text-lg font-bold text-plum-900">{overview ? "Đợt gần đây" : view === "results" ? "Các đợt đã hoàn tất" : "Các đợt đã tạo"}</h2>
        {items.length === 0 ? <p className="rounded-2xl border border-line bg-surface p-5 text-ink-600">Chưa có đợt diễn tập.</p>
          : filtered.length === 0 ? <p className="rounded-2xl border border-line bg-surface p-5 text-ink-600">Không có đợt phù hợp trong phạm vi đang hiển thị.</p>
          : <>{!overview && <p className="text-sm text-ink-600">{filtered.length} kết quả trong {items.length} đợt gần nhất</p>}
            {(overview ? filtered.slice(0,5) : filtered).map(item => <DrillAssignmentCard key={item.id} item={item} resultView={view === "results"} busy={busy} onCancel={view === "drills" ? id => void mutate(id) : undefined} />)}</>}
      </div>}
    </section>
  );
}
