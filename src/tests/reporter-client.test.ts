import { describe, it, expect } from "vitest";
import {
  formatFileSize,
  calculateTargetDimensions,
  isSupportedImageFile,
} from "@/lib/client/compress";
import { mapApiErrorToMessage } from "@/lib/client/api";

describe("Reporter Client Compress Helpers", () => {
  it("formatFileSize formats bytes, KB, and MB accurately", () => {
    expect(formatFileSize(0)).toBe("0 B");
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(1024)).toBe("1.0 KB");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(1048576)).toBe("1.00 MB");
    expect(formatFileSize(2621440)).toBe("2.50 MB");
  });

  it("calculateTargetDimensions preserves aspect ratio when exceeding max dimension", () => {
    // Under max dimension (1600)
    expect(calculateTargetDimensions(800, 600, 1600)).toEqual({
      width: 800,
      height: 600,
    });

    // Square exceeding 1600
    expect(calculateTargetDimensions(2000, 2000, 1600)).toEqual({
      width: 1600,
      height: 1600,
    });

    // Landscape 3200x1600 -> 1600x800
    expect(calculateTargetDimensions(3200, 1600, 1600)).toEqual({
      width: 1600,
      height: 800,
    });

    // Portrait 1000x3000 -> 533x1600
    const portrait = calculateTargetDimensions(1000, 3000, 1600);
    expect(portrait.height).toBe(1600);
    expect(portrait.width).toBe(Math.round((1000 * 1600) / 3000));
  });

  it("isSupportedImageFile validates MIME types and filenames correctly", () => {
    const pngFile = new File(["dummy"], "photo.png", { type: "image/png" });
    const jpegFile = new File(["dummy"], "doc.jpeg", { type: "image/jpeg" });
    const jpgFile = new File(["dummy"], "doc.jpg", { type: "image/jpeg" });
    const gifFile = new File(["dummy"], "animation.gif", { type: "image/gif" });
    const pdfFile = new File(["dummy"], "file.pdf", { type: "application/pdf" });

    expect(isSupportedImageFile(pngFile)).toBe(true);
    expect(isSupportedImageFile(jpegFile)).toBe(true);
    expect(isSupportedImageFile(jpgFile)).toBe(true);
    expect(isSupportedImageFile(gifFile)).toBe(false);
    expect(isSupportedImageFile(pdfFile)).toBe(false);
  });
});

describe("mapApiErrorToMessage", () => {
  it("prioritizes server error message when provided", () => {
    const msg = mapApiErrorToMessage(400, {
      error: { code: "invalid_input", message: "Văn bản vượt quá độ dài quy định" },
    });
    expect(msg).toBe("Văn bản vượt quá độ dài quy định");
  });

  it("falls back to appropriate friendly Vietnamese messages for standard HTTP status codes", () => {
    expect(mapApiErrorToMessage(400)).toContain("Dữ liệu gửi lên không hợp lệ");
    expect(mapApiErrorToMessage(401)).toContain("không có quyền");
    expect(mapApiErrorToMessage(404)).toContain("Không tìm thấy hồ sơ ca");
    expect(mapApiErrorToMessage(413)).toContain("vượt quá giới hạn");
    expect(mapApiErrorToMessage(415)).toContain("không được hỗ trợ");
    expect(mapApiErrorToMessage(429)).toContain("quá nhiều yêu cầu");
    expect(mapApiErrorToMessage(503)).toContain("tạm thời gián đoạn");
    expect(mapApiErrorToMessage(500)).toContain("kết nối với máy chủ");
  });
});
