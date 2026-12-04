export const DEFAULT_ERROR_MESSAGE = "Đã có lỗi xảy ra. Vui lòng thử lại.";

/** Thrown fetch (API down, DNS, timeout): not an API code, so the web owns it. */
export const NETWORK_ERROR = "network_error";

/**
 * Vietnamese copy per API error code. The API's English `message` is for logs; users see these.
 * `errors.test.ts` fails when the contract gains a code with no entry here.
 */
const MESSAGES: Record<string, string> = {
  account_unavailable: "Tài khoản này hiện không dùng được. Liên hệ hỗ trợ nếu bạn cần giúp.",
  adult_eligibility_required: "Kèo này chỉ dành cho người từ 18 tuổi. Cập nhật ngày sinh trong hồ sơ để tham gia.",
  already_participating: "Bạn đã ở trong kèo này rồi.",
  attendance_window_closed: "Đã hết thời gian ghi nhận có mặt cho kèo này.",
  authentication_required: "Bạn cần đăng nhập để tiếp tục.",
  authentication_unavailable: "Đăng nhập tạm thời gián đoạn. Vui lòng thử lại sau ít phút.",
  capacity_below_occupied: "Số chỗ mới ít hơn số người đã tham gia.",
  conflict: "Dữ liệu vừa được người khác thay đổi. Tải lại trang rồi thử lại.",
  date_of_birth_locked: "Ngày sinh đã được xác nhận nên không thể đổi nữa.",
  email_already_registered: "Email này đã có tài khoản. Hãy đăng nhập hoặc đặt lại mật khẩu.",
  forbidden: "Bạn không có quyền thực hiện thao tác này.",
  idempotency_key_required: "Yêu cầu thiếu mã chống gửi trùng. Tải lại trang rồi thử lại.",
  internal_error: "Máy chủ gặp lỗi. Vui lòng thử lại.",
  invalid_access_token: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  invalid_credentials: "Email hoặc mật khẩu không đúng.",
  invalid_filter: "Bộ lọc không hợp lệ. Kiểm tra lại điều kiện tìm kiếm.",
  invalid_json: "Dữ liệu gửi lên không đọc được. Tải lại trang rồi thử lại.",
  invalid_or_expired_token: "Liên kết không hợp lệ hoặc đã hết hạn. Hãy yêu cầu một liên kết mới.",
  match_full: "Kèo đã đủ người.",
  match_not_open: "Kèo này không còn nhận người tham gia.",
  method_not_allowed: "Thao tác này không được hỗ trợ.",
  not_found: "Không tìm thấy nội dung bạn cần.",
  payment_hold_expired: "Đã hết thời gian giữ chỗ để thanh toán. Vui lòng tham gia lại nếu kèo còn chỗ.",
  rate_limited: "Bạn thao tác quá nhanh. Chờ một chút rồi thử lại.",
  request_body_too_large: "Dữ liệu gửi lên quá lớn.",
  request_cancelled: "Yêu cầu đã bị huỷ. Vui lòng thử lại.",
  review_not_allowed: "Bạn chưa thể đánh giá cho kèo này.",
  review_window_closed: "Đã hết thời gian đánh giá cho kèo này.",
  route_not_found: "Không tìm thấy nội dung bạn cần.",
  schedule_conflict: "Bạn đã có kèo khác trùng giờ.",
  validation_failed: "Một số thông tin chưa hợp lệ. Kiểm tra lại các ô được đánh dấu.",
  [NETWORK_ERROR]: "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.",
};

export function messageFor(code: string): string {
  return Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : DEFAULT_ERROR_MESSAGE;
}

/** An API failure: `code` is the contract's machine code, `message` the API's English text (log it, don't show it). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type ErrorBody = { error: { code: string; message: string; requestId?: string; details?: Record<string, unknown> } };

function isErrorBody(value: unknown): value is ErrorBody {
  const error = (value as ErrorBody | null)?.error;
  return typeof error === "object" && error !== null && typeof error.code === "string" && typeof error.message === "string";
}

/** Returns `data` from an openapi-fetch result, or throws ApiError. A proxy's HTML/plain error page becomes internal_error. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  const { error, response } = result;
  if (error === undefined && response.ok) return result.data as T;
  if (isErrorBody(error)) {
    const { code, message, requestId, details } = error.error;
    throw new ApiError(response.status, code, message, requestId, details);
  }
  throw new ApiError(response.status, "internal_error", `Unexpected ${response.status} response from the API.`);
}
