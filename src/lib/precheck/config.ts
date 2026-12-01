export const PRECHECK_CONFIG_V1 = {
  config_version: "precheck_config_v1",
  illustrative: true as const,
  thresholds: {
    medium: 30,
    high: 60,
  },
  weights: {
    known_confirmed_recipient: 100,
    unusual_amount_5x: 25,
    unusual_amount_20m: 15,
    unusual_amount_100m: 10,
    first_time_recipient: 10,
    guided_by_third_party: 25,
    suspicious_memo_group: 20,
    suspicious_memo_max: 35,
  },
} as const;
