function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildResetPasswordEmailHtml(params: {
  fullName: string;
  resetLink: string;
  expiresInMinutes?: number;
}): string {
  const safeName = escapeHtml(params.fullName || 'bạn');
  const safeLink = escapeHtml(params.resetLink);
  const expires = params.expiresInMinutes ?? 15;
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Đặt lại mật khẩu - RentGo</title>
</head>
<body style="margin:0;padding:0;background-color:#F6F7F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1A202C;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F6F7F9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;border:1px solid #E5E7EB;overflow:hidden;box-shadow:0 4px 20px rgba(15,23,42,0.06);">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#F97316 0%,#EA580C 100%);padding:28px 32px;text-align:center;">
              <div style="font-size:26px;font-weight:800;letter-spacing:1px;color:#FFFFFF;margin:0;">RENTGO</div>
              <div style="font-size:13px;color:#FFEDD5;margin-top:4px;">Dịch vụ thuê xe hiện đại &amp; tin cậy</div>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:36px 32px 28px 32px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#111827;">
                Yêu cầu đặt lại mật khẩu
              </h1>
              <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#374151;">
                Xin chào <strong>${safeName}</strong>,
              </p>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#4B5563;">
                Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản RentGo của bạn. Nhấn vào nút bên dưới để tạo mật khẩu mới:
              </p>

              <!-- CTA Button -->
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto 24px auto;">
                <tr>
                  <td align="center" style="border-radius:10px;background-color:#F97316;">
                    <a href="${safeLink}" target="_blank" rel="noopener noreferrer"
                       style="display:inline-block;padding:14px 32px;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                      Đặt lại mật khẩu
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Expiry notice -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
                <tr>
                  <td style="background-color:#FFF7ED;border:1px solid #FED7AA;border-radius:10px;padding:12px 16px;font-size:13px;line-height:1.5;color:#9A3412;">
                    ⏱️ <strong>Lưu ý:</strong> Liên kết này chỉ có hiệu lực trong <strong>${expires} phút</strong> và chỉ sử dụng được một lần.
                  </td>
                </tr>
              </table>

              <!-- Fallback link -->
              <p style="margin:0 0 8px 0;font-size:13px;color:#6B7280;">
                Nếu nút trên không hoạt động, bạn có thể sao chép và dán đường dẫn sau vào trình duyệt:
              </p>
              <p style="margin:0 0 24px 0;font-size:12px;line-height:1.5;word-break:break-all;background-color:#F9FAFB;border:1px solid #E5E7EB;border-radius:8px;padding:10px 12px;">
                <a href="${safeLink}" target="_blank" rel="noopener noreferrer" style="color:#EA580C;text-decoration:none;">${safeLink}</a>
              </p>

              <hr style="border:none;border-top:1px solid #E5E7EB;margin:0 0 20px 0;" />

              <p style="margin:0;font-size:13px;line-height:1.6;color:#6B7280;">
                Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email — mật khẩu hiện tại của bạn sẽ không thay đổi.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F9FAFB;padding:18px 32px;text-align:center;border-top:1px solid #F3F4F6;">
              <p style="margin:0;font-size:12px;color:#9CA3AF;">
                © ${year} RentGo Car Rental. Email này được gửi tự động, vui lòng không phản hồi.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
