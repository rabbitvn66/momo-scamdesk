"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { AdvisoryCard, type AdvisoryCardItem } from "./AdvisoryCard";
import { primaryButton } from "@/components/ui/button-styles";

function feedFingerprint(list: AdvisoryCardItem[]): string {
  return JSON.stringify(list);
}

const FeedItemSchema = z.object({
  title: z.string(),
  category: z.string(),
  origin: z.string(),
  content: z.record(z.string(), z.unknown()),
  evidence: z.record(z.string(), z.unknown()).nullable().optional(),
  sources: z.array(z.record(z.string(), z.unknown())).nullable().optional(),
  published_at: z.string().nullable(),
});
const FeedResponseSchema = z.object({ items: z.array(FeedItemSchema) });

export function LiveAlertsFeedClient({
  initialItems,
}: {
  initialItems: AdvisoryCardItem[];
}) {
  const [items, setItems] = useState<AdvisoryCardItem[]>(initialItems);
  const [pendingItems, setPendingItems] = useState<AdvisoryCardItem[] | null>(null);
  const [category, setCategory] = useState<"all" | "fraud" | "cyber">("all");
  const itemsRef = useRef(items);
  const inFlightRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const poll = async () => {
      if (document.visibilityState !== "visible" || inFlightRef.current) return;
      const controller = new AbortController();
      inFlightRef.current = controller;
      try {
        const res = await fetch("/api/alerts/feed", { cache: "no-store", signal: controller.signal });
        if (!res.ok) return;
        const parsed = FeedResponseSchema.safeParse(await res.json());
        if (!parsed.success) return;
        const nextItems = parsed.data.items as AdvisoryCardItem[];
        if (feedFingerprint(nextItems) !== feedFingerprint(itemsRef.current)) {
          if (nextItems.length === 0) {
            setItems([]);
            itemsRef.current = [];
            setPendingItems(null);
          } else {
            setPendingItems(nextItems);
          }
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          // Giữ dữ liệu hiện tại khi polling lỗi; không biến lỗi thành danh sách rỗng.
        }
      } finally {
        if (inFlightRef.current === controller) inFlightRef.current = null;
      }
    };
    const interval = window.setInterval(() => void poll(), 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void poll(); };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      inFlightRef.current?.abort();
      inFlightRef.current = null;
    };
  }, []);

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
              itemsRef.current = pendingItems;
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
