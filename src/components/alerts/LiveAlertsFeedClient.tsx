"use client";

import { useEffect, useRef, useState } from "react";
import { AdvisoryCard } from "./AdvisoryCard";
import { acceptFeedUpdate, markFeedUnavailable, PublicFeedResponseSchema, reconcileFeed, type PublicFeedItem, type FeedState } from "@/lib/advisories/public-feed";
import { primaryButton } from "@/components/ui/button-styles";

export function LiveAlertsFeedClient({
  initialItems,
  initialUnavailable = false,
}: {
  initialItems: PublicFeedItem[];
  initialUnavailable?: boolean;
}) {
  const [feed, setFeed] = useState<FeedState>({ items: initialItems, pending: null, unavailable: initialUnavailable });
  const [category, setCategory] = useState<"all" | "fraud" | "cyber">("all");
  const inFlightRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      if (document.visibilityState !== "visible" || inFlightRef.current) return;
      const controller = new AbortController();
      inFlightRef.current = controller;
      try {
        const res = await fetch("/api/alerts/feed", { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw new Error("Feed unavailable");
        const parsed = PublicFeedResponseSchema.safeParse(await res.json());
        if (!parsed.success) throw new Error("Invalid feed response");
        if (active && !controller.signal.aborted) setFeed(state => reconcileFeed(state, parsed.data.items, parsed.data.incomplete));
      } catch {
        // A failed request is not a withdrawal. Keep the last visible articles,
        // label them stale and disable the old pending update.
        if (active && !controller.signal.aborted) setFeed(markFeedUnavailable);
      } finally {
        if (inFlightRef.current === controller) inFlightRef.current = null;
      }
    };
    const interval = window.setInterval(() => void poll(), 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void poll(); };
    document.addEventListener("visibilitychange", onVisible);
    // A successful server render is fresh for this navigation. Retry an
    // unavailable render immediately so a transient database error can recover.
    if (initialUnavailable) void poll();

    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      inFlightRef.current?.abort();
      inFlightRef.current = null;
    };
  }, [initialUnavailable]);

  const filtered = feed.items.filter((it) => category === "all" || it.category === category);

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

        {feed.pending && !feed.unavailable && (
          <button
            type="button"
            onClick={() => setFeed(acceptFeedUpdate)}
            className={`${primaryButton} !min-h-9 !px-3 !py-1 !text-xs`}
          >
            Có cập nhật mới
          </button>
        )}
      </div>

      {feed.incomplete && !feed.unavailable && <p role="status" className="rounded-xl border border-line bg-bg p-3 text-sm text-ink-600">Một số bản tin đang cần rà soát nội dung và không được hiển thị.</p>}
      {feed.unavailable && <p role="status" className="rounded-xl border border-line bg-bg p-3 text-sm text-ink-600">Tạm thời chưa cập nhật được bảng tin. Nội dung đã tải trước đó (nếu có) có thể không còn hiệu lực.</p>}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-center text-sm text-ink-600">
          {feed.unavailable || feed.incomplete ? "Chưa có cảnh báo hợp lệ để hiển thị trong mục này." : "Chưa có cảnh báo nào được xuất bản trong mục này."} Chưa thấy cảnh báo không đồng nghĩa an toàn.
        </div>
      ) : (
        <div className="grid gap-5">
          {filtered.map((item, idx) => (
            <AdvisoryCard key={`${item.title}-${item.published_at}-${idx}`} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
