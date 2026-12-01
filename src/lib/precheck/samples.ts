import type { PrecheckInput } from "./types";

export interface PrecheckSample {
  id: string;
  label: string;
  description: string;
  input: PrecheckInput;
}

export const PRECHECK_SAMPLES: readonly PrecheckSample[] = [
  {
    id: "police_impersonation",
    label: "Mẫu 1: Giả danh cơ quan chức năng",
    description: "Chuyển khoản gấp theo hướng dẫn qua điện thoại vào tài khoản tạm giữ.",
    input: {
      recipient: "DEMO-ACC-9001",
      recipient_bank: "Ngân hàng Mẫu A",
      amount_vnd: 45_000_000,
      memo: "Chuyen tien doi soat tai khoan tam giu ma 482910",
      context: {
        first_time_recipient: true,
        typical_amount_vnd: 2_000_000,
        guided_by_third_party: true,
      },
    },
  },
  {
    id: "investment_or_job",
    label: "Mẫu 2: Việc làm / nhiệm vụ trực tuyến",
    description: "Nạp tiền làm nhiệm vụ nâng cấp tài khoản để nhận hoa hồng.",
    input: {
      recipient: "DEMO-PHONE-0042",
      recipient_bank: "Ví điện tử Mẫu",
      amount_vnd: 12_000_000,
      memo: "Nap tien nhiem vu nang cap tai khoan nhan hoa hong",
      context: {
        first_time_recipient: true,
        typical_amount_vnd: 1_500_000,
        guided_by_third_party: true,
      },
    },
  },
  {
    id: "normal_transfer",
    label: "Mẫu 3: Giao dịch bình thường",
    description: "Chuyển tiền ăn trưa cho người quen với số tiền nhỏ.",
    input: {
      recipient: "DEMO-PHONE-0001",
      recipient_bank: "Ví điện tử Mẫu",
      amount_vnd: 150_000,
      memo: "Tien an trua",
      context: {
        first_time_recipient: false,
        typical_amount_vnd: 200_000,
        guided_by_third_party: false,
      },
    },
  },
  {
    id: "url_suspicious_tech",
    label: "Mẫu 4: Kèm liên kết giả mạo kỹ thuật",
    description: "Liên kết HTTP có userinfo, nhiều dấu gạch ngang và cổng lạ.",
    input: {
      recipient: "DEMO-ACC-9002",
      recipient_bank: "Ngân hàng Mẫu B",
      amount_vnd: 5_000_000,
      memo: "Xac minh ho so",
      link: "http://doi-soat.example@xac-minh-tai-khoan-nhanh.example:8080/login",
      context: {
        first_time_recipient: true,
        typical_amount_vnd: 2_000_000,
        guided_by_third_party: false,
      },
    },
  },
  {
    id: "url_confirmed_seed",
    label: "Mẫu 5: Kèm domain đã có trong seed",
    description: "Liên kết trỏ tới domain kiemtra-hoso.example trong bộ dữ liệu mẫu.",
    input: {
      recipient: "DEMO-ACC-9003",
      recipient_bank: "Ngân hàng Mẫu C",
      amount_vnd: 3_000_000,
      memo: "Chuyen khoan theo huong dan",
      link: "https://kiemtra-hoso.example/xac-minh",
      context: {
        first_time_recipient: true,
        typical_amount_vnd: 2_000_000,
        guided_by_third_party: false,
      },
    },
  },
] as const;
