export interface DemoUserProfile {
  display_name: string;
  is_synthetic: true;
  typical_amount_vnd: number;
  preferred_channel: string;
  trusted_recipients: ReadonlyArray<{
    id: string;
    label: string;
    value_masked: string;
  }>;
}

export const DEMO_USER_PROFILE: DemoUserProfile = {
  display_name: "Người dùng demo",
  is_synthetic: true,
  typical_amount_vnd: 2_000_000,
  preferred_channel: "ewallet",
  trusted_recipients: [
    { id: "DEMO-FRIEND-0001", label: "Bạn thân (mẫu)", value_masked: "DEMO-***-0001" },
    { id: "DEMO-FAMILY-0002", label: "Người nhà (mẫu)", value_masked: "DEMO-***-0002" },
    { id: "DEMO-SHOP-0003", label: "Cửa hàng quen (mẫu)", value_masked: "DEMO-***-0003" },
  ],
};
