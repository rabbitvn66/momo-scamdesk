export interface ClusterEdgeInput {
  case_a: string;
  case_b: string;
  status: string;
  created_at: Date | string;
  shared_entities_count?: number;
}

export interface ClusterCaseInput {
  id: string;
  source: string;
  scenario_family: string | null;
  created_at: Date | string;
}

export interface ClusterEntityInput {
  case_id: string | null;
  type: string;
  value_normalized: string;
  confirmed_by?: string | null;
  needs_confirmation?: boolean | null;
}

export interface CampaignCluster {
  size: number;
  scenario_family: string;
  /** Edges are not indicators: a distinct shared-indicator count is unavailable here. */
  shared_indicators_count: number | null;
  case_ids: string[];
  first_seen: string;
  last_seen: string;
  representative_case_id: string;
}

class UnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    const p = this.parent.get(x);
    if (!p || p === x) {
      this.parent.set(x, x);
      return x;
    }
    const root = this.find(p);
    this.parent.set(x, root);
    return root;
  }

  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }
}

function toMs(val: Date | string): number {
  return val instanceof Date ? val.getTime() : Date.parse(val);
}

export function buildCampaignClusters(
  edges: readonly ClusterEdgeInput[],
  cases: readonly ClusterCaseInput[],
  now: Date = new Date(),
  clusterEntities?: readonly ClusterEntityInput[]
): CampaignCluster[] {
  const cutoffMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const caseMap = new Map<string, ClusterCaseInput>();
  for (const c of cases) {
    if (c.source !== "sim") {
      caseMap.set(c.id, c);
    }
  }

  const validEdges = edges
    .filter(
      (e) =>
        e.status === "confirmed_link" &&
        toMs(e.created_at) >= cutoffMs &&
        caseMap.has(e.case_a) &&
        caseMap.has(e.case_b)
    )
    .slice(0, 500);

  if (validEdges.length === 0) return [];

  const uf = new UnionFind();

  for (const e of validEdges) {
    uf.union(e.case_a, e.case_b);
  }

  const membersByRoot = new Map<string, Set<string>>();
  for (const e of validEdges) {
    const root = uf.find(e.case_a);
    if (!membersByRoot.has(root)) membersByRoot.set(root, new Set());
    membersByRoot.get(root)!.add(e.case_a);
    membersByRoot.get(root)!.add(e.case_b);
  }

  const clusters: CampaignCluster[] = [];
  for (const [root, memberIds] of membersByRoot.entries()) {
    const familyCounts = new Map<string, number>();
    let firstMs = Number.POSITIVE_INFINITY;
    let lastMs = 0;
    let repId = root;

    for (const cid of memberIds) {
      const c = caseMap.get(cid);
      if (!c) continue;
      const fam = c.scenario_family || "other";
      familyCounts.set(fam, (familyCounts.get(fam) ?? 0) + 1);
      const ms = toMs(c.created_at);
      if (ms < firstMs) firstMs = ms;
      if (ms > lastMs) {
        lastMs = ms;
        repId = cid;
      }
    }

    let topFamily = "other";
    let topCount = -1;
    for (const [fam, cnt] of familyCounts.entries()) {
      if (cnt > topCount) {
        topCount = cnt;
        topFamily = fam;
      }
    }

    let sharedIndicatorsCount: number | null = null;
    if (clusterEntities !== undefined) {
      const casesByIndicator = new Map<string, Set<string>>();
      for (const ent of clusterEntities) {
        if (!ent.case_id || !memberIds.has(ent.case_id)) continue;
        if (ent.confirmed_by === null || ent.confirmed_by === undefined) continue;
        if (ent.needs_confirmation !== false) continue;
        const key = `${ent.type}\0${ent.value_normalized}`;
        let set = casesByIndicator.get(key);
        if (!set) {
          set = new Set();
          casesByIndicator.set(key, set);
        }
        set.add(ent.case_id);
      }
      let count = 0;
      for (const set of casesByIndicator.values()) {
        if (set.size >= 2) count += 1;
      }
      sharedIndicatorsCount = count;
    }

    clusters.push({
      size: memberIds.size,
      scenario_family: topFamily,
      shared_indicators_count: sharedIndicatorsCount,
      case_ids: [...memberIds].sort(),
      first_seen: new Date(firstMs === Number.POSITIVE_INFINITY ? now.getTime() : firstMs).toISOString(),
      last_seen: new Date(lastMs || now.getTime()).toISOString(),
      representative_case_id: repId,
    });
  }

  return clusters
    .sort((a, b) => b.size - a.size || b.last_seen.localeCompare(a.last_seen))
    .slice(0, 5);
}
