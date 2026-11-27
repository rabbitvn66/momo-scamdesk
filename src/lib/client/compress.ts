/**
 * @file compress.ts
 * @description Tiện ích nén ảnh phía client bằng HTML5 Canvas (W9, Task T5).
 * - Cạnh dài tối đa: 1600px.
 * - Định dạng xuất: image/jpeg.
 * - Chất lượng khởi điểm: 0.8, lặp giảm dần nếu tệp vượt quá maxBytes.
 * - Mặc định giới hạn: 2 MB (2,097,152 bytes).
 */

export const DEFAULT_MAX_UPLOAD_BYTES = 2097152; // 2 MB
export const MAX_DIMENSION = 1600;

export interface CompressionResult {
  blob: Blob;
  originalSize: number;
  compressedSize: number;
  width: number;
  height: number;
  qualityUsed: number;
}

/**
 * Kiểm tra xem tệp có phải định dạng ảnh được hỗ trợ hay không (PNG hoặc JPEG)
 */
export function isSupportedImageFile(file: File): boolean {
  if (!file || !file.type) return false;
  const mime = file.type.toLowerCase();
  return mime === "image/png" || mime === "image/jpeg" || mime === "image/jpg";
}

/**
 * Format kích thước byte sang chuỗi hiển thị dễ đọc (KB, MB)
 */
export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Tính toán kích thước mới giữ nguyên tỉ lệ khung hình (cạnh dài <= maxDimension)
 */
export function calculateTargetDimensions(
  width: number,
  height: number,
  maxDimension = MAX_DIMENSION
): { width: number; height: number } {
  if (width <= maxDimension && height <= maxDimension) {
    return { width, height };
  }

  if (width > height) {
    const ratio = height / width;
    return {
      width: maxDimension,
      height: Math.round(maxDimension * ratio),
    };
  } else {
    const ratio = width / height;
    return {
      width: Math.round(maxDimension * ratio),
      height: maxDimension,
    };
  }
}

/**
 * Nén tệp ảnh phía client bằng canvas
 */
export async function compressImageClient(
  file: File,
  maxBytes = DEFAULT_MAX_UPLOAD_BYTES
): Promise<CompressionResult> {
  const originalSize = file.size;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Tệp không phải là hình ảnh hợp lệ"));
      img.onload = async () => {
        const { width, height } = calculateTargetDimensions(img.width, img.height);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          return reject(new Error("Trình duyệt không hỗ trợ xử lý Canvas 2D"));
        }

        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.8;
        let blob: Blob | null = null;

        // Lặp giảm chất lượng nếu kích thước vượt quá giới hạn
        while (quality >= 0.4) {
          blob = await new Promise<Blob | null>((res) =>
            canvas.toBlob((b) => res(b), "image/jpeg", quality)
          );

          if (blob && blob.size <= maxBytes) {
            break;
          }
          quality = Number((quality - 0.1).toFixed(1));
        }

        if (!blob) {
          return reject(new Error("Lỗi nén ảnh qua Canvas"));
        }

        resolve({
          blob,
          originalSize,
          compressedSize: blob.size,
          width,
          height,
          qualityUsed: quality,
        });
      };

      img.src = reader.result as string;
    };

    reader.readAsDataURL(file);
  });
}
