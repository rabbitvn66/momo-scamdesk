"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { WorkNoticeSchema, type WorkNotice as WorkNoticeData } from "@/lib/sim/training-schema";

export function WorkNotice({ initial }: { initial: WorkNoticeData }) {
  const [notice, setNotice] = useState(initial);
  useEffect(() => {
    let active = true;
    let pending = false;
    async function poll() {
      if (pending || document.visibilityState === "hidden") return;
      pending = true;
      try {
        const response = await fetchClient("/api/practice", { cache: "no-store" });
        const next = await readClientJson(response, WorkNoticeSchema);
        if (active) setNotice(next);
      } catch { /* Giữ thông báo hiện có; lần tải tiếp không làm gián đoạn công việc. */ }
      finally { pending = false; }
    }
    const timer = window.setInterval(() => void poll(), 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  if (!notice.assignment) return null;
  return <aside className="mx-4 mt-4 rounded-xl border border-primary-100 bg-surface p-4 md:mx-6" aria-label="Thông báo công việc">
    <p className="font-semibold text-plum-900">Bộ phận Hỗ trợ CNTT có yêu cầu cần bạn xem</p>
    <Link href={`/practice?assignment=${notice.assignment.id}`}
      className="mt-1 inline-flex min-h-11 items-center rounded text-sm font-semibold text-primary underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Mở yêu cầu</Link>
  </aside>;
}
