import { AttackVectorEnum } from "@/lib/ai/schemas/tactic-profile";
import {
  SUGGESTED_ACTIONS,
  SUGGESTED_CHANNELS,
  SUGGESTED_ROLES,
} from "@/lib/ai/schemas/vocab";
import type { AlertScenarioFamily } from "./guidance";

export const ALERT_SCENARIO_FAMILIES: readonly AlertScenarioFamily[] = [
  "police_impersonation",
  "investment_or_job",
  "fake_receipt",
] as const;

const FAMILY_SET = new Set<string>(ALERT_SCENARIO_FAMILIES);
const ATTACK_VECTOR_SET = new Set<string>(AttackVectorEnum.options);
const ROLE_SET = new Set<string>(SUGGESTED_ROLES);
const ACTION_SET = new Set<string>(SUGGESTED_ACTIONS);
const CHANNEL_SET = new Set<string>(SUGGESTED_CHANNELS);

export interface WhitelistedTacticFields {
  attack_vector: string | null;
  impersonated_role: string | null;
  requested_action: string | null;
  payment_channel: string | null;
}

export interface WhitelistedAlertCase {
  outcome: string | null;
  is_synthetic: boolean;
  scenario_family: string | null;
  updated_at: Date | string | null;
  tactic_profile: WhitelistedTacticFields | null;
}

export interface SlugCount {
  slug: string;
  count: number;
}

export interface FamilyAlertAggregate {
  family: AlertScenarioFamily;
  confirmedCount: number;
  latestUpdatedAt: string | null;
  distributions: {
    attack_vector: SlugCount[];
    payment_channel: SlugCount[];
    impersonated_role: SlugCount[];
    requested_action: SlugCount[];
  };
}

export interface AlertsAggregateResult {
  generatedAt: string;
  isSynthetic: boolean;
  totalConfirmedCases: number;
  families: Record<AlertScenarioFamily, FamilyAlertAggregate>;
}

function extractFieldValue(field: unknown): string | null {
  if (typeof field === "string") {
    return field;
  }
  if (field && typeof field === "object" && "value" in field) {
    const val = (field as { value?: unknown }).value;
    return typeof val === "string" ? val : null;
  }
  return null;
}

/**
 * Chỉ trích xuất đúng các trường được whitelist từ bản ghi thô.
 * Tuyệt đối loại bỏ raw_text, summary, entities, url_pattern, distinctive_markers, id, v.v.
 */
export function sanitizeAlertCase(raw: unknown): WhitelistedAlertCase {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const tp =
    obj.tactic_profile && typeof obj.tactic_profile === "object"
      ? (obj.tactic_profile as Record<string, unknown>)
      : null;

  return {
    outcome: typeof obj.outcome === "string" ? obj.outcome : null,
    is_synthetic: typeof obj.is_synthetic === "boolean" ? obj.is_synthetic : true,
    scenario_family: typeof obj.scenario_family === "string" ? obj.scenario_family : null,
    updated_at:
      obj.updated_at instanceof Date || typeof obj.updated_at === "string"
        ? obj.updated_at
        : null,
    tactic_profile: tp
      ? {
          attack_vector: extractFieldValue(tp.attack_vector),
          impersonated_role: extractFieldValue(tp.impersonated_role),
          requested_action: extractFieldValue(tp.requested_action),
          payment_channel: extractFieldValue(tp.payment_channel),
        }
      : null,
  };
}

function normalizeVocabSlug(value: string | null | undefined, allowed: Set<string>): string | null {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return allowed.has(trimmed) ? trimmed : "other";
}

function incrementCount(map: Map<string, number>, slug: string | null) {
  if (!slug) return;
  map.set(slug, (map.get(slug) ?? 0) + 1);
}

function mapToSortedList(map: Map<string, number>): SlugCount[] {
  return Array.from(map.entries())
    .map(([slug, count]) => ({ slug, count }))
    .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));
}

function createEmptyFamilyAggregate(family: AlertScenarioFamily): FamilyAlertAggregate {
  return {
    family,
    confirmedCount: 0,
    latestUpdatedAt: null,
    distributions: {
      attack_vector: [],
      payment_channel: [],
      impersonated_role: [],
      requested_action: [],
    },
  };
}

export function aggregateAlerts(
  cases: readonly WhitelistedAlertCase[],
  now: Date = new Date()
): AlertsAggregateResult {
  const buckets: Record<
    AlertScenarioFamily,
    {
      confirmedCount: number;
      latestMs: number | null;
      attack_vector: Map<string, number>;
      payment_channel: Map<string, number>;
      impersonated_role: Map<string, number>;
      requested_action: Map<string, number>;
    }
  > = {
    police_impersonation: {
      confirmedCount: 0,
      latestMs: null,
      attack_vector: new Map(),
      payment_channel: new Map(),
      impersonated_role: new Map(),
      requested_action: new Map(),
    },
    investment_or_job: {
      confirmedCount: 0,
      latestMs: null,
      attack_vector: new Map(),
      payment_channel: new Map(),
      impersonated_role: new Map(),
      requested_action: new Map(),
    },
    fake_receipt: {
      confirmedCount: 0,
      latestMs: null,
      attack_vector: new Map(),
      payment_channel: new Map(),
      impersonated_role: new Map(),
      requested_action: new Map(),
    },
  };

  let totalConfirmedCases = 0;
  let anySynthetic = false;

  for (const item of cases) {
    if (item.outcome !== "confirmed_scam") continue;
    if (!item.scenario_family || !FAMILY_SET.has(item.scenario_family)) continue;

    const family = item.scenario_family as AlertScenarioFamily;
    const bucket = buckets[family];
    bucket.confirmedCount += 1;
    totalConfirmedCases += 1;
    if (item.is_synthetic) {
      anySynthetic = true;
    }

    if (item.updated_at) {
      const ms =
        item.updated_at instanceof Date
          ? item.updated_at.getTime()
          : Date.parse(item.updated_at);
      if (!Number.isNaN(ms) && (bucket.latestMs === null || ms > bucket.latestMs)) {
        bucket.latestMs = ms;
      }
    }

    if (item.tactic_profile) {
      incrementCount(
        bucket.attack_vector,
        normalizeVocabSlug(item.tactic_profile.attack_vector, ATTACK_VECTOR_SET)
      );
      incrementCount(
        bucket.payment_channel,
        normalizeVocabSlug(item.tactic_profile.payment_channel, CHANNEL_SET)
      );
      incrementCount(
        bucket.impersonated_role,
        normalizeVocabSlug(item.tactic_profile.impersonated_role, ROLE_SET)
      );
      incrementCount(
        bucket.requested_action,
        normalizeVocabSlug(item.tactic_profile.requested_action, ACTION_SET)
      );
    }
  }

  const families: Record<AlertScenarioFamily, FamilyAlertAggregate> = {
    police_impersonation: createEmptyFamilyAggregate("police_impersonation"),
    investment_or_job: createEmptyFamilyAggregate("investment_or_job"),
    fake_receipt: createEmptyFamilyAggregate("fake_receipt"),
  };

  for (const family of ALERT_SCENARIO_FAMILIES) {
    const b = buckets[family];
    families[family] = {
      family,
      confirmedCount: b.confirmedCount,
      latestUpdatedAt: b.latestMs !== null ? new Date(b.latestMs).toISOString() : null,
      distributions: {
        attack_vector: mapToSortedList(b.attack_vector),
        payment_channel: mapToSortedList(b.payment_channel),
        impersonated_role: mapToSortedList(b.impersonated_role),
        requested_action: mapToSortedList(b.requested_action),
      },
    };
  }

  return {
    generatedAt: now.toISOString(),
    isSynthetic: totalConfirmedCases === 0 ? true : anySynthetic,
    totalConfirmedCases,
    families,
  };
}
