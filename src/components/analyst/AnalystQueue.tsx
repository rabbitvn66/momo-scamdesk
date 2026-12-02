"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { displayLabel, caseReference } from "@/lib/analyst/labels";
import { queueCaseHref } from "@/lib/analyst/queue-navigation";
import { mapApiErrorToMessage } from "@/lib/client/api";
import { colorTransition, controlFocus } from "@/components/ui/button-styles";

type QueueCase = {
  id: string;
  source: "reporter" | "seed" | "sim";
  is_synthetic: boolean;
  status: string;
  summary: string | null;
  scenario_family: string | null;
  urgency_score: number | null;
  owner: string | null;
  due_at: string | null;
  linked_count: number;
  created_at: string;
  amount_vnd: number | null;
};

type QueueResponse = {
  cases: QueueCase[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  ownerOptions?: string[];
};

const statusLabels: Record<string, string> = {
  processing: "Đang xử lý",
  needs_confirmation: "Chờ xác nhận",
  degraded: "Cần nhập tay",
  ready: "Sẵn sàng",
  in_progress: "Đang điều tra",
  closed: "Đã đóng",
};

const familyOptions = [
  { value: "police_impersonation", label: "Giả danh cơ quan chức năng" },
  { value: "investment_or_job", label: "Đầu tư hoặc việc làm" },
  { value: "fake_receipt", label: "Biên lai giả" },
  { value: "other", label: "Khác" },
];

const sourceLabels: Record<string, string> = {
  non_sim: "Báo cáo & Seed (mặc định)",
  reporter: "Người dùng báo cáo",
  seed: "Dữ liệu mẫu (Seed)",
  sim: "Mô phỏng (Sim)",
  all: "Tất cả nguồn",
};

const filterBase = `mt-1 block h-11 w-full border px-3 text-sm ${colorTransition} ${controlFocus}`;
const filterClass = `${filterBase} rounded-xl border-line bg-surface text-ink-900`;

function getQueueColumns(query: string, page: number) {
return [
  {
    label: "Ca và tóm tắt",
    render: (item: QueueCase) => (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={queueCaseHref(item.id, query, page)}
            className={`rounded-sm font-mono font-semibold text-primary underline underline-offset-2 hover:text-primary-700 ${controlFocus}`}
          >
            {caseReference(item.id)}
          </Link>
          <Link
            href={queueCaseHref(item.id, query, page)}
            className={`text-xs font-semibold text-primary hover:underline ${controlFocus}`}
          >
            Xem hồ sơ →
          </Link>
        </div>
        <Link
          href={queueCaseHref(item.id, query, page)}
          className={`mt-1 block line-clamp-2 break-words text-ink-900 hover:text-primary ${controlFocus}`}
        >
          {item.summary || "Chưa có tóm tắt"}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-600">
          <span>{displayLabel(item.scenario_family, "Chưa phân loại")}</span>
          {item.is_synthetic && (
            <span className="rounded-full bg-primary-100 px-2 py-0.5 font-semibold text-plum-900">
              Mô phỏng
            </span>
          )}
        </div>
      </>
    ),
  },
  {
    label: "Ưu tiên",
    render: (item: QueueCase) => (
      <span className="inline-flex min-h-6 items-center whitespace-nowrap rounded-full bg-warning-bg px-2 text-xs font-semibold tabular-nums text-warning">
        Ưu tiên {item.urgency_score == null ? "—" : item.urgency_score.toFixed(1)}
      </span>
    ),
  },
  {
    label: "Số tiền",
    render: (item: QueueCase) => (
      <span className="whitespace-nowrap font-semibold tabular-nums">
        {item.amount_vnd == null ? "—" : `${item.amount_vnd.toLocaleString("vi-VN")} ₫`}
      </span>
    ),
  },
  {
    label: "Trạng thái",
    render: (item: QueueCase) => (
      <span className="inline-flex min-h-6 items-center whitespace-nowrap rounded-full bg-bg px-2 text-xs font-semibold text-ink-600">
        {displayLabel(item.status)}
      </span>
    ),
  },
  { label: "Liên kết", render: (item: QueueCase) => item.linked_count },
  {
    label: "Phụ trách và hạn",
    render: (item: QueueCase) => (
      <>
        {item.owner || "Chưa phân công"}
        <br />
        <span className="text-xs text-ink-600">
          {item.due_at ? new Date(item.due_at).toLocaleDateString("vi-VN") : "Chưa có hạn"}
        </span>
      </>
    ),
  },
  {
    label: "Thời gian",
    render: (item: QueueCase) => new Date(item.created_at).toLocaleString("vi-VN"),
  },
];
}

function AnalystQueueInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "all";
  const family = searchParams.get("family") ?? "all";
  const source = searchParams.get("source") ?? "non_sim";
  const owner = searchParams.get("owner") ?? "all";
  const sort = searchParams.get("sort") ?? "priority";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [searchInput, setSearchInput] = useState(q);
  const [data, setData] = useState<QueueResponse>({
    cases: [],
    total: 0,
    page: 1,
    pageSize: 20,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const updateParams = useCallback(
    (updates: Record<string, string | number | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, val] of Object.entries(updates)) {
        if (val === null || val === "" || (key !== "source" && val === "all") || (key === "page" && val === 1)) {
          next.delete(key);
        } else {
          next.set(key, String(val));
        }
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const apiParams = new URLSearchParams();
    if (q) apiParams.set("q", q);
    if (status !== "all") apiParams.set("status", status);
    if (family !== "all") apiParams.set("family", family);
    apiParams.set("source", source);
    if (owner !== "all") apiParams.set("owner", owner);
    apiParams.set("sort", sort);
    apiParams.set("page", String(page));
    apiParams.set("pageSize", "20");

    fetch(`/api/cases?${apiParams.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok) throw new Error(mapApiErrorToMessage(response.status, payload));
        return payload as QueueResponse;
      })
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Không tải được hàng đợi.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [q, status, family, source, owner, sort, page, reloadNonce]);

  const queueColumns = getQueueColumns(searchParams.toString(), data.page);
  const ownerOptions = Array.from(new Set([...(data.ownerOptions ?? []), ...(owner !== "all" && owner !== "unassigned" ? [owner] : [])]));
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ q: searchInput.trim(), page: 1 });
  };

  return (
    <section className="min-w-0 space-y-5">
      <header>
        <h2 className="text-xl font-bold text-plum-900">Hàng đợi ca</h2>
        <p className="mt-2 text-sm text-ink-600">
          Tìm kiếm, lọc và phân loại hồ sơ cần xử lý phía máy chủ. Mặc định ưu tiên báo cáo thực tế và dữ liệu mẫu.
        </p>
      </header>

      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-surface p-4"
      >
        <label className="min-w-[220px] flex-1 text-xs font-semibold text-ink-600">
          Tìm theo mã HS, UUID hoặc từ khóa
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Ví dụ: HS-1A2B3C4D hoặc từ khóa..."
            className={filterClass}
          />
        </label>
        <button
          type="submit"
          className={`h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-700 ${colorTransition} ${controlFocus}`}
        >
          Tìm kiếm
        </button>
        {q && (
          <button
            type="button"
            onClick={() => {
              setSearchInput("");
              updateParams({ q: null, page: 1 });
            }}
            className={`h-11 rounded-xl border border-line bg-bg px-4 text-sm font-semibold text-ink-700 hover:bg-surface ${colorTransition} ${controlFocus}`}
          >
            Xóa tìm
          </button>
        )}
      </form>

      <section
        aria-label="Bộ lọc hàng đợi"
        className="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Trạng thái
          <select
            value={status}
            onChange={(e) => updateParams({ status: e.target.value, page: 1 })}
            className={`${filterBase} rounded-full border-primary-100 bg-primary-50 font-semibold text-primary`}
          >
            <option value="all">Tất cả</option>
            {Object.entries(statusLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Nhóm thủ đoạn
          <select
            value={family}
            onChange={(e) => updateParams({ family: e.target.value, page: 1 })}
            className={filterClass}
          >
            <option value="all">Tất cả</option>
            {familyOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Nguồn dữ liệu
          <select
            value={source}
            onChange={(e) => updateParams({ source: e.target.value, page: 1 })}
            className={filterClass}
          >
            {Object.entries(sourceLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Phụ trách
          <select
            value={owner}
            onChange={(e) => updateParams({ owner: e.target.value, page: 1 })}
            className={filterClass}
          >
            <option value="all">Tất cả</option>
            <option value="unassigned">Chưa phân công</option>
            {ownerOptions.map(name => <option key={name} value={name}>{displayLabel(name, name)}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Sắp xếp
          <select
            value={sort}
            onChange={(e) => updateParams({ sort: e.target.value, page: 1 })}
            className={filterClass}
          >
            <option value="priority">Ưu tiên cao nhất</option>
            <option value="newest">Mới nhất</option>
            <option value="oldest">Cũ nhất</option>
            <option value="amount">Số tiền cao nhất</option>
          </select>
        </label>
      </section>

      {loading ? (
        <p role="status" className="rounded-2xl border border-line bg-surface p-6 text-ink-600">
          Đang tải hàng đợi…
        </p>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-l-4 border-danger bg-danger-bg p-4 text-danger">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className={`rounded-lg border border-danger bg-surface px-3 py-1.5 text-xs font-semibold text-danger hover:bg-danger-bg ${controlFocus}`}
          >
            Thử lại
          </button>
        </div>
      ) : data.cases.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-ink-600">
          Không có ca phù hợp bộ lọc.
        </p>
      ) : (
        <>
          <ul className="grid gap-3 xl:hidden">
            {data.cases.map((item) => (
              <li key={item.id} className="min-w-0 rounded-2xl border border-line bg-surface p-4 text-sm shadow-sm">
                {queueColumns[0].render(item)}
                <dl className="mt-3 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-2 border-t border-line pt-3">
                  {queueColumns.slice(1).map(({ label, render }) => (
                    <div className="contents" key={label}>
                      <dt className="text-ink-600">{label}</dt>
                      <dd className="min-w-0 break-words">{render(item)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface xl:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-primary-50 text-xs text-ink-600">
                <tr>
                  {queueColumns.map(({ label }) => (
                    <th key={label} scope="col" className="px-2 py-3 lg:px-3">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.cases.map((item) => (
                  <tr key={item.id} className={`align-top hover:bg-bg ${colorTransition}`}>
                    {queueColumns.map(({ label, render }) => (
                      <td key={label} className="max-w-xs break-words px-2 py-3 lg:px-3">
                        {render(item)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!loading && !error && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-600">
          <div className="space-y-1">
            <p>
              Hiển thị {data.cases.length} / {data.total} ca (Trang {data.page} / {data.totalPages}).
            </p>
            <p>Mức ưu tiên là thứ tự xử lý theo quy tắc, không phải xác suất lừa đảo.</p>
          </div>
          {data.totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => updateParams({ page: data.page - 1 })}
                className={`rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold text-ink-900 disabled:opacity-40 ${controlFocus}`}
              >
                Trang trước
              </button>
              <button
                type="button"
                disabled={data.page >= data.totalPages}
                onClick={() => updateParams({ page: data.page + 1 })}
                className={`rounded-lg border border-line bg-surface px-3 py-1.5 font-semibold text-ink-900 disabled:opacity-40 ${controlFocus}`}
              >
                Trang sau
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function AnalystQueue() {
  return (
    <Suspense
      fallback={
        <p role="status" className="rounded-2xl border border-line bg-surface p-6 text-ink-600">
          Đang tải hàng đợi…
        </p>
      }
    >
      <AnalystQueueInner />
    </Suspense>
  );
}
