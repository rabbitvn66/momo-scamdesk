import { readFileSync, writeFileSync } from "fs";
import { generateStructured } from "../../src/lib/ai/adapter";
import { CaseExtractionResultSchema } from "../../src/lib/ai/schemas/extraction";
import { EXTRACT_PROMPT_V2 } from "../../src/lib/ai/prompts/extract.v2";

const SUMMARIES_PATH = "data/sources/summaries.json";
const OUT_PATH = "data/sources/tactic_drafts.json";

type Item = {
    source_id: string;
    url: string;
    published_date: string | null;
    summary: string;
};

async function main() {
    const dryRun = process.argv.includes("--dry-run");
    const items: Item[] = JSON.parse(readFileSync(SUMMARIES_PATH, "utf-8"));
    const out: unknown[] = [];

    for (const it of items) {
        if (!it.summary.trim()) {
            console.log(`bỏ qua ${it.source_id}: chưa có tóm tắt`);
            continue;
        }

        const input = [
            `Mã nguồn: ${it.source_id}`,
            `Ngày đăng: ${it.published_date ?? "không rõ"}`,
            "Tóm tắt do nhóm tự viết (không phải toàn văn bài báo):",
            it.summary,
        ].join("\n");

        if (dryRun) {
            console.log(`[dry-run] ${it.source_id}: ${input.length} ký tự`);
            continue;
        }

        const res = await generateStructured({
            schema: CaseExtractionResultSchema,
            system: EXTRACT_PROMPT_V2,
            input,
            timeoutMs: 60000,
        });

        if (res.success) {
            out.push({
                source_id: it.source_id,
                status: "draft",
                cached: res.cached,
                result: res.data,
            });
            console.log(`ok ${it.source_id}`);
        } else {
            out.push({
                source_id: it.source_id,
                status: "failed",
                reason: res.reason ?? null,
                error: res.error,
            });
            console.log(`lỗi ${it.source_id} (${res.reason ?? "không rõ"})`);
        }
    }

    if (!dryRun) {
        writeFileSync(OUT_PATH, JSON.stringify(out, null, 2), "utf-8");
        console.log(`đã ghi ${out.length} mục vào ${OUT_PATH}`);
    }
}

main();