import { markAllExpiredFiles } from "@/lib/db/queries/caseFiles";
import { audit } from "@/lib/audit";

/**
 * @file cleanup-files.ts
 * @description Script định kỳ dọn dẹp ảnh đính kèm đã hết hạn lưu trữ (delete_after < now).
 * Xóa dữ liệu nhị phân (data = NULL, deleted_at = now) để giải phóng dung lượng và bảo mật.
 * Chạy lệnh: `npm run cleanup:files`
 */

export async function cleanupExpiredFiles(): Promise<number> {
  const count = await markAllExpiredFiles();

  await audit({
    actor: "system",
    action: "cleanup_files",
    targetType: "case_files",
    targetId: "batch",
    detail: { count },
  });

  return count;
}

if (require.main === module) {
  cleanupExpiredFiles()
    .then((count) => {
      // Script CLI - ghi thông báo hoàn thành
      process.stdout.write(`Đã dọn dẹp ${count} tệp đính kèm đã hết hạn lưu trữ.\n`);
      process.exit(0);
    })
    .catch((err) => {
      process.stderr.write(`Lỗi dọn dẹp tệp: ${String(err)}\n`);
      process.exit(1);
    });
}
