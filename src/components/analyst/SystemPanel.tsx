"use client";

import { useEffect, useRef, useState } from "react";
import { HealthDetailsSchema, type HealthDetails } from "@/lib/health/schema";
import { displayLabel } from "@/lib/analyst/labels";
import { primaryButton } from "@/components/ui/button-styles";

export function SystemPanel() {
  const [details, setDetails] = useState<HealthDetails | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  async function load() {
    if (locked.current) return;
    locked.current = true; setLoading(true); setError("");
    try {
      const response = await fetch("/api/health/details", { cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 401 ? "Vui lòng đăng nhập để xem chẩn đoán." : "Không thể đọc chẩn đoán. Vui lòng thử lại.");
      const raw: unknown = await response.json();
      const result = HealthDetailsSchema.safeParse(raw);
      if (!result.success) throw new Error("Phản hồi chẩn đoán không hợp lệ.");
      setDetails(result.data);
    } catch (err) { setError(err instanceof Error && !(err instanceof TypeError) ? err.message : "Không thể kết nối máy chủ. Vui lòng thử lại."); }
    finally { setLoading(false); locked.current = false; }
  }
  useEffect(() => { void load(); }, []);
  return <div className="space-y-4" aria-live="polite" aria-busy={loading}>
    <button type="button" className={primaryButton} disabled={loading} onClick={() => void load()}>Kiểm tra lại</button>
    {loading && <p role="status">Đang kiểm tra hệ thống...</p>}
    {error && <p role="alert">{error}</p>}
    {details && <ul className="space-y-3">{details.checks.map(check => <li key={check.code} className="break-words rounded-xl border border-line bg-surface p-4"><strong>{check.ok ? "Đạt" : "Chưa đạt"}: {displayLabel(check.code)}</strong><p>{check.note_vi}</p></li>)}</ul>}
  </div>;
}
