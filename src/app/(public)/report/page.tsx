"use client";

import { useResultFocus } from "@/lib/client/use-result-focus";

import React, { useState, useRef, ChangeEvent, DragEvent, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  compressImageClient,
  isSupportedImageFile,
  formatFileSize,
  DEFAULT_MAX_UPLOAD_BYTES,
} from "@/lib/client/compress";
import { submitCaseReport } from "@/lib/client/api";
import { SAMPLE_POLICE_CHAT } from "@/components/report/SamplePoliceChat";
import { colorTransition, controlFocus, primaryButton, secondaryButton } from "@/components/ui/button-styles";
import {
  AlertCircle,
  Upload,
  FileText,
  Image as ImageIcon,
  X,
  Loader2,
  ShieldAlert,
} from "lucide-react";

const MAX_TEXT_LENGTH = 5000;
const REPORT_STEPS = ["Gửi nội dung", "AI đọc", "Xác nhận"];

type SubmitStep = "idle" | "uploading" | "analyzing";

export default function ReportPage() {
  const router = useRouter();

  const [text, setText] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [originalSize, setOriginalSize] = useState<number>(0);
  const [compressedSize, setCompressedSize] = useState<number>(0);
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [step, setStep] = useState<SubmitStep>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const focusResult = useResultFocus(errorMessage);

  // Xử lý nén ảnh khi chọn file
  const handleProcessImage = async (file: File) => {
    setErrorMessage(null);

    if (!isSupportedImageFile(file)) {
      setErrorMessage("Định dạng tệp không được hỗ trợ. Chỉ chấp nhận ảnh PNG hoặc JPEG.");
      return;
    }

    try {
      setIsCompressing(true);
      setSelectedFile(file);
      setOriginalSize(file.size);

      const result = await compressImageClient(file, DEFAULT_MAX_UPLOAD_BYTES);
      setCompressedBlob(result.blob);
      setCompressedSize(result.compressedSize);

      const url = URL.createObjectURL(result.blob);
      setPreviewUrl(url);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Lỗi xử lý hình ảnh");
      handleClearImage();
    } finally {
      setIsCompressing(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleProcessImage(file);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleProcessImage(file);
    }
  };

  const handleClearImage = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setCompressedBlob(null);
    setOriginalSize(0);
    setCompressedSize(0);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFillExample = () => {
    setText(SAMPLE_POLICE_CHAT);
    setErrorMessage(null);
  };

  const handleCancel = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setStep("idle");
    setErrorMessage("Yêu cầu gửi báo cáo đã được hủy.");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const hasText = text.trim().length > 0;
    const hasImage = Boolean(compressedBlob);

    if (!hasText && !hasImage) {
      setErrorMessage("Vui lòng cung cấp nội dung văn bản hoặc đính kèm một tệp hình ảnh.");
      return;
    }

    if (text.length > MAX_TEXT_LENGTH) {
      setErrorMessage(`Nội dung văn bản vượt quá giới hạn cho phép (${MAX_TEXT_LENGTH} ký tự).`);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;

    try {
      setStep("uploading");

      // Chuyển sang bước phân tích sau một khoảng ngắn để phản ánh tiến trình thật
      timer = setTimeout(() => {
        setStep("analyzing");
      }, 1200);

      const response = await submitCaseReport({
        text: hasText ? text : undefined,
        imageBlob: compressedBlob || undefined,
        signal: controller.signal,
      });

      clearTimeout(timer);

      // Lưu access_token và ảnh xem trước vào sessionStorage theo khóa case:<id>
      if (typeof window !== "undefined") {
        sessionStorage.setItem(`case:${response.id}`, response.access_token);
        if (previewUrl) {
          // Lưu ảnh xem trước tạm thời để màn hình review hiển thị đối chiếu
          sessionStorage.setItem(`case_preview:${response.id}`, previewUrl);
        }
      }

      // Điều hướng sang trang xem lại
      router.push(`/report/${response.id}`);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      setErrorMessage(err instanceof Error ? err.message : "Đã xảy ra lỗi khi gửi báo cáo.");
      setStep("idle");
    } finally {
      clearTimeout(timer);
      abortControllerRef.current = null;
    }
  };

  const isSubmitting = step !== "idle";
  const canSubmit = (text.trim().length > 0 || Boolean(compressedBlob)) && !isSubmitting && !isCompressing;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-10">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm md:p-6">
        <ol aria-label="Các bước báo cáo" className="grid grid-cols-3 gap-2 border-b border-line pb-5">
          {REPORT_STEPS.map((label, index) => (
            <li
              key={label}
              aria-current={index === 0 ? "step" : undefined}
              className="flex flex-col items-center gap-2 text-center text-xs font-medium text-ink-600 sm:flex-row sm:justify-center sm:text-sm"
            >
              <span className={`flex size-7 shrink-0 items-center justify-center rounded-full font-semibold ${index === 0 ? "bg-primary text-white" : "bg-bg"}`}>
                {index + 1}
              </span>
              <span className={index === 0 ? "font-semibold text-primary" : undefined}>{label}</span>
            </li>
          ))}
        </ol>

        <div className="mb-4 mt-5 flex flex-wrap items-start justify-between gap-x-4">
          <div className="min-w-0 flex-1 basis-64">
            <h1 className="text-2xl font-bold leading-8 text-plum-900 md:text-[28px] md:leading-9">
              Báo cáo tình huống lừa đảo
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              Cung cấp nội dung cuộc trò chuyện, tin nhắn hoặc ảnh chụp biên lai giao dịch.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFillExample}
            disabled={isSubmitting}
            className={`min-h-11 rounded-lg text-sm font-medium text-primary underline underline-offset-4 hover:text-primary-700 disabled:cursor-not-allowed disabled:text-ink-600 ${colorTransition} ${controlFocus}`}
          >
            Điền ví dụ
          </button>
        </div>

        <div className="mb-5 flex items-start gap-3 rounded-xl border-l-4 border-warning bg-warning-bg p-4 text-sm text-ink-900">
          <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
          <div>
            <p className="mb-0.5 font-semibold">Lưu ý bảo mật &amp; Dữ liệu mô phỏng:</p>
            <p>
              Chỉ nhập dữ liệu mẫu synthetic (định danh <code className="font-semibold">DEMO-*</code>, tên miền{" "}
              <code className="font-semibold">.example</code>). Tuyệt đối không nhập thông tin cá nhân hoặc tài khoản thật của bạn.
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            ref={focusResult} tabIndex={-1} role="alert"
            aria-live="polite"
            className="mb-5 flex items-center gap-3 rounded-xl border-l-4 border-danger bg-danger-bg px-4 py-2 text-sm text-danger"
          >
            <AlertCircle aria-hidden="true" className="size-5 shrink-0" />
            <div className="min-w-0 flex-1 break-words">{errorMessage}</div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className={`flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface ${colorTransition} ${controlFocus}`}
              aria-label="Đóng thông báo"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="report-text" className="mb-1.5 block text-[13px] font-semibold">
              Nội dung sự việc / Lời khai người báo cáo
            </label>
            <textarea
              id="report-text"
              rows={6}
              disabled={isSubmitting}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Dán nội dung tin nhắn đe dọa, kịch bản cuộc gọi hoặc mô tả chi tiết: Đối tượng tự xưng cán bộ điều tra yêu cầu chuyển 30,000,000 VND vào tài khoản DEMO-ACC-0012..."
              aria-describedby="report-text-count"
              className={`block w-full rounded-xl border border-line bg-surface p-3 text-sm placeholder:text-ink-600 focus:border-primary disabled:cursor-not-allowed disabled:bg-bg ${colorTransition} ${controlFocus}`}
            />
            <p
              id="report-text-count"
              className={`mt-1 text-right text-xs tabular-nums ${text.length > MAX_TEXT_LENGTH ? "font-bold text-danger" : "text-ink-600"}`}
            >
              {text.length}/{MAX_TEXT_LENGTH} ký tự
            </p>
          </div>

          <div>
            <p id="report-image-label" className="mb-1.5 text-[13px] font-semibold">
              Hình ảnh đính kèm (Biên lai / Ảnh chụp tin nhắn)
            </p>
            {!selectedFile ? (
              <div onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
                <label
                  className={`flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-4 text-center focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary-100 ${colorTransition} ${
                    isSubmitting
                      ? "cursor-not-allowed border-line bg-bg"
                      : isDragging
                        ? "cursor-pointer border-primary bg-primary-100"
                        : "cursor-pointer border-primary-500 bg-primary-50 hover:bg-primary-100"
                  }`}
                >
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept="image/png,image/jpeg,image/jpg"
                    aria-labelledby="report-image-label"
                    aria-describedby="report-image-hint"
                    className="sr-only"
                    disabled={isSubmitting}
                  />
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary-100 text-primary">
                    <Upload aria-hidden="true" className="size-5" />
                  </span>
                  <span className="text-sm text-ink-600">
                    <span className="font-semibold text-primary underline underline-offset-4">Nhấp để tải ảnh lên</span>{" "}
                    hoặc kéo thả vào đây
                  </span>
                  <span id="report-image-hint" className="text-xs text-ink-600">
                    Chấp nhận PNG, JPEG (Tự động nén dưới 2MB, cạnh dài tối đa 1600px)
                  </span>
                </label>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg p-3 sm:gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface">
                    {previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={previewUrl} alt="Xem trước" className="size-full object-cover" />
                    ) : (
                      <ImageIcon aria-hidden="true" className="size-6 text-ink-600" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{selectedFile.name}</p>
                    <div className="mt-0.5 text-xs text-ink-600">
                      {isCompressing ? (
                        <span className="inline-flex items-center gap-1 text-info">
                          <Loader2 aria-hidden="true" className="size-3 shrink-0 motion-safe:animate-spin" /> Đang nén ảnh...
                        </span>
                      ) : (
                        <span>
                          Gốc: <strong>{formatFileSize(originalSize)}</strong> &rarr; Nén:{" "}
                          <strong className="text-success">{formatFileSize(compressedSize)}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {!isSubmitting && (
                  <button
                    type="button"
                    onClick={handleClearImage}
                    className={`flex size-11 shrink-0 items-center justify-center rounded-lg text-danger hover:bg-danger-bg ${colorTransition} ${controlFocus}`}
                    aria-label="Xóa ảnh"
                  >
                    <X aria-hidden="true" className="size-5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {isSubmitting && (
            <div role="status" className="flex items-center gap-3 rounded-xl border border-line bg-bg p-3 text-sm font-medium text-info">
              <Loader2 aria-hidden="true" className="size-5 shrink-0 motion-safe:animate-spin" />
              <span>
                {step === "uploading" ? "Đang tải lên dữ liệu ca..." : "AI đang đọc và phân tích nội dung..."}
              </span>
            </div>
          )}

          <div className="flex items-stretch gap-2 sm:justify-end">
            <button
              type="submit"
              disabled={!canSubmit}
              className={`min-w-0 flex-1 sm:flex-none ${primaryButton}`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />
                  Đang xử lý hồ sơ...
                </>
              ) : (
                <>
                  <FileText aria-hidden="true" className="size-4 shrink-0" />
                  Gửi thông tin để AI phân tích
                </>
              )}
            </button>
            {isSubmitting && (
              <button type="button" onClick={handleCancel} className={secondaryButton}>
                Hủy
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
