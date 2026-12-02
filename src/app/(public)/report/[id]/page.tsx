"use client";

import { caseReference } from "@/lib/analyst/labels";
import { useResultFocus } from "@/lib/client/use-result-focus";

import React, { useState, useEffect, useCallback, use } from "react";
import Link from "next/link";
import { fetchCaseReview, confirmCaseReport } from "@/lib/client/api";
import { ReporterReview, ReporterReviewEntity } from "@/lib/cases/review";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  DollarSign,
  Plus,
  Trash2,
  Image as ImageIcon,
  ShieldCheck,
  RotateCcw,
} from "lucide-react";

interface ManualNewEntity {
  type: "account" | "phone" | "url" | "domain";
  value: string;
  bank?: string;
}

export default function ReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [token, setToken] = useState<string | null>(null);
  const [tokenChecked, setTokenChecked] = useState<boolean>(false);

  const [review, setReview] = useState<ReporterReview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [pollingTimeLeft, setPollingTimeLeft] = useState<number>(30);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Ảnh xem trước lưu trong phiên để đối chiếu
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Form chỉnh sửa entities
  const [editableEntities, setEditableEntities] = useState<Record<string, string>>({});
  const [amountVnd, setAmountVnd] = useState<string>("");
  const [transactionTime, setTransactionTime] = useState<string>("");

  // Helper to format amount for display (e.g., 30000000 → "30.000.000")
  const formatAmount = (num: number) => new Intl.NumberFormat('vi-VN').format(num);


  // Thêm mới entity thủ công (đặc biệt cho nhánh degraded)
  const [manualEntities, setManualEntities] = useState<ManualNewEntity[]>([]);

  // Checkbox xác nhận bắt buộc
  const [hasConfirmedCheckbox, setHasConfirmedCheckbox] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isConfirmedSuccess, setIsConfirmedSuccess] = useState<boolean>(false);
  const focusResult = useResultFocus(errorMessage || isConfirmedSuccess);

  // 1. Đọc access_token từ sessionStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedToken = sessionStorage.getItem(`case:${id}`);
      setToken(storedToken);
      const storedImage = sessionStorage.getItem(`case_preview:${id}`);
      if (storedImage) {
        setPreviewImage(storedImage);
      }
      setTokenChecked(true);
    }
  }, [id]);

  // 2. Tải thông tin review ca
  const loadReviewData = useCallback(async (authToken: string) => {
    try {
      setErrorMessage(null);
      const response = await fetchCaseReview(id, authToken);
      setReview(response.review);

      // Điền số tiền đã trích lần đầu; không ghi đè nếu người dùng đã gõ
      const loadedAmount = response.review.amount_vnd;
      if (loadedAmount != null) {
        setAmountVnd((prev) => (prev === "" ? formatAmount(loadedAmount) : prev));
      }

      const initialMap: Record<string, string> = {};
      for (const ent of response.review.entities) {
        initialMap[ent.id] = ent.value;
      }
      setEditableEntities(initialMap);

      if (response.review.status === "ready") {
        setIsConfirmedSuccess(true);
      }

      return response.review;
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Không thể tải thông tin ca");
      return null;
    } finally {
      setLoading(false);
    }
  }, [id]);

  // 3. Khởi tạo và xử lý polling nếu status là "processing" (mỗi 2s tối đa 30s)
  useEffect(() => {
    if (!tokenChecked || !token) return;

    let isMounted = true;
    let pollInterval: NodeJS.Timeout | null = null;
    let countdownInterval: NodeJS.Timeout | null = null;

    const startLoadingAndPolling = async () => {
      const currentReview = await loadReviewData(token);

      if (currentReview && currentReview.status === "processing") {
        let remainingSeconds = 30;

        countdownInterval = setInterval(() => {
          remainingSeconds -= 1;
          if (isMounted) {
            setPollingTimeLeft(remainingSeconds);
          }
          if (remainingSeconds <= 0 && countdownInterval) {
            clearInterval(countdownInterval);
          }
        }, 1000);

        pollInterval = setInterval(async () => {
          const polled = await loadReviewData(token);
          if (polled && polled.status !== "processing") {
            if (pollInterval) clearInterval(pollInterval);
            if (countdownInterval) clearInterval(countdownInterval);
          }
        }, 2000);
      }
    };

    void startLoadingAndPolling();

    return () => {
      isMounted = false;
      if (pollInterval) clearInterval(pollInterval);
      if (countdownInterval) clearInterval(countdownInterval);
    };
  }, [token, tokenChecked, loadReviewData]);

  // Xử lý đổi giá trị entity
  const handleEntityValueChange = (entityId: string, val: string) => {
    setEditableEntities((prev) => ({
      ...prev,
      [entityId]: val,
    }));
  };

  // Thêm dòng entity thủ công
  const handleAddManualEntity = () => {
    setManualEntities((prev) => [
      ...prev,
      { type: "account", value: "", bank: "" },
    ]);
  };

  const handleManualEntityChange = (
    index: number,
    field: keyof ManualNewEntity,
    val: string
  ) => {
    setManualEntities((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: val };
      return next;
    });
  };

  const handleRemoveManualEntity = (index: number) => {
    setManualEntities((prev) => prev.filter((_, i) => i !== index));
  };

  // 4. Gửi xác nhận: PATCH /api/cases/:id action=reporter_confirm
  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !hasConfirmedCheckbox || isSubmitting) return;

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const payloadEntities = Object.entries(editableEntities).map(([entId, val]) => ({
        id: entId,
        value: val.trim(),
      }));

      const payloadNewEntities = manualEntities
        .filter((me) => me.value.trim().length > 0)
        .map((me) => ({
          type: me.type,
          value: me.value.trim(),
          bank: me.bank?.trim() || undefined,
        }));

      const numAmount = amountVnd ? Number(amountVnd.replace(/\D/g, "")) : null;

      const result = await confirmCaseReport({
        caseId: id,
        token,
        entities: payloadEntities,
        newEntities: payloadNewEntities.length > 0 ? payloadNewEntities : undefined,
        ...(numAmount !== null && { amountVnd: numAmount }),
        ...(transactionTime && { transactionTime: transactionTime }),
      });

      if (result.success) {
        setIsConfirmedSuccess(true);
        setReview(result.review);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Lỗi khi xác nhận thông tin");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Trường hợp không có token
  if (tokenChecked && !token) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-danger-bg text-danger">
          <AlertCircle aria-hidden="true" className="size-8" />
        </div>
        <h1 ref={focusResult} tabIndex={-1} aria-live="polite" className="mb-2 text-2xl font-bold text-plum-900">
          Không tìm thấy ca hoặc bạn không có quyền xem
        </h1>
        <p className="mb-6 text-sm text-ink-600">
          Đường dẫn không hợp lệ hoặc phiên báo cáo của bạn đã kết thúc. Vui lòng tạo một báo cáo mới.
        </p>
        <Link
          href="/report"
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-primary-700 focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary focus-visible:ring-[3px] focus-visible:ring-primary-100 motion-reduce:transition-none"
        >
          Tạo báo cáo mới
        </Link>
      </div>
    );
  }

  // Trường hợp đang tải ban đầu
  if (loading) {
    return (
      <div role="status" className="mx-auto max-w-xl px-4 py-20 text-center">
        <Loader2 aria-hidden="true" className="mx-auto mb-3 size-8 text-info motion-safe:animate-spin" />
        <p className="text-sm font-medium text-ink-600">Đang tải thông tin hồ sơ ca...</p>
      </div>
    );
  }

  // Trường hợp đang xử lý AI và đang polling
  if (review?.status === "processing") {
    return (
      <div className="mx-auto my-8 max-w-xl px-4">
        <div className="rounded-2xl border border-line bg-surface p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-bg text-info">
            <Loader2 aria-hidden="true" className="size-8 motion-safe:animate-spin" />
          </div>
          <h1 ref={focusResult} tabIndex={-1} aria-live="polite" className="mb-2 text-2xl font-bold text-plum-900">AI đang phân tích hồ sơ ca</h1>
          <p className="mb-6 text-sm text-ink-600">
            Hệ thống đang trích xuất dữ kiện từ văn bản và hình ảnh. Trang sẽ tự động cập nhật khi hoàn tất (còn {pollingTimeLeft}s).
          </p>
          <div className="mx-auto h-2 w-full max-w-xs overflow-hidden rounded-full bg-line">
            <div
              className="h-full bg-info transition-[width] duration-1000 motion-reduce:transition-none"
              style={{ width: `${Math.max(5, ((30 - pollingTimeLeft) / 30) * 100)}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  // Màn hình hoàn thành sau khi xác nhận thành công
  if (isConfirmedSuccess) {
    return (
      <div className="mx-auto my-8 max-w-xl px-4">
        <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-sm md:p-8">
          <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-bg text-success">
            <ShieldCheck aria-hidden="true" className="size-10" />
          </div>
          <h1 ref={focusResult} tabIndex={-1} aria-live="polite" className="mb-2 text-2xl font-bold text-plum-900">Xác nhận thông tin thành công</h1>
          <p className="mb-4 text-sm text-ink-600">
            Cảm ơn bạn đã đối soát và xác nhận dữ kiện. Hồ sơ đã được chuyển sang trạng thái sẵn sàng để phân tích mạng lưới thủ đoạn.
          </p>
          <div className="mb-6 inline-block rounded-xl border border-line bg-bg p-3 font-mono text-sm text-ink-600">
            Mã hồ sơ ca: <strong className="font-bold text-ink-900">{caseReference(id)}</strong>
          </div>
          <div className="mb-6 rounded-xl border-l-4 border-warning bg-warning-bg p-4 text-left text-sm text-ink-900">
            <strong>Lưu ý:</strong> ScamDesk là môi trường mô phỏng nghiên cứu & luyện tập phòng chống gian lận. Hệ thống không cam kết thu hồi tiền và không thay thế cơ quan chức năng.
          </div>
          <Link
            href="/report"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-primary bg-surface px-4 text-sm font-semibold text-primary transition-colors duration-150 hover:bg-primary-50 hover:text-primary-700 focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary focus-visible:ring-[3px] focus-visible:ring-primary-100 motion-reduce:transition-none"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            Tạo báo cáo khác
          </Link>
        </div>
      </div>
    );
  }

  const isDegraded = review?.degraded || review?.status === "degraded";

  return (
    <div className="mx-auto max-w-3xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-6 md:py-10">
      <ol aria-label="Các bước báo cáo" className="mb-6 grid grid-cols-3 gap-2 rounded-2xl border border-line bg-surface p-4">
        <li className="flex flex-col items-center gap-2 text-center text-xs font-medium text-ink-600 sm:flex-row sm:justify-center sm:text-sm">
          <span aria-label="Hoàn tất" role="img" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-bg text-success">
            <CheckCircle2 aria-hidden="true" className="size-4" />
          </span>
          <span>Gửi nội dung</span>
        </li>
        <li className="flex flex-col items-center gap-2 text-center text-xs font-medium text-ink-600 sm:flex-row sm:justify-center sm:text-sm">
          <span aria-label="Hoàn tất" role="img" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-bg text-success">
            <CheckCircle2 aria-hidden="true" className="size-4" />
          </span>
          <span>AI đọc</span>
        </li>
        <li aria-current="step" className="flex flex-col items-center gap-2 text-center text-xs font-semibold text-primary sm:flex-row sm:justify-center sm:text-sm">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-white">3</span>
          <span>Xác nhận</span>
        </li>
      </ol>
      {/* Header */}
      <div className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <h1 className="text-2xl font-bold leading-8 text-plum-900 md:text-[28px] md:leading-9">
              Kiểm tra & Xác nhận hồ sơ
            </h1>
            <span className="font-mono text-sm text-ink-600">{caseReference(id)}</span>
          </div>
          <p className="text-sm text-ink-600">
            Hãy đối chiếu lại các dữ kiện AI đã trích xuất từ nội dung bạn cung cấp.
          </p>
        </div>
        {review?.status && <StatusBadge status={review.status} />}
      </div>

      {errorMessage && (
        <div
          ref={focusResult} tabIndex={-1} role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border-l-4 border-danger bg-danger-bg p-4 text-sm text-danger"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <div className="min-w-0 break-words">{errorMessage}</div>
        </div>
      )}

      {/* Banner AI degraded */}
      {isDegraded && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border-l-4 border-warning bg-warning-bg p-4">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
          <div className="text-sm">
            <span className="font-bold block mb-1">AI không đọc được đầy đủ dữ liệu</span>
            Hệ thống AI tạm thời không thể nhận diện các trường tự động từ ảnh hoặc nội dung đã gửi. Bạn có thể tự điền các trường chính (số tài khoản, số tiền, số điện thoại) bên dưới để tiếp tục.
          </div>
        </div>
      )}

      {/* Xem lại ảnh đính kèm nếu có trong phiên */}
      {previewImage && (
        <div className="mb-6 rounded-2xl border border-line bg-surface p-5 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-600">
              <ImageIcon aria-hidden="true" className="size-4" />
              Hình ảnh đối chiếu trong phiên
            </span>
          </div>
          <div className="flex max-h-60 items-center justify-center overflow-hidden rounded-xl border border-line bg-bg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImage}
              alt="Hình ảnh đối chiếu"
              className="max-h-60 w-auto object-contain mx-auto"
            />
          </div>
        </div>
      )}

      <form onSubmit={handleConfirmSubmit} className="space-y-4">
        {/* Tóm tắt thủ đoạn */}
        <div className="rounded-2xl border border-primary-100 bg-primary-50 p-5 md:p-6">
          <h2 className="mb-2 text-lg font-semibold text-plum-900">Tóm tắt thủ đoạn nhận diện</h2>
          <p className="break-words text-sm leading-relaxed text-ink-900">
            {review?.summary || "Chưa có bản tóm tắt tự động."}
          </p>
        </div>

        {/* Danh sách định danh trích xuất */}
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm md:p-6">
          <h2 className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-lg font-semibold text-plum-900">
            <span>Danh sách định danh đối tượng (Tài khoản, SĐT, Link)</span>
            <span className="shrink-0 text-xs font-normal text-ink-600">
              {review?.entities.length || 0} định danh
            </span>
          </h2>

          {review?.entities && review.entities.length > 0 ? (
            <div className="grid gap-3">
              {review.entities.map((entity: ReporterReviewEntity) => {
                const isNeedsConfirmation = entity.needs_confirmation;
                return (
                  <div
                    key={entity.id}
                    className={`rounded-xl border p-4 ${isNeedsConfirmation ? "border-warning bg-warning-bg" : "border-line bg-bg"}`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span id={`entity-label-${entity.id}`} className="min-w-0 break-words text-[13px] font-semibold">
                        {entity.type === "account"
                          ? `Số tài khoản${entity.bank ? ` (${entity.bank})` : ""}`
                          : entity.type === "phone"
                            ? "Số điện thoại"
                            : entity.type === "domain"
                              ? "Tên miền website"
                              : "Đường dẫn URL"}
                      </span>
                      {isNeedsConfirmation && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-warning">
                          <AlertTriangle aria-hidden="true" className="size-3 shrink-0" /> Cần đối chiếu kỹ
                        </span>
                      )}
                    </div>

                    {isNeedsConfirmation && (
                      <p id={`entity-warning-${entity.id}`} className="mb-2 text-xs text-ink-900">
                        AI đọc có thể sai chữ số — hãy đối chiếu với ảnh/nội dung gốc trước khi xác nhận.
                      </p>
                    )}

                    <input
                      type="text"
                      value={editableEntities[entity.id] || ""}
                      onChange={(e) => handleEntityValueChange(entity.id, e.target.value)}
                      aria-labelledby={`entity-label-${entity.id}`}
                      aria-describedby={isNeedsConfirmation ? `entity-warning-${entity.id}` : undefined}
                      className={`min-h-12 w-full min-w-0 rounded-xl border bg-surface px-3 font-mono text-sm transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary-100 motion-reduce:transition-none ${isNeedsConfirmation ? "border-warning" : "border-line"}`}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="py-2 text-sm text-ink-600">
              Chưa có định danh nào được trích xuất tự động.
            </p>
          )}

          {/* Form thêm định danh thủ công (khi degraded hoặc muốn bổ sung) */}
          {isDegraded && (
            <div className="mt-4 space-y-3 border-t border-line pt-3">
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <span className="text-[13px] font-semibold">
                  Nhập bổ sung định danh thủ công
                </span>
                <button
                  type="button"
                  onClick={handleAddManualEntity}
                  className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold text-primary transition-colors duration-150 hover:text-primary-700 hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary focus-visible:ring-[3px] focus-visible:ring-primary-100 motion-reduce:transition-none"
                >
                  <Plus aria-hidden="true" className="size-4" /> Thêm định danh
                </button>
              </div>

              {manualEntities.map((me, idx) => (
                <div key={idx} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-line bg-bg p-4">
                  <select
                    value={me.type}
                    onChange={(e) =>
                      handleManualEntityChange(
                        idx,
                        "type",
                        e.target.value as ManualNewEntity["type"]
                      )
                    }
                    aria-label="Loại định danh"
                    className="col-span-2 min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-sm font-semibold transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary-100 motion-reduce:transition-none"
                  >
                    <option value="account">Tài khoản</option>
                    <option value="phone">Số điện thoại</option>
                    <option value="url">URL</option>
                    <option value="domain">Tên miền</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Giá trị định danh (ví dụ DEMO-ACC-0012)"
                    value={me.value}
                    onChange={(e) => handleManualEntityChange(idx, "value", e.target.value)}
                    aria-label="Giá trị định danh"
                    className="min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 font-mono text-sm placeholder:text-ink-600 transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary-100 motion-reduce:transition-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveManualEntity(idx)}
                    aria-label="Xóa định danh"
                    className="flex size-11 items-center justify-center rounded-lg text-danger transition-colors duration-150 hover:bg-danger-bg focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary focus-visible:ring-[3px] focus-visible:ring-primary-100 motion-reduce:transition-none"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Các trường bổ sung: số tiền và thời gian */}
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-sm md:p-6">
          <h2 className="text-lg font-semibold text-plum-900">Thông tin thiệt hại & Thời gian</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block min-w-0">
              <span className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold">
                <DollarSign aria-hidden="true" className="size-4 text-ink-600" /> Số tiền thiệt hại (VND)
              </span>
              <input
                type="text"
                placeholder="Ví dụ: 30,000,000"
                value={amountVnd}
                onChange={(e) => setAmountVnd(e.target.value)}
                className="min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-sm font-semibold tabular-nums placeholder:text-ink-600 transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary-100 motion-reduce:transition-none"
              />
            </label>

            <label className="block min-w-0">
              <span className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold">
                <Clock aria-hidden="true" className="size-4 text-ink-600" /> Thời gian giao dịch
              </span>
              <input
                type="datetime-local"
                value={transactionTime}
                onChange={(e) => setTransactionTime(e.target.value)}
                className="block min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-sm tabular-nums transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-[3px] focus:ring-primary-100 motion-reduce:transition-none"
              />
            </label>
          </div>
        </div>

        {/* Hộp cam kết & Nút xác nhận */}
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm md:p-6">
          <label className="flex min-h-11 cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={hasConfirmedCheckbox}
              onChange={(e) => setHasConfirmedCheckbox(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-primary focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary focus-visible:ring-[3px] focus-visible:ring-primary-100"
            />
            <span className="text-sm leading-normal text-ink-900">
              <strong>Tôi đã kiểm tra kỹ các thông tin:</strong> Các chữ số tài khoản, số điện thoại và dữ kiện trên hoàn toàn khớp với bằng chứng tôi nắm giữ. Tôi hiểu đây là hệ thống phân tích mô phỏng phục vụ đánh giá rủi ro.
            </span>
          </label>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 md:static md:flex md:justify-end md:border-0 md:bg-transparent md:p-0">
          <button
            type="submit"
            disabled={!hasConfirmedCheckbox || isSubmitting}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-primary-700 focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary focus-visible:ring-[3px] focus-visible:ring-primary-100 disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-600 disabled:hover:bg-line motion-reduce:transition-none md:w-auto"
          >
            {isSubmitting ? (
              <>
                <Loader2 aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />
                Đang gửi xác nhận...
              </>
            ) : (
              <>
                <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
                Xác nhận thông tin & Gửi phân tích
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
