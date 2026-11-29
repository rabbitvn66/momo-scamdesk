import { readFileSync, writeFileSync } from "fs";

interface EvidenceItem {
    source?: string;
    excerpt?: string;
}

interface TacticField {
    value: unknown;
    provenance?: string;
    level?: string;
    evidence?: EvidenceItem[];
}

interface Draft {
    source_id: string;
    result?: { tactic_profile: Record<string, TacticField> } | null;
    [key: string]: unknown;
}

interface SummaryRow {
    source_id: string;
    summary: string;
}

const drafts = JSON.parse(readFileSync("data/sources/tactic_drafts.json", "utf-8")) as Draft[];
const summaryRows = JSON.parse(readFileSync("data/sources/summaries.json", "utf-8")) as SummaryRow[];
const summaries: Record<string, string> = Object.fromEntries(
    summaryRows.map((x): [string, string] => [x.source_id, x.summary]),
);
const KNOWLEDGE_ONLY = new Set(["SRC-003", "SRC-007"]);
const FIELDS = ["attack_vector", "impersonated_role", "requested_action", "requested_tool", "payment_channel"];

const report: string[] = [];
const out = drafts.map((d) => {
    if (!d.result) return d;
    const tp = d.result.tactic_profile;
    for (const k of FIELDS) {
        const f = tp[k];
        if (!f || f.value === null) continue;
        const summaryText = summaries[d.source_id] ?? "";
        const ev = (f.evidence ?? []).filter((e) => e.excerpt && summaryText.includes(e.excerpt));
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
