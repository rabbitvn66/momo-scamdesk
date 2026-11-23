/**
 * @file templates.ts
 * @description 2 mẫu minh họa (illustrative) cho Owner Action Package: Risk Lead & Legal.
 */

export const ACTION_PACKAGE_TEMPLATES = {
  risk_lead: {
    id: "tpl_risk_lead_v1",
    name: "Khuyến nghị Kiểm soát Rủi ro Thanh toán",
    target: "risk_lead",
    required_fields: ["facts_established", "recommended_actions"],
    label: "illustrative",
  },
  legal: {
    id: "tpl_legal_v1",
    name: "Hồ sơ Bằng chứng Phối hợp Điều tra & Pháp chế",
    target: "legal",
    required_fields: ["facts_established", "evidence_summary", "redacted_fields"],
    label: "illustrative",
  },
};
