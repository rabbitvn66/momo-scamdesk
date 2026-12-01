export type AlertScenarioFamily =
  | "police_impersonation"
  | "investment_or_job"
  | "fake_receipt";

export interface AlertGuidanceItem {
  family: AlertScenarioFamily;
  title: string;
  shortDescription: string;
  signs: readonly string[];
  dos: readonly string[];
  donts: readonly string[];
}

export const ALERT_GUIDANCE: readonly AlertGuidanceItem[] = [
  {
    family: "police_impersonation",
    title: "Giả danh cơ quan chức năng",
    shortDescription:
      "Kẻ gian tự xưng là người thực thi pháp luật hoặc nhân viên nhà nước, thông báo nạn nhân liên quan đến vụ việc nghiêm trọng và gây sức ép chuyển tiền hoặc cung cấp thông tin.",
    signs: [
      "Liên hệ bất ngờ qua điện thoại hoặc ứng dụng nhắn tin, xưng danh người có thẩm quyền.",
      "Đe dọa phong tỏa tài sản, bắt giữ hoặc yêu cầu giữ bí mật tuyệt đối với người thân.",
      "Yêu cầu chuyển tiền vào tài khoản chỉ định để kiểm tra hoặc chứng minh trong sạch.",
      "Gửi hình ảnh văn bản, thẻ ngành hoặc lệnh triệu tập qua tin nhắn.",
    ],
    dos: [
      "Giữ bình tĩnh, ngắt cuộc gọi hoặc thoát cuộc trò chuyện ngay khi thấy bị đe dọa.",
      "Tự xác minh qua kênh chính thức do mình tự tra cứu.",
      "Trao đổi với người thân hoặc người đáng tin cậy trước khi thực hiện bất kỳ giao dịch nào.",
    ],
    donts: [
      "Không chuyển tiền theo yêu cầu qua điện thoại hoặc tin nhắn.",
      "Không cung cấp mã OTP, mật khẩu, thông tin thẻ hoặc dữ liệu sinh trắc học.",
      "Không cài đặt ứng dụng lạ hoặc chia sẻ màn hình thiết bị.",
    ],
  },
  {
    family: "investment_or_job",
    title: "Đầu tư tài chính & việc làm trực tuyến",
    shortDescription:
      "Dụ dỗ tham gia đầu tư lợi nhuận cao hoặc làm nhiệm vụ trực tuyến nhận hoa hồng, ban đầu trả thưởng nhỏ để tạo lòng tin rồi yêu cầu nạp số tiền lớn.",
    signs: [
      "Hứa hẹn thu nhập cao, lợi nhuận ổn định hoặc việc nhẹ lương cao không cần kinh nghiệm.",
      "Yêu cầu nạp tiền đặt cọc, nâng cấp tài khoản hoặc làm nhiệm vụ theo nhóm trên ứng dụng nhắn tin.",
      "Khi muốn rút tiền, hệ thống báo lỗi và đòi đóng thêm phí hoặc thuế để mở khóa.",
      "Thúc giục nạp tiền gấp với lý do sắp hết suất hoặc mất tiền đã nạp trước đó.",
    ],
    dos: [
      "Dừng mọi giao dịch nạp thêm tiền ngay khi thấy dấu hiệu bất thường.",
      "Tự xác minh thông tin doanh nghiệp hoặc nền tảng qua kênh chính thức do mình tự tra cứu.",
      "Hỏi ý kiến người thân trước khi chuyển tiền hoặc vay mượn để nạp vào hệ thống.",
    ],
    donts: [
      "Không chuyển tiền đặt cọc, phí mở khóa hay nâng cấp tài khoản theo hướng dẫn qua chat.",
      "Không cung cấp mã OTP, mật khẩu ngân hàng hoặc ví điện tử.",
      "Không tiếp tục nạp thêm tiền với hy vọng lấy lại khoản tiền đã mất.",
    ],
  },
  {
    family: "fake_receipt",
    title: "Giả mạo biên lai chuyển khoản",
    shortDescription:
      "Kẻ gian tạo ảnh chụp màn hình biên lai chuyển tiền giả hoặc gửi thông báo giả mạo nhằm chiếm đoạt hàng hóa, dịch vụ trước khi tiền thực sự vào tài khoản.",
    signs: [
      "Người mua gửi ảnh biên lai chuyển khoản nhưng tài khoản nhận chưa ghi nhận biến động số dư.",
      "Viện cớ lỗi mạng, ngân hàng xử lý chậm để hối thúc giao hàng hoặc hoàn tiền thừa ngay.",
      "Gửi đường dẫn lạ yêu cầu người bán bấm vào để xác nhận nhận tiền.",
      "Thông tin trên ảnh biên lai có dấu hiệu chỉnh sửa về phông chữ, thời gian hoặc số tiền.",
    ],
    dos: [
      "Kiểm tra trực tiếp số dư thực tế trong ứng dụng ngân hàng hoặc ví điện tử của mình.",
      "Chỉ giao hàng hoặc cung cấp dịch vụ sau khi tiền đã ghi có thực sự trong tài khoản.",
      "Thoát cuộc trò chuyện và hỏi người thân hoặc đồng nghiệp nếu bị hối thúc bất thường.",
    ],
    donts: [
      "Không tin vào ảnh chụp màn hình biên lai khi tài khoản chưa nhận được tiền.",
      "Không bấm vào đường dẫn lạ do người mua gửi để nhận tiền hoặc xác nhận giao dịch.",
      "Không cung cấp mã OTP, mật khẩu hoặc chuyển ngược lại tiền thừa khi chưa đối soát.",
    ],
  },
] as const;
