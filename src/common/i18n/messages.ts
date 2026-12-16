import { getRequestLang, type SupportedLang } from './request-lang.context.js';

type MessageEntry = Record<SupportedLang, string>;

export const MESSAGES = {
  // Auth & Guards
  AUTH_MISSING_TOKEN: {
    vi: 'Vui lòng đăng nhập để tiếp tục.',
    en: 'Please sign in to continue.',
  },
  AUTH_INVALID_TOKEN: {
    vi: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
    en: 'Your session is invalid or has expired. Please sign in again.',
  },
  AUTH_FORBIDDEN: {
    vi: 'Bạn không có quyền thực hiện thao tác này.',
    en: 'You do not have permission to perform this action.',
  },
  AUTH_FULL_NAME_MIN: {
    vi: 'Họ và tên phải có ít nhất 2 ký tự.',
    en: 'Full name must be at least 2 characters long.',
  },
  AUTH_EMAIL_EXISTS: {
    vi: 'Email này đã được đăng ký. Vui lòng sử dụng email khác hoặc đăng nhập.',
    en: 'This email is already registered. Please use another email or sign in.',
  },
  AUTH_INVALID_CREDENTIALS: {
    vi: 'Email hoặc mật khẩu không chính xác.',
    en: 'Invalid email or password.',
  },
  AUTH_MISSING_REFRESH_TOKEN: {
    vi: 'Thiếu mã làm mới phiên đăng nhập.',
    en: 'Missing refresh token.',
  },
  AUTH_INVALID_REFRESH_TOKEN: {
    vi: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
    en: 'Invalid or expired refresh token.',
  },
  AUTH_REVOKED_REFRESH_TOKEN: {
    vi: 'Phiên đăng nhập đã bị thu hồi hoặc hết hạn. Vui lòng đăng nhập lại.',
    en: 'Refresh token has been revoked or expired.',
  },
  AUTH_ACCOUNT_UNAVAILABLE: {
    vi: 'Tài khoản không tồn tại hoặc đã bị khóa.',
    en: 'User account is unavailable.',
  },
  AUTH_USER_NOT_FOUND: {
    vi: 'Không tìm thấy thông tin người dùng.',
    en: 'User not found.',
  },
  AUTH_PROFILE_EMPTY_UPDATE: {
    vi: 'Vui lòng cung cấp ít nhất một thông tin cần cập nhật (họ tên, số điện thoại hoặc ảnh đại diện).',
    en: 'Please provide at least one field to update (full name, phone number, or avatar).',
  },
  AUTH_AVATAR_REQUIRED: {
    vi: 'Vui lòng chọn tệp ảnh đại diện để tải lên.',
    en: 'Please select an avatar image file to upload.',
  },
  AUTH_AVATAR_INVALID_TYPE: {
    vi: 'Chỉ hỗ trợ tệp ảnh định dạng JPG, PNG, WEBP hoặc AVIF.',
    en: 'Only JPG, PNG, WEBP, or AVIF image files are allowed.',
  },
  AUTH_STORAGE_UNAVAILABLE: {
    vi: 'Dịch vụ lưu trữ ảnh hiện đang tạm gián đoạn. Vui lòng thử lại sau.',
    en: 'Image storage service is temporarily unavailable. Please try again later.',
  },
  AUTH_CURRENT_PASSWORD_WRONG: {
    vi: 'Mật khẩu hiện tại không chính xác.',
    en: 'Current password is incorrect.',
  },
  AUTH_NEW_PASSWORD_SAME: {
    vi: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
    en: 'New password must be different from the current password.',
  },
  AUTH_PASSWORD_UPDATED: {
    vi: 'Đổi mật khẩu thành công.',
    en: 'Password updated successfully.',
  },
  AUTH_FORGOT_PASSWORD_SENT: {
    vi: 'Nếu email tồn tại trong hệ thống, chúng tôi đã gửi liên kết đặt lại mật khẩu.',
    en: 'If an account with that email exists, a password reset link has been sent.',
  },
  AUTH_RESET_TOKEN_INVALID: {
    vi: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn. Vui lòng yêu cầu lại.',
    en: 'Invalid or expired password reset token. Please request a new one.',
  },
  AUTH_PASSWORD_RESET_SUCCESS: {
    vi: 'Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
    en: 'Password has been reset successfully. You can now sign in with your new password.',
  },

  // Cars & Images
  CAR_NOT_FOUND: {
    vi: 'Không tìm thấy xe với mã #{id}.',
    en: 'Car #{id} not found.',
  },
  CAR_IMAGE_INVALID_TYPE: {
    vi: 'Chỉ hỗ trợ tệp ảnh định dạng JPG, PNG, WEBP, AVIF hoặc SVG.',
    en: 'Only JPG, PNG, WEBP, AVIF, or SVG image files are allowed.',
  },
  CAR_IMAGE_REQUIRED: {
    vi: 'Vui lòng chọn tệp ảnh để tải lên.',
    en: 'Please select an image file to upload.',
  },
  CAR_IMAGE_NOT_FOUND: {
    vi: 'Không tìm thấy ảnh #{imageId} của xe #{carId}.',
    en: 'Image #{imageId} for car #{carId} not found.',
  },
  CAR_IMAGE_UPLOAD_FAILED: {
    vi: 'Không thể tải ảnh lên máy chủ lưu trữ. Vui lòng thử lại sau.',
    en: 'Failed to upload image. Please try again later.',
  },
  CAR_SALE_PRICE_INVALID: {
    vi: 'Giá khuyến mãi không được lớn hơn giá gốc.',
    en: 'Discounted price cannot be greater than the regular price.',
  },
  CAR_TYPE_NOT_FOUND: {
    vi: 'Loại xe #{id} không tồn tại.',
    en: 'Car type #{id} does not exist.',
  },
  CAR_LOCATION_NOT_FOUND: {
    vi: 'Địa điểm #{id} không tồn tại.',
    en: 'Location #{id} does not exist.',
  },
  CAR_SOFT_DELETED: {
    vi: 'Xe đang có đơn thuê liên quan nên đã được chuyển sang trạng thái tạm ngừng cho thuê.',
    en: 'This car has existing rental orders and has been marked as unavailable.',
  },
  CAR_AVAILABILITY_INVALID_DATES: {
    vi: 'Ngày bắt đầu hoặc ngày kết thúc không hợp lệ.',
    en: 'Invalid start or end date.',
  },
  CAR_AVAILABILITY_RANGE_INVALID: {
    vi: 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.',
    en: 'End date must be on or after the start date.',
  },

  // Orders, Coupons & PayPal
  ORDER_NOT_FOUND: {
    vi: 'Không tìm thấy đơn thuê xe #{id}.',
    en: 'Order #{id} not found.',
  },
  ORDER_CAPTURE_CANCELLED: {
    vi: 'Không thể thanh toán cho đơn hàng đã bị hủy.',
    en: 'Cannot complete payment for a cancelled order.',
  },
  ORDER_CANCEL_PAID: {
    vi: 'Không thể hủy đơn hàng đã thanh toán thành công.',
    en: 'Cannot cancel an order that has already been paid.',
  },
  ORDER_DROPOFF_BEFORE_PICKUP: {
    vi: 'Ngày trả xe phải lớn hơn hoặc bằng ngày nhận xe.',
    en: 'Drop-off date must be on or after the pick-up date.',
  },
  ORDER_CAR_ALREADY_BOOKED: {
    vi: 'Xe đã được đặt trong khoảng thời gian này. Vui lòng chọn ngày khác.',
    en: 'This car is already booked for the selected dates. Please choose different dates.',
  },
  COUPON_INVALID_OR_EXPIRED: {
    vi: 'Mã giảm giá không hợp lệ, đã hết hạn hoặc đã hết lượt sử dụng.',
    en: 'Invalid, expired, or fully redeemed coupon code.',
  },
  COUPON_OUT_OF_STOCK: {
    vi: 'Mã giảm giá đã hết lượt sử dụng.',
    en: 'This coupon has reached its usage limit.',
  },
  COUPON_MIN_ORDER_NOT_MET: {
    vi: 'Đơn hàng cần đạt tối thiểu ${amount} để áp dụng mã giảm giá này.',
    en: 'Minimum order amount for this coupon is ${amount}.',
  },
  PAYPAL_UNAVAILABLE: {
    vi: 'Cổng thanh toán PayPal hiện chưa khả dụng. Vui lòng thử lại sau.',
    en: 'PayPal payment gateway is currently unavailable. Please try again later.',
  },
  PAYPAL_AUTH_FAILED: {
    vi: 'Không thể kết nối xác thực với PayPal. Vui lòng thử lại sau.',
    en: 'Could not authenticate with PayPal. Please try again later.',
  },
  PAYPAL_CREATE_FAILED: {
    vi: 'Không thể khởi tạo giao dịch PayPal. Vui lòng thử lại sau.',
    en: 'Could not create PayPal payment session. Please try again later.',
  },
  PAYPAL_CAPTURE_FAILED: {
    vi: 'Xác nhận thanh toán PayPal thất bại. Vui lòng kiểm tra lại giao dịch.',
    en: 'Failed to confirm PayPal payment. Please check your transaction.',
  },
  PAYPAL_NOT_COMPLETED: {
    vi: 'Giao dịch PayPal chưa hoàn tất (trạng thái: {status}).',
    en: 'PayPal payment was not completed (status: {status}).',
  },
  PAYPAL_UNREACHABLE: {
    vi: 'Không thể kết nối tới hệ thống PayPal. Vui lòng thử lại sau.',
    en: 'Unable to reach PayPal right now. Please try again later.',
  },

  // Reviews
  REVIEW_NOT_FOUND: {
    vi: 'Không tìm thấy đánh giá #{id}.',
    en: 'Review #{id} not found.',
  },
  REVIEW_RENTAL_REQUIRED: {
    vi: 'Bạn chỉ có thể đánh giá xe sau khi đã thuê và thanh toán thành công.',
    en: 'You can only review a car that you have rented and paid for.',
  },
  REVIEW_EDIT_FORBIDDEN: {
    vi: 'Bạn chỉ có thể chỉnh sửa đánh giá của chính mình.',
    en: 'You can only edit your own reviews.',
  },
  REVIEW_DELETE_FORBIDDEN: {
    vi: 'Bạn chỉ có thể xóa đánh giá của chính mình.',
    en: 'You can only delete your own reviews.',
  },
  REVIEW_EMPTY_UPDATE: {
    vi: 'Vui lòng nhập ít nhất một nội dung cần cập nhật (nội dung, số sao hoặc nghề nghiệp).',
    en: 'Please provide at least one field to update (content, rating, or job title).',
  },

  // Notifications
  NOTIFICATION_NOT_FOUND: {
    vi: 'Không tìm thấy thông báo #{id}.',
    en: 'Notification #{id} not found.',
  },
  NOTIF_ORDER_CREATED_TITLE: {
    vi: 'Đặt xe thành công ({code})',
    en: 'Order {code} created',
  },
  NOTIF_ORDER_CREATED_BODY: {
    vi: 'Đơn thuê xe {code} với tổng giá trị ${total} đã được tạo thành công.',
    en: 'Your rental order {code} (${total}) has been created.',
  },
  NOTIF_PAYMENT_SUCCEEDED_TITLE: {
    vi: 'Thanh toán thành công ({code})',
    en: 'Payment confirmed for {code}',
  },
  NOTIF_PAYMENT_SUCCEEDED_BODY: {
    vi: 'Thanh toán ${total} cho đơn hàng {code} đã được xác nhận.',
    en: 'Your payment of ${total} for order {code} has been confirmed.',
  },
  NOTIF_ORDER_CANCELLED_TITLE: {
    vi: 'Đơn hàng {code} đã bị hủy',
    en: 'Order {code} cancelled',
  },
  NOTIF_ORDER_CANCELLED_BODY: {
    vi: 'Đơn thuê xe {code} của bạn đã được hủy.',
    en: 'Your rental order {code} has been cancelled.',
  },
  NOTIF_ORDER_STATUS_TITLE: {
    vi: 'Cập nhật trạng thái đơn {code}',
    en: 'Order {code} status updated',
  },
  NOTIF_ORDER_STATUS_BODY: {
    vi: 'Trạng thái đơn hàng {code} của bạn đã được chuyển sang: {status}.',
    en: 'Your order {code} status has been updated to: {status}.',
  },

  // Admin Coupons
  COUPON_PERCENT_OVER_100: {
    vi: 'Mức giảm theo phần trăm không được vượt quá 100%.',
    en: 'Percentage discount cannot exceed 100%.',
  },
  COUPON_CODE_REQUIRED: {
    vi: 'Vui lòng nhập mã giảm giá.',
    en: 'Coupon code is required.',
  },
  COUPON_CODE_EXISTS: {
    vi: 'Mã giảm giá "{code}" đã tồn tại.',
    en: 'Coupon code "{code}" already exists.',
  },
  COUPON_NOT_FOUND: {
    vi: 'Không tìm thấy mã giảm giá #{id}.',
    en: 'Coupon #{id} not found.',
  },
  COUPON_EMPTY_UPDATE: {
    vi: 'Vui lòng cung cấp ít nhất một thông tin cần cập nhật.',
    en: 'Please provide at least one field to update.',
  },

  // Add-ons
  ADDON_INVALID: {
    vi: 'Một hoặc nhiều phụ kiện/bảo hiểm bạn chọn không tồn tại hoặc đã ngừng cung cấp.',
    en: 'One or more selected add-ons are invalid or unavailable.',
  },

  // Admin Users
  ADMIN_USER_SELF_DEACTIVATE: {
    vi: 'Bạn không thể tự khóa tài khoản của chính mình.',
    en: 'You cannot deactivate your own account.',
  },
  ADMIN_USER_SELF_DEMOTE: {
    vi: 'Bạn không thể tự hạ quyền quản trị của chính mình.',
    en: 'You cannot remove your own admin role.',
  },
  ADMIN_USER_EMPTY_UPDATE: {
    vi: 'Vui lòng cung cấp ít nhất một trường cần cập nhật (quyền hoặc trạng thái hoạt động).',
    en: 'Please provide at least one field to update (role or active status).',
  },

  // KYC
  KYC_LICENSE_NUMBER_REQUIRED: {
    vi: 'Vui lòng nhập số GPLX/CCCD hợp lệ (tối thiểu 5 ký tự).',
    en: 'Please enter a valid license/ID number (at least 5 characters).',
  },
  KYC_LICENSE_IMAGE_REQUIRED: {
    vi: 'Vui lòng tải lên ảnh chụp GPLX/CCCD.',
    en: 'Please upload a photo of your driver license or ID card.',
  },
  NOTIF_KYC_APPROVED_TITLE: {
    vi: 'Hồ sơ GPLX/CCCD đã được duyệt',
    en: 'Identity verification approved',
  },
  NOTIF_KYC_APPROVED_BODY: {
    vi: 'Hồ sơ xác minh GPLX/CCCD của bạn đã được phê duyệt thành công.',
    en: 'Your driver license / ID verification has been approved.',
  },
  NOTIF_KYC_REJECTED_TITLE: {
    vi: 'Hồ sơ GPLX/CCCD cần bổ sung',
    en: 'Identity verification rejected',
  },
  NOTIF_KYC_REJECTED_BODY: {
    vi: 'Hồ sơ xác minh GPLX/CCCD chưa đạt yêu cầu.{note} Vui lòng cập nhật lại trong trang Hồ sơ.',
    en: 'Your driver license / ID verification was rejected.{note} Please resubmit on your Profile page.',
  },

  // Google OAuth
  GOOGLE_NOT_CONFIGURED: {
    vi: 'Đăng nhập bằng Google hiện chưa được cấu hình trên máy chủ.',
    en: 'Google Sign-In is not configured on the server.',
  },
  GOOGLE_TOKEN_INVALID: {
    vi: 'Token xác thực Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
    en: 'Invalid or expired Google ID token. Please try again.',
  },
  GOOGLE_ACCOUNT_LOCKED: {
    vi: 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ bộ phận hỗ trợ.',
    en: 'Your account has been locked. Please contact support.',
  },

  // Extend Rental
  ORDER_EXTEND_INVALID_STATUS: {
    vi: 'Chỉ có thể gia hạn đơn hàng đang ở trạng thái đã thanh toán hoặc chờ thanh toán.',
    en: 'Only paid or pending orders can be extended.',
  },
  ORDER_EXTEND_DATE_INVALID: {
    vi: 'Ngày trả xe mới phải lớn hơn ngày trả xe hiện tại.',
    en: 'New drop-off date must be after the current drop-off date.',
  },
  ORDER_EXTEND_CONFLICT: {
    vi: 'Xe đã được đặt trong khoảng thời gian gia hạn này.',
    en: 'This car is already booked during the requested extension period.',
  },
  NOTIF_ORDER_EXTENDED_TITLE: {
    vi: 'Gia hạn đơn {code} thành công',
    en: 'Order {code} extended',
  },
  NOTIF_ORDER_EXTENDED_BODY: {
    vi: 'Đơn {code} đã được gia hạn thêm {days} ngày đến {date} (+${amount}).',
    en: 'Order {code} has been extended by {days} day(s) until {date} (+${amount}).',
  },

  // Loyalty Points
  LOYALTY_POINTS_INSUFFICIENT: {
    vi: 'Số điểm thưởng hiện có không đủ để quy đổi.',
    en: 'You do not have enough loyalty points for this redemption.',
  },
  LOYALTY_POINTS_EXCEED_CAP: {
    vi: 'Số điểm sử dụng tối đa chỉ được giảm không quá 30% giá trị đơn hàng.',
    en: 'Loyalty points can cover at most 30% of the order amount.',
  },
  NOTIF_LOYALTY_EARNED_TITLE: {
    vi: 'Bạn vừa nhận được +{points} điểm thưởng!',
    en: 'You earned +{points} loyalty points!',
  },
  NOTIF_LOYALTY_EARNED_BODY: {
    vi: 'Bạn được cộng {points} điểm thưởng từ đơn thuê xe {code}.',
    en: 'You earned {points} loyalty points from rental order {code}.',
  },

  // Rental Reminders
  NOTIF_PICKUP_REMINDER_TITLE: {
    vi: 'Nhắc lịch nhận xe ({code})',
    en: 'Upcoming pick-up reminder ({code})',
  },
  NOTIF_PICKUP_REMINDER_BODY: {
    vi: 'Đơn {code} ({car}) sắp đến lịch nhận xe vào ngày {date}. Chúc bạn có chuyến đi an toàn!',
    en: 'Your rental {code} ({car}) is scheduled for pick-up on {date}. Have a great trip!',
  },
  NOTIF_DROPOFF_REMINDER_TITLE: {
    vi: 'Nhắc lịch trả xe ({code})',
    en: 'Upcoming drop-off reminder ({code})',
  },
  NOTIF_DROPOFF_REMINDER_BODY: {
    vi: 'Đơn {code} ({car}) sắp đến hạn trả xe vào ngày {date}. Vui lòng chuẩn bị trả xe đúng giờ.',
    en: 'Your rental {code} ({car}) is due for drop-off on {date}. Please prepare for return.',
  },

  // Live Chat
  CHAT_EMPTY_CONTENT: {
    vi: 'Vui lòng nhập nội dung tin nhắn.',
    en: 'Message content cannot be empty.',
  },
  NOTIF_NEW_MESSAGE_TITLE: {
    vi: 'Tin nhắn mới về đơn {code}',
    en: 'New message on order {code}',
  },
  NOTIF_NEW_MESSAGE_BODY: {
    vi: 'Quản trị viên đã gửi tin nhắn mới về đơn hàng {code}: "{preview}"',
    en: 'Support sent a new message on order {code}: "{preview}"',
  },

  // SOS Roadside Assistance
  SOS_ORDER_NOT_PAID: {
    vi: 'Chỉ có thể gửi yêu cầu cứu hộ khẩn cấp cho đơn thuê xe đã thanh toán.',
    en: 'Emergency roadside assistance is only available for paid rental orders.',
  },
  SOS_NOT_FOUND: {
    vi: 'Không tìm thấy yêu cầu cứu hộ #{id}.',
    en: 'SOS request #{id} not found.',
  },
  SOS_IMAGE_INVALID_TYPE: {
    vi: 'Chỉ hỗ trợ tệp ảnh định dạng JPG, PNG, WEBP hoặc AVIF.',
    en: 'Only JPG, PNG, WEBP, or AVIF image files are allowed.',
  },
  NOTIF_SOS_ALERT_TITLE: {
    vi: '🚨 Cứu hộ khẩn cấp ({code})',
    en: '🚨 Emergency SOS Alert ({code})',
  },
  NOTIF_SOS_ALERT_BODY: {
    vi: 'Khách {customer} ({phone}) cần hỗ trợ xe {car} — sự cố: {issue}.',
    en: 'Customer {customer} ({phone}) requested roadside assistance for {car} — issue: {issue}.',
  },
  NOTIF_SOS_UPDATED_TITLE: {
    vi: 'Cập nhật cứu hộ đơn {code}',
    en: 'Roadside assistance update ({code})',
  },
  NOTIF_SOS_UPDATED_BODY: {
    vi: 'Yêu cầu cứu hộ của bạn đã chuyển sang trạng thái: {status}.{note}',
    en: 'Your roadside assistance request status is now: {status}.{note}',
  },
} as const satisfies Record<string, MessageEntry>;

export type MessageKey = keyof typeof MESSAGES;

export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const lang = getRequestLang();
  let template: string = MESSAGES[key][lang];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}
