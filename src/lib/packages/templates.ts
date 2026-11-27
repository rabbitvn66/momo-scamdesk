import { ActionPackageRecipient } from "../ai/schemas/package";

/**
 * @file templates.ts
 * @description Định nghĩa 2 mẫu gói kiến nghị hành động (Owner Action Package): Risk Lead & Legal.
 * Cả hai mẫu đều gắn nhãn "illustrative" - là mẫu minh họa tự xây dựng, chưa được tổ chức nào xác minh.
 */

export interface PackageSectionDefinition {
  id: string;
  title: string;
  description: string;
}

export interface PackageTemplateDefinition {
  id: string;
  recipient: ActionPackageRecipient;
  name: string;
  required_fields: string[];
  sections: PackageSectionDefinition[];
  label: "illustrative";
  description: string;
}

export const ACTION_PACKAGE_TEMPLATES: Record<ActionPackageRecipient, PackageTemplateDefinition> = {
  risk_lead: {
    id: "tpl_risk_lead_v1",
    recipient: "risk_lead",
    name: "Khuyến nghị Kiểm soát Rủi ro Thanh toán",
    label: "illustrative",
    description: "Bản nháp đề xuất rà soát giao dịch nội bộ, xem xét đưa vào danh sách theo dõi tăng cường (Watchlist) và đối soát ngân hàng đối tác.",
    required_fields: ["facts_established", "recommended_actions"],
    sections: [
      {
        id: "facts",
        title: "Dữ kiện đã xác lập",
        description: "Các hành vi và dấu hiệu lừa đảo đã ghi nhận từ lời khai và bằng chứng.",
      },
      {
        id: "recommendations",
        title: "Đề xuất hành động kiểm soát",
        description: "Các biện pháp rà soát danh sách giám sát nội bộ và phối hợp đối tác có phê duyệt.",
      },
    ],
  },
  legal: {
    id: "tpl_legal_v1",
    recipient: "legal",
    name: "Hồ sơ Bằng chứng Phối hợp Điều tra & Pháp chế",
    label: "illustrative",
    description: "Bản nháp hồ sơ tổng hợp chứng cứ và định danh mạo danh phục vụ công văn phối hợp cơ quan chức năng.",
    required_fields: ["facts_established", "evidence_summary", "redacted_fields"],
    sections: [
      {
        id: "facts",
        title: "Tóm tắt sự việc và hành vi mạo danh",
        description: "Thông tin tổ chức bị mạo danh, phương thức tiếp cận và thiệt hại tài chính.",
      },
      {
        id: "evidence",
        title: "Tổng hợp tài liệu chứng cứ",
        description: "Trích xuất ảnh chụp, tài khoản ngân hàng và các định danh số liên quan.",
      },
      {
        id: "privacy",
        title: "Các trường thông tin đã bảo mật (Redacted)",
        description: "Thông tin cá nhân nhạy cảm đã được ẩn theo chính sách bảo mật dữ liệu.",
      },
    ],
  },
};
