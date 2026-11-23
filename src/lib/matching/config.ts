/**
 * @file config.ts
 * @description Cấu hình trọng số và ngưỡng matching (phiên bản matching_config_v1) theo docs/06_ai_design.md mục 5.4.
 */

export const MATCHING_CONFIG_V1 = {
  version: "matching_config_v1",
  t_suspect: 0.65, // Ngưỡng hiển thị liên kết nghi vấn
  t_strong: 0.85,  // Ngưỡng liên kết chiến thuật mạnh
  base_weights: {
    scenario_steps: 3.0,
    distinctive_markers: 3.0,
    impersonated_organization: 2.0,
    requested_tool: 2.0,
    url_pattern: 2.0,
    requested_action: 1.0,
    impersonated_role: 1.0,
    attack_vector: 0.5,
    payment_channel: 0.5,
  } as Record<string, number>,
};
