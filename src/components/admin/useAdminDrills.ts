"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { AdminAssignmentsSchema, TRAINING_SCENARIO_VERSION, type AdminAssignments } from "@/lib/sim/training-schema";

export function useAdminDrills() {
  const [data, setData] = useState<AdminAssignments | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const locked = useRef(false);
  const refresh = useCallback(async () => {
    try {
      const response = await fetchClient("/api/admin/drills", { cache: "no-store" });
      setData(await readClientJson(response, AdminAssignmentsSchema));
      setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được danh sách."); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function mutate(id?: string) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetchClient(id ? `/api/admin/drills/${id}/cancel` : "/api/admin/drills", {
        method: "POST", headers: { "content-type": "application/json" },
        ...(id ? {} : { body: JSON.stringify({ scenario_version: TRAINING_SCENARIO_VERSION }) }),
      });
      if (id) await readClientJson(response, z.object({ cancelled: z.literal(true) }));
      else await readClientJson(response, z.object({ id: z.string().uuid() }));
      setNotice(id ? "Đã huỷ đợt đang chờ." : "Đã kích hoạt. Thông báo xuất hiện khi nhân viên mở trang hoặc trong khoảng 15 giây.");
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Không hoàn tất được thao tác."); }
    finally { locked.current = false; setBusy(false); }
  }


  return { data, busy, error, notice, refresh, mutate };
}
