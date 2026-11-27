import { ReporterReview } from "../cases/review";

/**
 * @file api.ts
 * @description Helper gọi các API ca báo cáo phía client (Reporter API client).
 */

export interface CreateCaseResponse {
  id: string;
  access_token: string;
  status: string;
  review?: ReporterReview;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
  };
}

/**
 * Ánh xạ mã lỗi HTTP hoặc API error code sang thông báo tiếng Việt trung thực, dễ hiểu
 */
export function mapApiErrorToMessage(
  status: number,
  data?: ApiErrorResponse | null
): string {
  if (data?.error?.message) {
    return data.error.message;
  }

  switch (status) {
    case 400:
      return "Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại thông tin.";
    case 401:
      return "Phiên làm việc đã hết hạn hoặc bạn không có quyền truy cập.";
    case 404:
      return "Không tìm thấy hồ sơ ca hoặc bạn không có quyền xem.";
    case 413:
      return "Kích thước tệp đính kèm vượt quá giới hạn cho phép (tối đa 2MB).";
    case 415:
      return "Định dạng tệp không được hỗ trợ. Vui lòng chỉ chọn ảnh PNG hoặc JPEG.";
    case 429:
      return "Bạn đã gửi quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau 1 giờ.";
    case 503:
      return "Hệ thống AI đang tạm thời gián đoạn hoặc quá tải. Bạn vẫn có thể điền thông tin thủ công.";
    default:
      return "Đã xảy ra lỗi không mong muốn khi kết nối với máy chủ. Vui lòng thử lại.";
  }
}

/**
 * Gửi báo cáo tạo ca mới: POST /api/cases (multipart/form-data)
 */
export async function submitCaseReport(params: {
  text?: string;
  imageBlob?: Blob;
  signal?: AbortSignal;
}): Promise<CreateCaseResponse> {
  const formData = new FormData();
  if (params.text && params.text.trim()) {
    formData.append("text", params.text.trim());
  }
  if (params.imageBlob) {
    formData.append("image", params.imageBlob, "evidence.jpg");
  }

  const response = await fetch("/api/cases", {
    method: "POST",
    body: formData,
    signal: params.signal,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = mapApiErrorToMessage(response.status, data);
    throw new Error(message);
  }

  return data as CreateCaseResponse;
}

/**
 * Lấy chi tiết review ca: GET /api/cases/:id với header x-case-token
 */
export async function fetchCaseReview(
  caseId: string,
  token: string,
  signal?: AbortSignal
): Promise<{ review: ReporterReview }> {
  const response = await fetch(`/api/cases/${caseId}`, {
    method: "GET",
    headers: {
      "x-case-token": token,
    },
    signal,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = mapApiErrorToMessage(response.status, data);
    throw new Error(message);
  }

  return data as { review: ReporterReview };
}

/**
 * Xác nhận / chỉnh sửa thông tin ca: PATCH /api/cases/:id với action reporter_confirm
 */
export async function confirmCaseReport(params: {
  caseId: string;
  token: string;
  entities: Array<{ id: string; value: string }>;
  newEntities?: Array<{ type: "account" | "phone" | "url" | "domain"; value: string; bank?: string }>;
  amountVnd?: number | null;
  transactionTime?: string | null;
  signal?: AbortSignal;
}): Promise<{ success: boolean; status: string; review: ReporterReview }> {
  const response = await fetch(`/api/cases/${params.caseId}`, {
    method: "PATCH",
    headers: {
      "x-case-token": params.token,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      action: "reporter_confirm",
      entities: params.entities,
      new_entities: params.newEntities,
      amount_vnd: params.amountVnd,
      transaction_time: params.transactionTime,
    }),
    signal: params.signal,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = mapApiErrorToMessage(response.status, data);
    throw new Error(message);
  }

  return data;
}
