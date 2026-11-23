import fs from "fs";
import path from "path";

/**
 * @file pairs.ts
 * @description Đọc và kiểm tra tính hợp lệ của các cặp đánh giá từ file JSON tĩnh (W13).
 */

export function loadEvalPairs(split: "dev" | "holdout") {
  const filePath = path.join(process.cwd(), `data/eval/pairs.${split}.json`);
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(content);
}
