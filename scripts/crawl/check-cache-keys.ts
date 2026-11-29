import { readFileSync } from "fs";
import { computeCacheKey } from "../../src/lib/ai/cache";
import { EXTRACT_PROMPT_V2 } from "../../src/lib/ai/prompts/extract.v2";

const items = JSON.parse(readFileSync("data/sources/summaries.json", "utf-8"));
const keys: string[] = [];
for (const it of items) {
    if (!it.summary.trim()) continue;
    const input = [
        `Mã nguồn: ${it.source_id}`,
        `Ngày đăng: ${it.published_date ?? "không rõ"}`,
        "Tóm tắt do nhóm tự viết (không phải toàn văn bài báo):",
        it.summary,
    ].join("\n");
    const key = computeCacheKey({
        promptVersion: "extract.v2",
        input,
        images: undefined,
        customKey: undefined,
    });
    keys.push(key);
    console.log(it.source_id, key.slice(0, 12));
}
console.log("\n-- danh sách cho SQL:");
console.log(keys.map((k) => `'${k}'`).join(","));