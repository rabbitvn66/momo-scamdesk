import { readFileSync, writeFileSync } from "fs";

const drafts = JSON.parse(readFileSync("data/sources/tactic_drafts.json", "utf-8"));
const summaries: Record<string, string> = Object.fromEntries(
    JSON.parse(readFileSync("data/sources/summaries.json", "utf-8")).map((x: any) => [x.source_id, x.summary]),
);
const KNOWLEDGE_ONLY = new Set(["SRC-003", "SRC-007"]);
const FIELDS = ["attack_vector", "impersonated_role", "requested_action", "requested_tool", "payment_channel"];

const report: string[] = [];
const out = drafts.map((d: any) => {
    if (!d.result) return d;
    const tp = d.result.tactic_profile;
    for (const k of FIELDS) {
        const f = tp[k];
        if (f.value === null) continue;
        const ev = (f.evidence ?? []).filter((e: any) => e.excerpt && summaries[d.source_id].includes(e.excerpt));
        if (ev.length === 0) {
            report.push(`${d.source_id}.${k}: không có bằng chứng hợp lệ -> đặt null`);
            f.value = null; f.level = "low"; f.evidence = [];
        } else if (f.level === "high") {
            report.push(`${d.source_id}.${k}: hạ level high -> medium (chỉ dựa trên tóm tắt)`);
            f.level = "medium";
        }
    }
    return {
        ...d,
        knowledge_only: KNOWLEDGE_ONLY.has(d.source_id),
        needs_human_review: true,
    };
});

writeFileSync("data/sources/tactic_drafts.checked.json", JSON.stringify(out, null, 2), "utf-8");
console.log(report.join("\n"));
console.log(`\n${report.length} thay đổi`);