import { PRECHECK_CONFIG_V1 } from "./config";
import { defang, type UrlFinding } from "./url-check";
import type {
  PrecheckFrictionItem,
  PrecheckInput,
  PrecheckIntelResult,
  PrecheckResult,
  PrecheckSignal,
  RiskLevel,
} from "./types";

export const URL_SIGNAL_REASONS: Record<string, string> = {
  url_ip_host: "Liên kết sử dụng địa chỉ IP trực tiếp thay vì tên miền.",
  url_punycode: "Tên miền liên kết sử dụng mã hóa ký tự quốc tế (punycode).",
  url_userinfo: "Liên kết chứa thông tin đăng nhập (dạng user@host) dễ gây nhầm lẫn tên miền.",
  url_many_hyphens: "Tên miền liên kết chứa nhiều dấu gạch ngang bất thường.",
  url_deep_subdomain: "Tên miền liên kết có nhiều tầng tên miền phụ bất thường.",
  url_shortener: "Liên kết sử dụng dịch vụ rút gọn URL.",
  url_not_https: "Liên kết sử dụng giao thức HTTP không mã hóa.",
  url_nonstandard_port: "Liên kết sử dụng cổng kết nối không chuẩn.",
};

const MEMO_KEYWORD_REGEX =
  /(?:\botp\b|ma\s*xac\s*minh|xac\s*minh|nhiem\s*vu|nap\s*tien|tai\s*khoan\s*tam\s*giu|doi\s*soat|dieu\s*tra|hoa\s*hong|bao\s*mat\s*tai\s*khoan|nang\s*cap\s*tai\s*khoan|mo\s*khoa)/i;

const MEMO_CODE_REGEX = /(?:^|\s)\d{4,8}(?=\s|$)/;

function stripVietnameseAccents(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

export function levelFromScore(score: number): RiskLevel {
  if (score >= PRECHECK_CONFIG_V1.thresholds.high) return "high";
  if (score >= PRECHECK_CONFIG_V1.thresholds.medium) return "medium";
  return "low";
}

export function maxRiskLevel(a: RiskLevel, b: RiskLevel): RiskLevel {
  const rank: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2 };
  return rank[a] >= rank[b] ? a : b;
}

export function buildFriction(level: RiskLevel): PrecheckFrictionItem[] {
  if (level === "low") {
    return [
      {
        type: "reminder",
        label_vi: "Kiểm tra lại thông tin",
        description_vi:
          "Luôn kiểm tra kỹ tên người nhận và số tiền trước khi thực hiện giao dịch.",
      },
    ];
  }

  if (level === "medium") {
    return [
      {
        type: "countdown",
        label_vi: "Tạm dừng 30 giây để kiểm tra",
        description_vi:
          "Giao dịch có một số dấu hiệu cần lưu ý. Hãy tự xác minh người nhận qua kênh chính thức do bạn tự tra cứu trước khi tiếp tục.",
        countdown_seconds: 30,
      },
    ];
  }

  return [
    {
      type: "pause",
      label_vi: "Tạm dừng giao dịch",
      description_vi:
        "Hãy dừng lại, thoát cuộc trò chuyện hoặc cuộc gọi hiện tại và hỏi ý kiến người thân.",
    },
    {
      type: "refer",
      label_vi: "Gửi chuyên viên xem xét",
      description_vi:
        "Chuyển thông tin giao dịch mô phỏng này vào hàng đợi để chuyên viên kiểm tra.",
    },
    {
      type: "confirm_risk",
      label_vi: "Tôi hiểu rủi ro, vẫn tiếp tục (mô phỏng)",
      description_vi:
        "Yêu cầu xác nhận lần hai rằng bạn đã tự kiểm tra và chấp nhận rủi ro.",
    },
  ];
}

export function scorePrecheck(
  input: PrecheckInput,
  intel: PrecheckIntelResult,
  urlFindings: readonly UrlFinding[] = [],
  urlIntel?: PrecheckIntelResult
): PrecheckResult {
  const { weights, url_weights } = PRECHECK_CONFIG_V1;
  const signals: PrecheckSignal[] = [];
  let score = 0;
  let forcedHigh = false;

  if (intel.available && intel.matched) {
    forcedHigh = true;
    score += weights.known_confirmed_recipient;
    signals.push({
      code: "known_confirmed_recipient",
      points: weights.known_confirmed_recipient,
      reason_vi:
        "Người nhận trùng khớp với định danh đã được chuyên viên xác nhận trong hệ thống.",
    });
  }

  const typical = input.context.typical_amount_vnd;
  if (typical !== null && typical > 0) {
    if (input.amount_vnd >= 5 * typical) {
      score += weights.unusual_amount_5x;
      signals.push({
        code: "unusual_amount_5x",
        points: weights.unusual_amount_5x,
        reason_vi: "Số tiền giao dịch cao bất thường so với mức thông thường.",
      });
    }
  } else if (input.amount_vnd >= 20_000_000) {
    score += weights.unusual_amount_20m;
    signals.push({
      code: "unusual_amount_20m",
      points: weights.unusual_amount_20m,
      reason_vi: "Số tiền giao dịch lớn và chưa có mức giao dịch thông thường để đối chiếu.",
    });
  }

  if (input.amount_vnd >= 100_000_000) {
    score += weights.unusual_amount_100m;
    signals.push({
      code: "unusual_amount_100m",
      points: weights.unusual_amount_100m,
      reason_vi: "Số tiền giao dịch rất lớn, cần kiểm tra kỹ trước khi thực hiện.",
    });
  }

  if (input.context.first_time_recipient) {
    score += weights.first_time_recipient;
    signals.push({
      code: "first_time_recipient",
      points: weights.first_time_recipient,
      reason_vi: "Đây là lần đầu bạn chuyển tiền cho người nhận này.",
    });
  }

  if (input.context.guided_by_third_party) {
    score += weights.guided_by_third_party;
    signals.push({
      code: "guided_by_third_party",
      points: weights.guided_by_third_party,
      reason_vi: "Bạn đang được người khác hướng dẫn hoặc thúc giục chuyển tiền qua điện thoại/tin nhắn.",
    });
  }

  const memo = input.memo.trim();
  if (memo.length > 0) {
    let memoPoints = 0;
    const normalizedMemo = stripVietnameseAccents(memo);
    if (MEMO_KEYWORD_REGEX.test(normalizedMemo)) {
      memoPoints += weights.suspicious_memo_group;
    }
    if (MEMO_CODE_REGEX.test(memo)) {
      memoPoints += weights.suspicious_memo_group;
    }
    if (memoPoints > 0) {
      const capped = Math.min(memoPoints, weights.suspicious_memo_max);
      score += capped;
      signals.push({
        code: "suspicious_memo",
        points: capped,
        reason_vi: "Nội dung lời nhắn có từ khóa hoặc chuỗi số giống mã xác minh thường gặp trong kịch bản lừa đảo.",
      });
    }
  }

  if (urlIntel?.available && urlIntel.matched) {
    forcedHigh = true;
    score += url_weights.url_confirmed_indicator;
    signals.push({
      code: "url_confirmed_indicator",
      points: url_weights.url_confirmed_indicator,
      reason_vi:
        "Tên miền liên kết trùng khớp với chỉ báo đã được chuyên viên xác nhận trong hệ thống.",
    });
  }

  if (urlFindings.length > 0) {
    const seenUrlSignals = new Set<string>();
    let urlTechScore = 0;
    for (const finding of urlFindings) {
      for (const sig of finding.signals) {
        if (seenUrlSignals.has(sig)) continue;
        seenUrlSignals.add(sig);
        const pts =
          (url_weights[sig as keyof typeof url_weights] as number | undefined) ?? 0;
        if (pts <= 0) continue;
        const remaining = Math.max(0, url_weights.url_technical_cap - urlTechScore);
        const added = Math.min(pts, remaining);
        if (added > 0) {
          urlTechScore += added;
          score += added;
          signals.push({
            code: sig,
            points: added,
            reason_vi:
              URL_SIGNAL_REASONS[sig] ?? "Liên kết có dấu hiệu kỹ thuật cần lưu ý.",
          });
        }
      }
    }
  }

  const level: RiskLevel = forcedHigh ? "high" : levelFromScore(score);
  const intelAvailable = intel.available && (urlIntel ? urlIntel.available : true);

  return {
    level,
    score,
    signals,
    config_version: PRECHECK_CONFIG_V1.config_version,
    illustrative: PRECHECK_CONFIG_V1.illustrative,
    intel_available: intelAvailable,
    ...(intel.matched && intel.scenario_family
      ? { matched_scenario_family: intel.scenario_family }
      : urlIntel?.matched && urlIntel.scenario_family
        ? { matched_scenario_family: urlIntel.scenario_family }
        : {}),
    ...(urlFindings.length > 0
      ? {
          url_findings: urlFindings.map((f) => ({
            host_defanged: defang(f.host),
            signals: f.signals,
          })),
        }
      : {}),
    friction: buildFriction(level),
  };
}
