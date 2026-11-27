"use client";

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
import {
  AlertCircle,
  Upload,
  FileText,
  Image as ImageIcon,
  X,
  Loader2,
  Sparkles,
  ShieldAlert,
} from "lucide-react";

const MAX_TEXT_LENGTH = 5000;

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

    try {
      setStep("uploading");

      // Chuyển sang bước phân tích sau một khoảng ngắn để phản ánh tiến trình thật
      const timer = setTimeout(() => {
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
      abortControllerRef.current = null;
    }
  };

  const isSubmitting = step !== "idle";
  const canSubmit = (text.trim().length > 0 || Boolean(compressedBlob)) && !isSubmitting && !isCompressing;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Banner thông báo dữ liệu mẫu */}
      <div className="mb-6 p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
        <div>
          <span className="font-semibold block mb-0.5">Lưu ý bảo mật & Dữ liệu mô phỏng:</span>
          Chỉ nhập dữ liệu mẫu synthetic (định danh <code className="bg-amber-100 px-1 py-0.5 rounded text-xs font-mono font-bold">DEMO-*</code>, tên miền <code className="bg-amber-100 px-1 py-0.5 rounded text-xs font-mono font-bold">.example</code>). Tuyệt đối không nhập thông tin cá nhân hoặc tài khoản thật của bạn.
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Báo cáo tình huống lừa đảo</h1>
            <p className="text-sm text-slate-500 mt-1">
              Cung cấp nội dung cuộc trò chuyện, tin nhắn hoặc ảnh chụp biên lai giao dịch.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFillExample}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors self-start"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600" />
            Điền dữ liệu ví dụ
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            aria-live="polite"
            className="mb-6 p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-600 mt-0.5" />
            <div className="flex-1">{errorMessage}</div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-rose-500 hover:text-rose-700"
              aria-label="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Ô nhập văn bản */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <label htmlFor="report-text" className="block text-sm font-medium text-slate-800">
                Nội dung sự việc / Lời khai người báo cáo
              </label>
              <span
                className={`text-xs ${
                  text.length > MAX_TEXT_LENGTH ? "text-rose-600 font-bold" : "text-slate-400"
                }`}
              >
                {text.length}/{MAX_TEXT_LENGTH} ký tự
              </span>
            </div>
            <textarea
              id="report-text"
              rows={6}
              disabled={isSubmitting}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Dán nội dung tin nhắn đe dọa, kịch bản cuộc gọi hoặc mô tả chi tiết: Đối tượng tự xưng cán bộ điều tra yêu cầu chuyển 30,000,000 VND vào tài khoản DEMO-ACC-0012..."
              className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          {/* Vùng tải lên & nén ảnh */}
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-1.5">
              Hình ảnh đính kèm (Biên lai / Ảnh chụp tin nhắn)
            </label>

            {!selectedFile ? (
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => !isSubmitting && fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                  isDragging
                    ? "border-blue-500 bg-blue-50"
                    : "border-slate-300 hover:border-slate-400 hover:bg-slate-50"
                } ${isSubmitting ? "opacity-60 cursor-not-allowed" : ""}`}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/png,image/jpeg,image/jpg"
                  className="hidden"
                  disabled={isSubmitting}
                />
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-sm font-medium text-blue-600 hover:underline">
                      Nhấp để tải ảnh lên
                    </span>
                    <span className="text-sm text-slate-500"> hoặc kéo thả vào đây</span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Chấp nhận PNG, JPEG (Tự động nén dưới 2MB, cạnh dài tối đa 1600px)
                  </p>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="w-12 h-12 rounded-lg bg-slate-200 flex-shrink-0 flex items-center justify-center overflow-hidden border">
                    {previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={previewUrl} alt="Xem trước" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-slate-500" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{selectedFile.name}</p>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                      {isCompressing ? (
                        <span className="inline-flex items-center gap-1 text-blue-600">
                          <Loader2 className="w-3 h-3 animate-spin" /> Đang nén ảnh...
                        </span>
                      ) : (
                        <span>
                          Gốc: <strong>{formatFileSize(originalSize)}</strong> &rarr; Nén:{" "}
                          <strong className="text-emerald-600">{formatFileSize(compressedSize)}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!isSubmitting && (
                  <button
                    type="button"
                    onClick={handleClearImage}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded-md hover:bg-white transition-colors"
                    aria-label="Xóa ảnh"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Trạng thái tiến trình gửi thật */}
          {isSubmitting && (
            <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                <span className="text-sm font-medium">
                  {step === "uploading" ? "Đang tải lên dữ liệu ca..." : "AI đang đọc và phân tích nội dung..."}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCancel}
                className="px-2.5 py-1 text-xs font-medium text-rose-700 bg-white border border-rose-300 rounded hover:bg-rose-50 transition-colors"
              >
                Hủy bỏ
              </button>
            </div>
          )}

          {/* Nút Submit */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={!canSubmit}
              className={`w-full py-3 px-4 rounded-lg text-sm font-semibold text-white transition-all flex items-center justify-center gap-2 ${
                canSubmit
                  ? "bg-blue-600 hover:bg-blue-700 shadow-sm"
                  : "bg-slate-300 cursor-not-allowed"
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Đang xử lý hồ sơ...
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  Gửi thông tin để AI phân tích
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
