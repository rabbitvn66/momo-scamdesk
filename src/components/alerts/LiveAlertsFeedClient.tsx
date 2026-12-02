"use client";

import { useEffect, useState } from "react";
import { AdvisoryCard, type AdvisoryCardItem } from "./AdvisoryCard";
import { primaryButton } from "@/components/ui/button-styles";

function feedFingerprint(list: AdvisoryCardItem[]): string {
  return JSON.stringify(list);
}

export function LiveAlertsFeedClient({
  initialItems,
}: {
  initialItems: AdvisoryCardItem[];
}) {
  const [items, setItems] = useState<AdvisoryCardItem[]>(initialItems);
  const [pendingItems, setPendingItems] = useState<AdvisoryCardItem[] | null>(null);
  const [category, setCategory] = useState<"all" | "fraud" | "cyber">("all");

  useEffect(() => {
    const interval = setInterval(async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      try {
        const res = await fetch("/api/alerts/feed", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const nextItems = Array.isArray(data?.items) ? (data.items as AdvisoryCardItem[]) : [];
        if (feedFingerprint(nextItems) !== feedFingerprint(items)) {
          if (nextItems.length === 0) {
            setItems([]);
            setPendingItems(null);
          } else {
            setPendingItems(nextItems);
          }
        }
      } catch {
        // Bỏ qua lỗi poll nền
      }
    }, 60_000);

    return () => clearInterval(interval);
  }, [items]);

  const filtered = items.filter((it) => category === "all" || it.category === category);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2" role="group" aria-label="Lọc bảng tin">
          {(
            [
              ["all", "Tất cả"],
              ["fraud", "Lừa đảo"],
              ["cyber", "An ninh mạng"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setCategory(val)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                category === val
                  ? "bg-primary text-white"
                  : "border border-line bg-surface text-ink-900 hover:bg-primary-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {pendingItems && (
          <button
            type="button"
            onClick={() => {
              setItems(pendingItems);
              setPendingItems(null);
            }}
            className={`${primaryButton} !min-h-9 !px-3 !py-1 !text-xs`}
          >
            Có cập nhật mới
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-center text-sm text-ink-600">
          Chưa có cảnh báo nào được xuất bản trong mục này. Chưa thấy cảnh báo không đồng nghĩa an
          toàn.
        </div>
      ) : (
        <div className="grid gap-5">
          {filtered.map((item, idx) => (
            <AdvisoryCard key={`${item.title}-${idx}`} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
