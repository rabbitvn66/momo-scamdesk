/**
 * @file cleanup-files.ts
 * @description Script định kỳ dọn dẹp ảnh đính kèm đã hết hạn lưu trữ (delete_after).
 * Chạy lệnh: `pnpm cleanup:files`
 */

export async function cleanupExpiredFiles(): Promise<void> {
  console.log("=== DỌN DẸP TỆP ĐÍNH KÈM HẾT HẠN ===");
}

if (require.main === module) {
  cleanupExpiredFiles().catch(console.error);
}
