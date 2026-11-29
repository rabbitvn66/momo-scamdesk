import { readFileSync, writeFileSync } from "fs";
import robotsParser from "robots-parser";

type Source = {
    source_id: string;
    publisher: string;
    url: string;
    published_at: string | null;
    fetch_mode: string;
    content_policy: string;
    crawl_delay_seconds?: number;
};

const SOURCES_PATH = "data/sources/sources.json";
const OUT_PATH = "data/sources/collected.json";
const UA = "ScamDeskResearchBot/0.1 (student prototype)";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function loadRobots(origin: string) {
    const res = await fetch(`${origin}/robots.txt`, { headers: { "User-Agent": UA } });
    const text = res.ok ? await res.text() : "";
    return robotsParser(`${origin}/robots.txt`, text);
}

function decodeEntities(s: string): string {
    return s
        .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&#39;/g, "'");
}

function extractMeta(html: string) {
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? null;
    const published =
        html.match(/property="article:published_time"\s+content="([^"]+)"/i)?.[1] ??
        html.match(/name="pubdate"\s+content="([^"]+)"/i)?.[1] ??
        null;
    return { title, published_at: published };
}

async function main() {
    const dryRun = process.argv.includes("--dry-run");
    const sources: Source[] = JSON.parse(readFileSync(SOURCES_PATH, "utf-8"));
    const robotsCache = new Map<string, ReturnType<typeof robotsParser>>();
    const results: unknown[] = [];

    for (const s of sources) {
        if (s.fetch_mode !== "auto" || s.content_policy !== "metadata_only") {
            console.log(`bỏ qua ${s.source_id} (fetch=${s.fetch_mode}, policy=${s.content_policy})`);
            continue;
        }

        const origin = new URL(s.url).origin;
        if (!robotsCache.has(origin)) robotsCache.set(origin, await loadRobots(origin));
        const robots = robotsCache.get(origin)!;

        if (!robots.isAllowed(s.url, UA)) {
            console.log(`robots chặn ${s.source_id}`);
            continue;
        }
        if (dryRun) {
            console.log(`[dry-run] sẽ tải ${s.source_id}: ${s.url}`);
            continue;
        }

        await sleep((s.crawl_delay_seconds ?? 2) * 1000);
        const res = await fetch(s.url, { headers: { "User-Agent": UA } });
        if (!res.ok) {
            console.log(`lỗi HTTP ${res.status} ở ${s.source_id}`);
            continue;
        }

        const meta = extractMeta(await res.text());
        results.push({
            source_id: s.source_id,
            url: s.url,
            title: meta.title,
            published_at: meta.published_at ?? s.published_at,
            fetched_at: new Date().toISOString(),
            status: "ok",
        });
        console.log(`ok ${s.source_id}`);
    }

    if (!dryRun) {
        writeFileSync(OUT_PATH, JSON.stringify(results, null, 2), "utf-8");
        console.log(`đã ghi ${results.length} bản ghi vào ${OUT_PATH}`);
    }
}

main();