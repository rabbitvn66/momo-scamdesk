import { z } from "zod";
import { AdvisoryContentSchema } from "./content";

// Explicit projection: never expose internal advisory IDs, review notes, actor,
// AI metadata or raw aggregation inputs. The content schema evolves with PR #19.
export const PublicFeedItemSchema = z.object({
  title: z.string().trim().min(1).max(160),
  category: z.enum(["fraud", "cyber"]),
  scenario_family: z.string().nullable(),
  origin: z.enum(["system_cases", "system_security", "news", "manual"]),
  content: AdvisoryContentSchema,
  evidence: z.object({
    total: z.number().int().nonnegative().optional(),
    window_days: z.number().int().positive().optional(),
  }).nullable(),
  sources: z.array(z.object({
    name: z.string().trim().min(1).max(160),
    url: z.string().url(),
    published_at: z.string().nullable().optional().transform(value => value ?? undefined),
  })).nullable(),
  published_at: z.string().datetime({ offset: true }),
});
export type PublicFeedItem = z.infer<typeof PublicFeedItemSchema>;
export const PublicFeedResponseSchema = z.object({ items: z.array(PublicFeedItemSchema).max(50), incomplete: z.boolean().default(false) });

type StoredFeedRow = {
  title: string; category: string; scenario_family: string | null; origin: string;
  content: unknown; evidence: unknown; sources: unknown; published_at: Date | null;
};
export function toPublicFeedItem(row: StoredFeedRow): PublicFeedItem | null {
  const parsed = PublicFeedItemSchema.safeParse({
    title: row.title, category: row.category, scenario_family: row.scenario_family, origin: row.origin,
    content: row.content, evidence: row.evidence ?? null, sources: row.sources ?? null,
    published_at: row.published_at && Number.isFinite(row.published_at.getTime()) ? row.published_at.toISOString() : null,
  });
  return parsed.success ? parsed.data : null;
}

export type FeedState = { items: PublicFeedItem[]; pending: PublicFeedItem[] | null; unavailable: boolean; incomplete?: boolean };
function fingerprint(item: PublicFeedItem): string { return JSON.stringify(item); }

/** A successful poll is authoritative for removals, including expiry and edits.
 * New/revised articles wait for user acknowledgement. Pending is always derived
 * from the latest successful response, never from a previous pending snapshot.
 */
export function reconcileFeed(state: FeedState, latest: PublicFeedItem[], incomplete = false): FeedState {
  const remaining = new Map<string, number>();
  for (const item of state.items) {
    const key = fingerprint(item);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  const items = latest.filter(item => {
    const key = fingerprint(item);
    const count = remaining.get(key) ?? 0;
    if (!count) return false;
    remaining.set(key, count - 1);
    return true;
  });
  return { items, pending: latest.length > items.length ? latest : null, unavailable: false, ...(incomplete ? {incomplete: true} : {}) };
}
export function markFeedUnavailable(state: FeedState): FeedState {
  return { ...state, pending: null, unavailable: true };
}
export function acceptFeedUpdate(state: FeedState): FeedState {
  return state.pending && !state.unavailable ? { ...state, items: state.pending, pending: null } : state;
}
