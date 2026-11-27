import { describe, it, expect } from "vitest";
import {
  validateImageUpload,
  detectImageMagicBytes,
  mapUploadErrorCodeToHttp,
} from "../lib/uploads/validate";

describe("Upload Validation & Magic Bytes (validate.ts)", () => {
  // Mock buffers
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
  const fakeExeHeader = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]); // MZ executable

  it("detectImageMagicBytes nhận diện chính xác PNG và JPEG", () => {
    expect(detectImageMagicBytes(pngHeader)).toBe("image/png");
    expect(detectImageMagicBytes(jpegHeader)).toBe("image/jpeg");
    expect(detectImageMagicBytes(fakeExeHeader)).toBeNull();
    expect(detectImageMagicBytes(Buffer.from([0x00, 0x01]))).toBeNull();
  });

  it("Chấp nhận ảnh PNG hợp lệ với declaredMime phù hợp", () => {
    const result = validateImageUpload({
      declaredMime: "image/png",
      bytes: pngHeader,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.mimeType).toBe("image/png");
      expect(result.sizeBytes).toBe(pngHeader.length);
    }
  });

  it("Chấp nhận ảnh JPEG hợp lệ với declaredMime là image/jpeg hoặc image/jpg", () => {
    const result1 = validateImageUpload({
      declaredMime: "image/jpeg",
      bytes: jpegHeader,
    });
    expect(result1.ok).toBe(true);

    const result2 = validateImageUpload({
      declaredMime: "image/jpg",
      bytes: jpegHeader,
    });
    expect(result2.ok).toBe(true);
  });

  it("Từ chối tệp rỗng (empty)", () => {
    const result = validateImageUpload({
      declaredMime: "image/png",
      bytes: Buffer.from([]),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("empty");
    }
  });

  it("Từ chối tệp vượt quá maxBytes (too_large)", () => {
    const result = validateImageUpload({
      declaredMime: "image/png",
      bytes: pngHeader,
      maxBytes: 5, // nhỏ hơn độ dài pngHeader (10 bytes)
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("too_large");
    }
  });

  it("Từ chối định dạng không phải PNG/JPEG (bad_type) kể cả khi client khai man Content-Type", () => {
    const result = validateImageUpload({
      declaredMime: "image/png", // client khai man
      bytes: fakeExeHeader,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("bad_type");
    }
  });

  it("Phát hiện lệch định dạng giữa declaredMime và magic bytes thực tế (mismatch)", () => {
    const result = validateImageUpload({
      declaredMime: "image/jpeg", // khai là jpeg nhưng ruột là png
      bytes: pngHeader,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("mismatch");
    }
  });

  it("Ánh xạ đúng mã lỗi upload sang mã lỗi HTTP chuẩn", () => {
    expect(mapUploadErrorCodeToHttp("too_large")).toBe("too_large");
    expect(mapUploadErrorCodeToHttp("bad_type")).toBe("bad_type");
    expect(mapUploadErrorCodeToHttp("empty")).toBe("invalid_input");
    expect(mapUploadErrorCodeToHttp("mismatch")).toBe("invalid_input");
  });
});
