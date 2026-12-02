"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import type { ActionPackageRecipient } from "@/lib/ai/schemas/package";
import { PackagesCard } from "./PackagesCard";
import { primaryButton } from "@/components/ui/button-styles";
import {
  PackageSchema,
  nextPackageStatus,
  packageCopyText,
  packagesRequest,
  type PackageView,
} from "./PackagesModel";

const ListSchema = z.object({ packages: z.array(PackageSchema) });
const UpdatedSchema = z.object({
  success: z.literal(true),
  package_id: z.string(),
  status: z.enum(["reviewed", "exported"]),
});

export function PackagesPanel({ caseId, caseStatus }: { caseId: string; caseStatus: string }) {
  const [packages, setPackages] = useState<PackageView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeRequest = useRef(false);
  const generation = useRef(0);
  const url = `/api/cases/${encodeURIComponent(caseId)}/packages`;

  useEffect(() => {
    const controller = new AbortController();
    generation.current++;
    const currentGeneration = generation.current;
    setLoading(true);
    setPackages([]);
    setError("");
    setNotice("");
    setBusy(null);
    activeRequest.current = false;
    packagesRequest(url, ListSchema, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setPackages(data.packages);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted)
          setError(
            err instanceof Error
              ? err.message
              : "Không thể tải danh sách bản nháp. Vui lòng tải lại trang."
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
      generation.current = currentGeneration + 1;
    };
  }, [url]);

  async function runOperation(key: string, operation: () => Promise<() => void>) {
    if (activeRequest.current) return;
    activeRequest.current = true;
    const currentGeneration = generation.current;
    setBusy(key);
    setError("");
    setNotice("");
    try {
      const apply = await operation();
      if (currentGeneration === generation.current) apply();
    } catch (err) {
      if (currentGeneration === generation.current)
        setError(
          err instanceof Error ? err.message : "Không thể hoàn tất thao tác. Vui lòng thử lại."
        );
    } finally {
      if (currentGeneration === generation.current) {
        activeRequest.current = false;
        setBusy(null);
      }
    }
  }

  function createDraft(recipient: ActionPackageRecipient) {
    if (caseStatus !== "ready" && caseStatus !== "in_progress") return;
    void runOperation(`create-${recipient}`, async () => {
      const pkg = await packagesRequest(url, PackageSchema, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recipient }),
      });
      return () => setPackages((previous) => [pkg, ...previous]);
    });
  }

  function advance(pkg: PackageView) {
    const status = nextPackageStatus(pkg.status);
    if (!status) return;
    void runOperation(pkg.id, async () => {
      const result = await packagesRequest(`${url}/${encodeURIComponent(pkg.id)}`, UpdatedSchema, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (result.package_id !== pkg.id || result.status !== status)
        throw new Error("Trạng thái phản hồi không hợp lệ. Vui lòng tải lại trang.");
      return () =>
        setPackages((previous) =>
          previous.map((item) => (item.id === pkg.id ? { ...item, status } : item))
        );
    });
  }

  function copy(pkg: PackageView) {
    if (pkg.status !== "exported") return;
    void runOperation(pkg.id, async () => {
      try {
        await navigator.clipboard.writeText(packageCopyText(pkg));
      } catch {
        throw new Error(
          "Không thể sao chép. Hãy kiểm tra quyền truy cập bộ nhớ tạm của trình duyệt."
        );
      }
      return () => setNotice("Đã sao chép nội dung.");
    });
  }

  return (
    <section
      data-testid="packages-panel"
      aria-busy={loading || busy !== null}
      className="min-w-0 space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5"
    >
      <h2 className="text-lg font-bold text-plum-900">Đề nghị phối hợp xử lý</h2>
      <p className="text-sm text-ink-600">
        Bản nháp phục vụ phối hợp nội bộ; chuyên viên phải kiểm tra, duyệt, xuất nội dung và tự thực hiện qua kênh chính thức. Xuất nội dung không có nghĩa là đã gửi hoặc đã xử lý.
      </p>
      {caseStatus !== "ready" && caseStatus !== "in_progress" && (
        <p id="packages-unavailable" className="rounded-xl border-l-4 border-warning bg-warning-bg p-3 text-sm">Ưu tiên soạn nháp từ hồ sơ sẵn sàng hoặc đang điều tra. Hồ sơ đóng cần owner thống nhất quy tắc trước khi mở tại giao diện.</p>
      )}
      <div className="grid gap-3 rounded-xl bg-bg p-3 text-xs text-ink-900 sm:grid-cols-2">
        <p><strong>Quản lý rủi ro:</strong> đề xuất rà soát và kiểm soát rủi ro;
          không tự khóa, chặn hay gửi yêu cầu ra ngoài.</p>
        <p><strong>Pháp chế:</strong> tổng hợp dữ kiện, bằng chứng, thông tin còn thiếu
          và nội dung đã che để phục vụ phối hợp chính thức; chưa phải công văn đã gửi.</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {(["risk_lead", "legal"] as const).map((recipient) => (
          <button
            key={recipient}
            type="button"
            data-testid={`packages-create-${recipient}`}
            aria-describedby={caseStatus !== "ready" && caseStatus !== "in_progress" ? "packages-unavailable" : undefined}
            disabled={loading || busy !== null || (caseStatus !== "ready" && caseStatus !== "in_progress")}
            onClick={() => createDraft(recipient)}
            className={`w-full sm:w-auto lg:w-full ${primaryButton}`}
          >
            {recipient === "risk_lead" ? "Soạn đề nghị quản lý rủi ro" : "Soạn hồ sơ phối hợp pháp chế"}
          </button>
        ))}
      </div>
      {busy?.startsWith("create-") && <p role="status" className="text-sm text-info">Đang soạn nháp...</p>}
      {error && (
        <p role="alert" data-testid="packages-error" className="break-words rounded-xl border-l-4 border-danger bg-danger-bg p-3 text-sm text-danger">
          {error}
        </p>
      )}
      {notice && <p role="status" className="text-sm text-success">{notice}</p>}
      {loading ? (
        <p role="status" className="text-sm text-ink-600">Đang tải bản nháp...</p>
      ) : (
        !packages.length && <p className="text-sm text-ink-600">Chưa có bản nháp.</p>
      )}
      {packages.map((pkg) => (
        <PackagesCard
          key={pkg.id}
          pkg={pkg}
          busy={busy !== null}
          onAdvance={() => advance(pkg)}
          onCopy={() => copy(pkg)}
        />
      ))}
    </section>
  );
}
