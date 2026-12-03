"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AdvisoryRow } from "@/lib/db/queries/advisories";
import { AdvisoryCover } from "@/components/alerts/AdvisoryCover";
import { AdvisoryContentSchema } from "@/lib/advisories/content";
import { displayLabel } from "@/lib/analyst/labels";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

const TABS = [
  { id: "suggested", label: "Gợi ý" },
  { id: "draft", label: "Bản nháp" },
  { id: "published", label: "Đã xuất bản" },
  { id: "staff", label: "Bản tin nội bộ" },
  { id: "archived", label: "Lưu trữ" },
  { id: "rejected", label: "Đã từ chối" },
] as const;

async function loadAllAdvisories(): Promise<AdvisoryRow[]> {
  const refreshed: AdvisoryRow[] = [];
  for (let offset = 0; ; offset += 100) {
    const res = await fetch(`/api/advisories?limit=100&offset=${offset}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Không thể tải danh sách bản tin.");
    const data: unknown = await res.json();
    if (!data || typeof data !== "object" || !("items" in data) || !Array.isArray(data.items)) throw new Error("Phản hồi danh sách không hợp lệ.");
    refreshed.push(...data.items as AdvisoryRow[]);
    if (data.items.length < 100) return refreshed;
  }
}

export function AdvisoryStudioListClient({
  initialItems,
  dbReady,
}: {
  initialItems: AdvisoryRow[];
  dbReady: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState<AdvisoryRow[]>(initialItems);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("suggested");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // The server already loaded the complete list when fewer than 100 rows exist.
    // Request further pages only when the first page may have been truncated.
    if (!dbReady || initialItems.length < 100) return;
    let mounted = true;
    void loadAllAdvisories().then(all => { if (mounted) setItems(all); })
      .catch(() => { if (mounted) setError("Không thể cập nhật đầy đủ danh sách. Vui lòng tải lại trang."); });
    return () => { mounted = false; };
  }, [dbReady, initialItems.length]);

  if (!dbReady) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
        Chưa tải được bản tin. Vui lòng thử lại sau.
      </div>
    );
  }

  async function refreshSuggestions() {
    setLoading(true);
    setError("");
    try {
      const suggestions = await fetch("/api/advisories/suggestions", {cache:"no-store"});
      if (!suggestions.ok) throw new Error("Không thể làm mới gợi ý từ hồ sơ.");
      setItems(await loadAllAdvisories());
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể làm mới. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  const filtered = items.filter((item) => {
    if (tab === "staff") return item.audience === "staff";
    return item.status === tab && item.audience === "public";
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                tab === t.id
                  ? "bg-primary text-white"
                  : "border border-line bg-surface text-ink-900 hover:bg-primary-50"
              }`}
            >
              {t.label} ({items.filter(item => t.id === "staff" ? item.audience === "staff" : item.audience === "public" && item.status === t.id).length})
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={refreshSuggestions}
          className={`${secondaryButton} !min-h-9 !px-3 !py-1.5 !text-xs`}
        >
          {loading ? "Đang quét tín hiệu..." : "Làm mới gợi ý"}
        </button>
      </div>

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="rounded-2xl border border-line bg-surface overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="p-6 text-sm text-ink-600">Không có mục nào trong tab này.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-bg text-xs uppercase text-ink-600">
              <tr>
                <th className="px-3 py-2.5">Ảnh</th>
                <th className="px-3 py-2.5">Tiêu đề</th>
                <th className="px-3 py-2.5">Nhóm</th>
                <th className="px-3 py-2.5">Nguồn</th>
                <th className="px-3 py-2.5">Trạng thái</th>
                <th className="px-3 py-2.5">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-primary-50">
                  <td className="w-28 px-3 py-2.5">
                    <AdvisoryCover compact image={AdvisoryContentSchema.safeParse(item.content).success
                      ? AdvisoryContentSchema.parse(item.content).image
                      : undefined} />
                  </td>
                  <td className="px-3 py-2.5 font-medium text-ink-900">{item.title}</td>
                  <td className="px-3 py-2.5 text-xs">{displayLabel(item.category)}</td>
                  <td className="px-3 py-2.5 text-xs text-ink-600">{item.origin === "news" && Array.isArray(item.sources)
                      ? (item.sources[0] as { name?: string } | undefined)?.name ?? "Báo chí"
                      : displayLabel(item.origin)}</td>
                  <td className="px-3 py-2.5 text-xs">{displayLabel(item.status)}</td>
                  <td className="px-3 py-2.5">
                    <Link
                      href={`/analyst/intel/${item.id}`}
                      className={`${primaryButton} !min-h-8 !px-2.5 !py-1 !text-xs`}
                    >
                      Mở biên soạn
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
