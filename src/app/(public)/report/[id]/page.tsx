"use client";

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
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-slate-100 text-slate-500 mx-auto flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold text-slate-800 mb-2">
          Không tìm thấy ca hoặc bạn không có quyền xem
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Đường dẫn không hợp lệ hoặc phiên báo cáo của bạn đã kết thúc. Vui lòng tạo một báo cáo mới.
        </p>
        <Link
          href="/report"
          className="inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
        >
          Tạo báo cáo mới
        </Link>
      </div>
    );
  }

  // Trường hợp đang tải ban đầu
  if (loading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-3" />
        <p className="text-sm font-medium text-slate-600">Đang tải thông tin hồ sơ ca...</p>
      </div>
    );
  }

  // Trường hợp đang xử lý AI và đang polling
  if (review?.status === "processing") {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center bg-white rounded-xl border p-8 shadow-sm my-8">
        <div className="w-16 h-16 rounded-full bg-blue-50 text-blue-600 mx-auto flex items-center justify-center mb-4">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 mb-2">AI đang phân tích hồ sơ ca</h1>
        <p className="text-sm text-slate-600 mb-6">
          Hệ thống đang trích xuất dữ kiện từ văn bản và hình ảnh. Trang sẽ tự động cập nhật khi hoàn tất (còn {pollingTimeLeft}s).
        </p>
        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden max-w-xs mx-auto">
          <div
            className="bg-blue-600 h-full transition-all duration-1000"
            style={{ width: `${Math.max(5, ((30 - pollingTimeLeft) / 30) * 100)}%` }}
          />
        </div>
      </div>
    );
  }

  // Màn hình hoàn thành sau khi xác nhận thành công
  if (isConfirmedSuccess) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center my-8">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center mb-4">
          <ShieldCheck className="w-10 h-10" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">Xác nhận thông tin thành công</h1>
        <p className="text-sm text-slate-600 mb-4">
          Cảm ơn bạn đã đối soát và xác nhận dữ kiện. Hồ sơ đã được chuyển sang trạng thái sẵn sàng để phân tích mạng lưới thủ đoạn.
        </p>

        <div className="p-4 rounded-lg bg-slate-100 border text-slate-700 text-sm font-mono inline-block mb-6">
          Mã hồ sơ ca: <strong className="text-slate-900 font-bold">{id.slice(0, 8)}</strong>
        </div>

        <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs text-left mb-6">
          <strong>Lưu ý:</strong> ScamDesk là môi trường mô phỏng nghiên cứu & luyện tập phòng chống gian lận. Hệ thống không cam kết thu hồi tiền và không thay thế cơ quan chức năng.
        </div>

        <div className="flex justify-center gap-3">
          <Link
            href="/report"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <RotateCcw className="w-4 h-4" />
            Tạo báo cáo khác
          </Link>
        </div>
      </div>
    );
  }

  const isDegraded = review?.degraded || review?.status === "degraded";

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Kiểm tra & Xác nhận hồ sơ
            </h1>
            <span className="text-sm font-mono text-slate-500">#{id.slice(0, 8)}</span>
          </div>
          <p className="text-sm text-slate-500">
            Hãy đối chiếu lại các dữ kiện AI đã trích xuất từ nội dung bạn cung cấp.
          </p>
        </div>
        {review?.status && <StatusBadge status={review.status} />}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-600 mt-0.5" />
          <div>{errorMessage}</div>
        </div>
      )}

      {/* Banner AI degraded */}
      {isDegraded && (
        <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-3 shadow-sm">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
          <div className="text-sm">
            <span className="font-bold block mb-1">AI không đọc được đầy đủ dữ liệu</span>
            Hệ thống AI tạm thời không thể nhận diện các trường tự động từ ảnh hoặc nội dung đã gửi. Bạn có thể tự điền các trường chính (số tài khoản, số tiền, số điện thoại) bên dưới để tiếp tục.
          </div>
        </div>
      )}

      {/* Xem lại ảnh đính kèm nếu có trong phiên */}
      {previewImage && (
        <div className="mb-6 p-4 rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-slate-400" />
              Hình ảnh đối chiếu trong phiên
            </span>
          </div>
          <div className="max-h-60 overflow-hidden rounded-lg border bg-slate-50 flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImage}
              alt="Hình ảnh đối chiếu"
              className="max-h-60 w-auto object-contain mx-auto"
            />
          </div>
        </div>
      )}

      <form onSubmit={handleConfirmSubmit} className="space-y-6">
        {/* Tóm tắt thủ đoạn */}
        <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800 mb-2">Tóm tắt thủ đoạn nhận diện</h2>
          <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
            {review?.summary || "Chưa có bản tóm tắt tự động."}
          </p>
        </div>

        {/* Danh sách định danh trích xuất */}
        <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800 mb-3 flex items-center justify-between">
            <span>Danh sách định danh đối tượng (Tài khoản, SĐT, Link)</span>
            <span className="text-xs text-slate-400 font-normal">
              {review?.entities.length || 0} định danh
            </span>
          </h2>

          {review?.entities && review.entities.length > 0 ? (
            <div className="space-y-4">
              {review.entities.map((entity: ReporterReviewEntity) => {
                const isNeedsConfirmation = entity.needs_confirmation;
                return (
                  <div
                    key={entity.id}
                    className={`p-3.5 rounded-lg border transition-colors ${isNeedsConfirmation
                        ? "border-amber-300 bg-amber-50/50"
                        : "border-slate-200 bg-white"
                      }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                        {entity.type === "account"
                          ? `Số tài khoản${entity.bank ? ` (${entity.bank})` : ""}`
                          : entity.type === "phone"
                            ? "Số điện thoại"
                            : entity.type === "domain"
                              ? "Tên miền website"
                              : "Đường dẫn URL"}
                      </span>
                      {isNeedsConfirmation && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                          <AlertTriangle className="w-3 h-3 text-amber-600" /> Cần đối chiếu kỹ
                        </span>
                      )}
                    </div>

                    {isNeedsConfirmation && (
                      <p className="text-xs text-amber-800 mb-2">
                        AI đọc có thể sai chữ số — hãy đối chiếu với ảnh/nội dung gốc trước khi xác nhận.
                      </p>
                    )}

                    <input
                      type="text"
                      value={editableEntities[entity.id] || ""}
                      onChange={(e) => handleEntityValueChange(entity.id, e.target.value)}
                      className={`w-full p-2.5 text-sm font-mono rounded-md border focus:ring-2 focus:ring-blue-500 focus:outline-none ${isNeedsConfirmation
                          ? "border-amber-300 bg-white focus:border-amber-500"
                          : "border-slate-300 bg-white focus:border-blue-500"
                        }`}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-500 italic py-2">
              Chưa có định danh nào được trích xuất tự động.
            </p>
          )}

          {/* Form thêm định danh thủ công (khi degraded hoặc muốn bổ sung) */}
          {isDegraded && (
            <div className="mt-4 pt-4 border-t">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700">
                  Nhập bổ sung định danh thủ công
                </span>
                <button
                  type="button"
                  onClick={handleAddManualEntity}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm định danh
                </button>
              </div>

              {manualEntities.map((me, idx) => (
                <div key={idx} className="flex gap-2 items-center mb-2">
                  <select
                    value={me.type}
                    onChange={(e) =>
                      handleManualEntityChange(
                        idx,
                        "type",
                        e.target.value as ManualNewEntity["type"]
                      )
                    }
                    className="p-2 border rounded text-xs bg-white"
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
                    className="flex-1 p-2 border rounded text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveManualEntity(idx)}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Các trường bổ sung: số tiền và thời gian */}
        <div className="p-5 rounded-xl border border-slate-200 bg-white shadow-sm space-y-4">
          <h2 className="text-sm font-semibold text-slate-800">Thông tin thiệt hại & Thời gian</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-slate-400" /> Số tiền thiệt hại (VND)
              </label>
              <input
                type="text"
                placeholder="Ví dụ: 30,000,000"
                value={amountVnd}
                onChange={(e) => setAmountVnd(e.target.value)}
                className="w-full p-2.5 text-sm rounded-md border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" /> Thời gian giao dịch
              </label>
              <input
                type="datetime-local"
                value={transactionTime}
                onChange={(e) => setTransactionTime(e.target.value)}
                className="w-full p-2.5 text-sm rounded-md border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Hộp cam kết & Nút xác nhận */}
        <div className="p-5 rounded-xl border border-slate-200 bg-slate-50 space-y-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={hasConfirmedCheckbox}
              onChange={(e) => setHasConfirmedCheckbox(e.target.checked)}
              className="mt-1 w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
            />
            <span className="text-xs sm:text-sm text-slate-700 leading-normal">
              <strong>Tôi đã kiểm tra kỹ các thông tin:</strong> Các chữ số tài khoản, số điện thoại và dữ kiện trên hoàn toàn khớp với bằng chứng tôi nắm giữ. Tôi hiểu đây là hệ thống phân tích mô phỏng phục vụ đánh giá rủi ro.
            </span>
          </label>

          <button
            type="submit"
            disabled={!hasConfirmedCheckbox || isSubmitting}
            className={`w-full py-3 px-4 rounded-lg text-sm font-semibold text-white transition-all flex items-center justify-center gap-2 ${hasConfirmedCheckbox && !isSubmitting
                ? "bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                : "bg-slate-300 cursor-not-allowed"
              }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang gửi xác nhận...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                Xác nhận thông tin & Gửi phân tích
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
