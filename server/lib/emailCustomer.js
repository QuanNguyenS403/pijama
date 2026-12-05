// 🔒 DỮ LIỆU ĐÃ KHOÁ — xem PROTECTED-DATA.md trước khi sửa file này.
// Chỉ chỉnh sửa khi có yêu cầu rõ ràng, cụ thể nhắm đúng vào nội dung file này.
import { getTransporter } from './emailConfig.js'
import { isPreOrderItem } from '../../src/lib/productUtils.js'

function getPreOrderEmailInfo(order) {
  const preOrderItems = (order?.items || []).filter((i) => isPreOrderItem(i))
  const hasPreOrder = !!(order?.hasPreOrder || preOrderItems.length > 0)
  const preOrderNames = preOrderItems
    .map((i) => i.productName || i.name)
    .filter((v, idx, arr) => v && arr.indexOf(v) === idx)
  const preOrderDisplay = preOrderNames.length > 0 ? preOrderNames.join(' & ') : 'Sản phẩm Đặt Trước'
  const isSplitShipping = order?.deliveryOption === 'SPLIT_SHIPPING'
  return { hasPreOrder, preOrderDisplay, isSplitShipping }
}

// Helper format VND
const formatVND = (amount) => Number(amount || 0).toLocaleString('vi-VN') + 'đ'

export function escapeHtml(str) {
  if (!str || typeof str !== 'string') return ''
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;')
}

const EMAIL_GOOGLE_FONTS_LINK = `<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap" rel="stylesheet">`
const FONT_HEADING = "'Google Sans', Roboto, Arial, sans-serif"
const FONT_BODY = "Roboto, Arial, sans-serif"

function buildTotalTableHTML(order, finalLabel = 'Tổng cộng') {
  const subtotal = Number(order?.subtotal || 0)
  const tierDiscount = Number(order?.tierDiscountAmount || 0)
  const voucherDiscount = Number(order?.voucherDiscount || 0)
  const bankTransferDiscount = Number(order?.bankTransferDiscount || 0)
  const totalDiscount = Number(order?.discount || 0)
  const shippingFee = Number(order?.shippingFee || 0)
  const total = Number(order?.total || 0)

  const hasDetailedDiscounts = tierDiscount > 0 || voucherDiscount > 0 || bankTransferDiscount > 0
  let discountRows = ''
  if (hasDetailedDiscounts) {
    if (tierDiscount > 0) {
      discountRows += `
      <tr>
        <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#4A3F38;">Ưu đãi Hạng Hội Viên</td>
        <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#2E7D32;font-weight:500;text-align:right;">-${formatVND(tierDiscount)}</td>
      </tr>`
    }
    if (voucherDiscount > 0) {
      const codeSuffix = order?.voucherCode ? ` (${escapeHtml(order.voucherCode)})` : ''
      discountRows += `
      <tr>
        <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#4A3F38;">Giảm giá Voucher${codeSuffix}</td>
        <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#2E7D32;font-weight:500;text-align:right;">-${formatVND(voucherDiscount)}</td>
      </tr>`
    }
    if (bankTransferDiscount > 0) {
      discountRows += `
      <tr>
        <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#4A3F38;">Ưu đãi Chuyển khoản VietQR (10%)</td>
        <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#2E7D32;font-weight:500;text-align:right;">-${formatVND(bankTransferDiscount)}</td>
      </tr>`
    }
  } else if (totalDiscount > 0) {
    const codeSuffix = order?.voucherCode ? ` (${escapeHtml(order.voucherCode)})` : ''
    discountRows += `
    <tr>
      <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#4A3F38;">Giảm giá ưu đãi${codeSuffix}</td>
      <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#2E7D32;font-weight:500;text-align:right;">-${formatVND(totalDiscount)}</td>
    </tr>`
  }

  return `
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
    <tr>
      <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#4A3F38;">Tạm tính (tiền hàng)</td>
      <td style="padding:5px 0;font-family:${FONT_BODY};font-size:13px;color:#1A1614;font-weight:500;text-align:right;">${formatVND(subtotal)}</td>
    </tr>
    ${discountRows}
    <tr>
      <td style="padding:5px 0 10px 0;font-family:${FONT_BODY};font-size:13px;color:#4A3F38;">Phí vận chuyển${order?.deliveryOption === 'SPLIT_SHIPPING' ? ' (gồm phụ phí tách giao)' : ''}</td>
      <td style="padding:5px 0 10px 0;font-family:${FONT_BODY};font-size:13px;color:#1A1614;font-weight:500;text-align:right;">${shippingFee === 0 ? 'Miễn phí' : formatVND(shippingFee)}</td>
    </tr>
    <tr>
      <td style="padding:12px 0 0 0;border-top:1px solid #E8DFD5;font-family:${FONT_HEADING};font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#1A1614;">${escapeHtml(finalLabel)}</td>
      <td style="padding:12px 0 0 0;border-top:1px solid #E8DFD5;font-family:${FONT_HEADING};font-size:20px;font-weight:700;color:#631521;text-align:right;">${formatVND(total)}</td>
    </tr>
  </table>`
}

export const sendCustomerEmail = async (order) => {
  const transporter = getTransporter()
  const isBankTransfer = order.payment?.method === 'BANK_TRANSFER'

  let subject = `QuanNguyenS — Đã nhận đơn hàng #${order.orderId} (Chờ xác nhận)`
  let html = buildCODEmailHTML(order)

  if (order.payment?.status === 'PAID') {
    subject = `QuanNguyenS — Đã xác nhận thanh toán đơn #${order.orderId}`
    html = buildPaidEmailHTML(order)
  } else if (isBankTransfer) {
    subject = `QuanNguyenS — Thông tin thanh toán VietQR đơn #${order.orderId}`
    html = buildBankTransferEmailHTML(order)
  }

  await transporter.sendMail({
    from: `"QuanNguyenS Luxury Pajamas" <${process.env.GMAIL_USER}>`,
    to: order.customer.email,
    subject,
    html,
  })

  console.log(`Customer email sent to ${order.customer.email}`)
  return { success: true, recipient: order.customer.email }
}

// ──────────────────────────────────────────────────────────
// Template 3: BANK TRANSFER (VietQR - Chuyển khoản ngân hàng)
// ──────────────────────────────────────────────────────────
export const buildBankTransferEmailHTML = (order) => {
  const transferContent = `QNS ${order.orderId}`
  const bankAcc = process.env.BANK_ACCOUNT_NUMBER || '1050773506'
  const bankName = process.env.BANK_ACCOUNT_NAME || 'NGUYEN DUC QUAN'
  const bankCode = process.env.BANK_CODE || 'VCB'
  const qrUrl = `https://img.vietqr.io/image/${bankCode}-${bankAcc}-compact2.png?amount=${order.total}&addInfo=${encodeURIComponent('QNS ' + order.orderId)}&accountName=${encodeURIComponent(bankName)}`
  const { hasPreOrder, preOrderDisplay, isSplitShipping } = getPreOrderEmailInfo(order)

  return `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Thông tin chuyển khoản đơn hàng #${order.orderId}</title>
  ${EMAIL_GOOGLE_FONTS_LINK}
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: ${FONT_BODY}; background: #F5F0E8; color: #3A3535; padding: 20px; }
    .email-wrapper { max-width: 600px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E8DFD5; }
    .header { background: #631521; padding: 32px 40px; text-align: center; }
    .header-logo { font-family: ${FONT_HEADING}; font-size: 28px; font-weight: 700; color: #FAF8F5; letter-spacing: 2px; }
    .header-tagline { font-family: ${FONT_BODY}; font-size: 11px; color: rgba(245,240,232,0.7); letter-spacing: 3px; text-transform: uppercase; margin-top: 6px; }
    .banner { background: #FAF5F0; border-left: 4px solid #631521; padding: 20px 40px; text-align: center; }
    .banner-badge { display: inline-block; font-family: ${FONT_HEADING}; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: #631521; background: #FFFFFF; border: 1px solid #D4AF37; padding: 4px 12px; border-radius: 2px; }
    .banner-title { font-family: ${FONT_HEADING}; font-size: 20px; color: #631521; margin-top: 10px; font-weight: 700; }
    .banner-subtitle { font-family: ${FONT_BODY}; font-size: 13px; color: #4A3F38; margin-top: 6px; line-height: 1.6; }
    .content { padding: 32px 40px; }
    .greeting { font-family: ${FONT_HEADING}; font-size: 18px; font-weight: 700; margin-bottom: 16px; color: #1A1614; }
    .body-text { font-family: ${FONT_BODY}; font-size: 14px; line-height: 1.7; margin-bottom: 24px; color: #3A3535; }
    .section-label { font-family: ${FONT_HEADING}; font-size: 11px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; color: #631521; border-bottom: 1px solid #E8DFD5; padding-bottom: 8px; margin-bottom: 16px; }
    .qr-card { background: #FAF8F5; border: 1px solid #E8DFD5; padding: 24px; text-align: center; margin-bottom: 24px; border-radius: 4px; }
    .qr-img { max-width: 240px; width: 100%; height: auto; margin: 12px auto; display: block; border-radius: 4px; border: 1px solid #E8DFD5; }
    .bank-table { width: 100%; border-collapse: collapse; background: #FFFFFF; border: 1px solid #E8DFD5; margin-top: 16px; text-align: left; }
    .bank-table td { padding: 8px 12px; font-family: ${FONT_BODY}; font-size: 13px; border-bottom: 1px solid #F0EAE1; }
    .bank-label { color: #8C7E74; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; width: 135px; }
    .bank-value { color: #1A1614; font-weight: 700; }
    .bank-highlight { color: #631521; font-size: 15px; font-weight: 700; }
    .items-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    .items-table th { background: #631521; color: #FAF8F5; font-family: ${FONT_HEADING}; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; padding: 10px 12px; text-align: left; }
    .items-table td { padding: 12px; font-family: ${FONT_BODY}; font-size: 13px; border-bottom: 1px solid #E8DFD5; }
    .items-table tr:nth-child(even) td { background: #FAF8F5; }
    .price-td { font-family: ${FONT_BODY}; font-size: 14px; color: #631521; font-weight: 700; text-align: right; }
    .total-section { background: #FAF5F0; padding: 20px; margin-bottom: 24px; border: 1px solid #E8DFD5; }
    .shipping-info { background: #FAF8F5; padding: 20px; margin-bottom: 24px; border: 1px solid #E8DFD5; font-family: ${FONT_BODY}; font-size: 13px; line-height: 1.7; }
    .contact-section { border-top: 1px solid #E8DFD5; padding-top: 24px; text-align: center; }
    .contact-text { font-family: ${FONT_BODY}; font-size: 13px; color: #8C7E74; margin-bottom: 12px; }
    .contact-links a { font-family: ${FONT_BODY}; font-size: 13px; color: #631521; text-decoration: none; margin: 0 10px; font-weight: 700; }
    .footer { background: #1A1614; padding: 24px 40px; text-align: center; }
    .footer-logo { font-family: ${FONT_HEADING}; font-size: 18px; font-weight: 700; color: #FAF8F5; letter-spacing: 2px; }
    .footer-tagline { font-family: ${FONT_BODY}; font-size: 10px; color: rgba(245,240,232,0.5); letter-spacing: 2px; text-transform: uppercase; margin-top: 4px; }
    .footer-info { font-family: ${FONT_BODY}; font-size: 11px; color: rgba(245,240,232,0.6); margin-top: 12px; line-height: 1.8; }
  </style>
</head>
<body>
<div class="email-wrapper">

  <div class="header">
    <div class="header-logo">QuanNguyenS</div>
    <div class="header-tagline">Style to be lived in</div>
  </div>

  <div class="banner">
    <span class="banner-badge">CHỜ THANH TOÁN VIETQR</span>
    <div class="banner-title">Đã nhận đơn hàng — Chờ thanh toán</div>
    <div class="banner-subtitle">
      Cảm ơn bạn đã lựa chọn thanh toán chuyển khoản VietQR (Giảm 10% tiền hàng).<br>
      Vui lòng quét mã QR hoặc chuyển khoản theo thông tin bên dưới, sau đó tải ảnh lên website để shop đối soát.
    </div>
  </div>

  <div class="content">
    <p class="greeting">Xin chào ${escapeHtml(order.customer.fullName)},</p>
    <p class="body-text">
      Đơn hàng <strong>#${escapeHtml(order.orderId)}</strong> của bạn đã được tiếp nhận và đang chờ thanh toán. Sau khi shop đối soát và xác nhận chuyển khoản thành công, đơn hàng sẽ được giao trong (${hasPreOrder ? '<strong>7–10 ngày làm việc</strong> đối với đơn có sản phẩm Đặt Trước' : '<strong>2–4 ngày làm việc</strong>'}).
    </p>

    ${hasPreOrder ? `
    <div style="background:#FAF5F0;border:1px solid #D4AF37;border-left:4px solid #D4AF37;padding:14px 18px;margin-bottom:20px;border-radius:2px;">
      <strong style="color:#631521;font-family:${FONT_HEADING};font-size:12px;text-transform:uppercase;">Lưu ý đơn hàng Đặt Trước (Pre-Order)</strong>
      <p style="font-family:${FONT_BODY};font-size:13px;color:#4A3F38;margin-top:4px;line-height:1.5;">
        ${isSplitShipping
          ? `Bạn đã chọn <strong>Tách đơn giao trước</strong>: Các sản phẩm có sẵn sẽ được giao trong <strong>2–4 ngày làm việc</strong>; sản phẩm Đặt Trước <strong>${escapeHtml(preOrderDisplay)}</strong> sẽ được may đo và giao trong <strong>7–10 ngày làm việc</strong>.`
          : `Đơn hàng có chứa sản phẩm <strong>${escapeHtml(preOrderDisplay)}</strong> (đặt may theo yêu cầu). Thời gian sản xuất và giao hàng dự kiến là <strong>7–10 ngày làm việc</strong>.`}
      </p>
    </div>` : ''}

    <!-- VIETQR THÔNG TIN CHUYỂN KHOẢN -->
    <p class="section-label">Thông tin thanh toán VietQR</p>
    <div class="qr-card">
      <p style="font-family:${FONT_HEADING};font-size:12px;color:#631521;font-weight:700;text-transform:uppercase;letter-spacing:1px;">
        Quét mã VietQR để thanh toán nhanh
      </p>
      <img src="${qrUrl}" alt="VietQR Vietcombank" class="qr-img" />

      <table class="bank-table" cellpadding="0" cellspacing="0" border="0">
        <tr><td class="bank-label">Ngân hàng</td><td class="bank-value">Vietcombank (VCB)</td></tr>
        <tr><td class="bank-label">Số tài khoản</td><td class="bank-highlight">${escapeHtml(bankAcc)}</td></tr>
        <tr><td class="bank-label">Chủ tài khoản</td><td class="bank-value">${escapeHtml(bankName)}</td></tr>
        <tr><td class="bank-label">Số tiền cần chuyển</td><td class="bank-highlight">${formatVND(order.total)}</td></tr>
        <tr><td class="bank-label">Nội dung CK</td><td class="bank-highlight">${escapeHtml(transferContent)}</td></tr>
      </table>
    </div>

    <!-- SẢN PHẨM -->
    <p class="section-label">Sản phẩm đã đặt</p>
    <table class="items-table">
      <thead>
        <tr><th>Sản phẩm</th><th>Biến thể</th><th>SL</th><th style="text-align:right">Thành tiền</th></tr>
      </thead>
      <tbody>
        ${(order.items || []).map((item) => `
        <tr>
          <td><strong>${escapeHtml(item.productName)}</strong></td>
          <td style="color:#7A6E6E">${escapeHtml(item.variant)}</td>
          <td>x${item.quantity}</td>
          <td class="price-td">${formatVND(item.totalPrice)}</td>
        </tr>`).join('')}
      </tbody>
    </table>

    <!-- TỔNG TIỀN -->
    <div class="total-section">
      ${buildTotalTableHTML(order, 'Tổng thanh toán')}
    </div>

    <!-- ĐỊA CHỈ GIAO HÀNG -->
    <p class="section-label">Địa chỉ nhận hàng</p>
    <div class="shipping-info">
      <strong>${escapeHtml(order.customer.fullName)}</strong><br>
      SĐT: ${escapeHtml(order.customer.phone)}<br>
      Địa chỉ: ${escapeHtml(order.shipping.fullAddress)}
      ${order.note ? `<br><br><em>Ghi chú: ${escapeHtml(order.note)}</em>` : ''}
    </div>

    <!-- LIÊN HỆ -->
    <div class="contact-section">
      <p class="contact-text">Cần hỗ trợ thanh toán hoặc kiểm tra đơn hàng?</p>
      <div class="contact-links">
        <a href="tel:0973486218">Hotline: 0973 486 218</a>
        <a href="mailto:quannguyens403@gmail.com">Email hỗ trợ</a>
      </div>
    </div>

  </div>

  <div class="footer">
    <div class="footer-logo">QuanNguyenS</div>
    <div class="footer-tagline">Style to be lived in</div>
    <div class="footer-info">
      Hai Bà Trưng, Hà Nội<br>
      0973 486 218 · quannguyens403@gmail.com
    </div>
  </div>

</div>
</body>
</html>
`
}

// ──────────────────────────────────────────────────────────
// Template 1: COD — chưa thanh toán
// ──────────────────────────────────────────────────────────
export const buildCODEmailHTML = (order) => {
  const { hasPreOrder, preOrderDisplay, isSplitShipping } = getPreOrderEmailInfo(order)
  return `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Đã nhận đơn hàng #${escapeHtml(order.orderId)}</title>
  ${EMAIL_GOOGLE_FONTS_LINK}
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: ${FONT_BODY};
      background: #F5F0E8;
      color: #3A3535;
      padding: 20px;
    }
    .email-wrapper {
      max-width: 600px;
      margin: 0 auto;
      background: #FFFFFF;
      border: 1px solid #E8DFD5;
    }
    .header {
      background: #631521;
      padding: 32px 40px;
      text-align: center;
    }
    .header-logo {
      font-family: ${FONT_HEADING};
      font-size: 28px;
      font-weight: 700;
      color: #FAF8F5;
      letter-spacing: 2px;
    }
    .header-tagline {
      font-family: ${FONT_BODY};
      font-size: 11px;
      color: rgba(245,240,232,0.7);
      letter-spacing: 3px;
      text-transform: uppercase;
      margin-top: 6px;
    }
    .status-banner {
      background: #FAF5F0;
      padding: 22px 40px;
      border-left: 4px solid #D4AF37;
      text-align: center;
    }
    .status-badge {
      display: inline-block;
      font-family: ${FONT_HEADING};
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: #92400E;
      background: #FEF3C7;
      border: 1px solid #FDE68A;
      padding: 4px 12px;
      border-radius: 2px;
    }
    .status-title {
      font-family: ${FONT_HEADING};
      font-size: 20px;
      color: #1A1614;
      margin-top: 10px;
      font-weight: 700;
    }
    .status-subtitle {
      font-family: ${FONT_BODY};
      font-size: 13px;
      color: #4A3F38;
      margin-top: 6px;
      line-height: 1.6;
    }
    .content { padding: 32px 40px; }
    .greeting {
      font-family: ${FONT_HEADING};
      font-size: 18px;
      font-weight: 700;
      margin-bottom: 16px;
      color: #1A1614;
    }
    .body-text {
      font-family: ${FONT_BODY};
      font-size: 14px;
      line-height: 1.7;
      color: #3A3535;
      margin-bottom: 24px;
    }
    .section-label {
      font-family: ${FONT_HEADING};
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      color: #631521;
      border-bottom: 1px solid #E8DFD5;
      padding-bottom: 8px;
      margin-bottom: 16px;
    }
    .order-info-grid {
      margin-bottom: 24px;
      background: #FAF8F5;
      padding: 20px;
      border: 1px solid #E8DFD5;
    }
    .info-item { margin-bottom: 10px; }
    .info-item:last-child { margin-bottom: 0; }
    .info-item label {
      font-family: ${FONT_BODY};
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #8C7E74;
      display: block;
      margin-bottom: 2px;
    }
    .info-item .info-value {
      font-family: ${FONT_BODY};
      font-size: 14px;
      font-weight: 700;
      color: #1A1614;
    }
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
    }
    .items-table th {
      background: #631521;
      color: #FAF8F5;
      font-family: ${FONT_HEADING};
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 1px;
      padding: 10px 12px;
      text-align: left;
    }
    .items-table td {
      padding: 12px;
      font-family: ${FONT_BODY};
      font-size: 13px;
      border-bottom: 1px solid #E8DFD5;
    }
    .items-table tr:nth-child(even) td { background: #FAF8F5; }
    .price-td {
      font-family: ${FONT_BODY};
      font-size: 14px;
      color: #631521;
      font-weight: 700;
      text-align: right;
    }
    .total-section {
      background: #FAF5F0;
      padding: 20px;
      margin-bottom: 24px;
      border: 1px solid #E8DFD5;
    }
    .cod-notice {
      background: #FFF9E6;
      border: 1px solid #D4AF37;
      border-left: 4px solid #D4AF37;
      padding: 16px 20px;
      margin-bottom: 24px;
    }
    .cod-notice-title {
      font-family: ${FONT_HEADING};
      font-size: 13px;
      font-weight: 700;
      color: #631521;
      margin-bottom: 6px;
    }
    .cod-notice-text {
      font-family: ${FONT_BODY};
      font-size: 13px;
      color: #3A3535;
      line-height: 1.6;
    }
    .shipping-info {
      background: #FAF8F5;
      padding: 20px;
      margin-bottom: 24px;
      border: 1px solid #E8DFD5;
      font-family: ${FONT_BODY};
      font-size: 13px;
      line-height: 1.7;
    }
    .contact-section {
      border-top: 1px solid #E8DFD5;
      padding-top: 24px;
      text-align: center;
    }
    .contact-text {
      font-family: ${FONT_BODY};
      font-size: 13px;
      color: #8C7E74;
      margin-bottom: 12px;
    }
    .contact-links a {
      font-family: ${FONT_BODY};
      font-size: 13px;
      color: #631521;
      text-decoration: none;
      margin: 0 10px;
      font-weight: 700;
    }
    .footer {
      background: #1A1614;
      padding: 24px 40px;
      text-align: center;
    }
    .footer-logo {
      font-family: ${FONT_HEADING};
      font-size: 18px;
      font-weight: 700;
      color: #FAF8F5;
      letter-spacing: 2px;
    }
    .footer-tagline {
      font-family: ${FONT_BODY};
      font-size: 10px;
      color: rgba(245,240,232,0.5);
      letter-spacing: 2px;
      text-transform: uppercase;
      margin-top: 4px;
    }
    .footer-info {
      font-family: ${FONT_BODY};
      font-size: 11px;
      color: rgba(245,240,232,0.6);
      margin-top: 12px;
      line-height: 1.8;
    }
  </style>
</head>
<body>
<div class="email-wrapper">

  <!-- HEADER -->
  <div class="header">
    <div class="header-logo">QuanNguyenS</div>
    <div class="header-tagline">Style to be lived in</div>
  </div>

  <!-- STATUS BANNER -->
  <div class="status-banner">
    <span class="status-badge">ĐÃ NHẬN ĐƠN — CHỜ SHOP XÁC NHẬN</span>
    <div class="status-title">Đã nhận đơn hàng!</div>
    <div class="status-subtitle">
      Cảm ơn bạn đã đặt hàng tại QuanNguyenS.<br>
      Shop sẽ kiểm tra và liên hệ xác nhận đơn trước khi giao.
    </div>
  </div>

  <!-- CONTENT -->
  <div class="content">
    <p class="greeting">Xin chào ${escapeHtml(order.customer.fullName)},</p>
    <p class="body-text">
      Chúng tôi đã nhận được đơn hàng của bạn và đang chờ xác nhận xử lý.
      Bạn có thể theo dõi thông tin đơn hàng bên dưới.
      Mọi thắc mắc, hãy liên hệ qua số <strong>0973 486 218</strong>.
    </p>

    <!-- THÔNG TIN ĐƠN -->
    <p class="section-label">Thông tin đơn hàng</p>
    <div class="order-info-grid">
      <div class="info-item">
        <label>Mã đơn hàng</label>
        <span class="info-value">${escapeHtml(order.orderId)}</span>
      </div>
      <div class="info-item">
        <label>Ngày đặt</label>
        <span class="info-value">${escapeHtml(order.orderDateVN)}</span>
      </div>
      <div class="info-item">
        <label>Phương thức TT</label>
        <span class="info-value">${escapeHtml(order.payment?.methodLabel || 'Thanh toán khi nhận hàng (COD)')}</span>
      </div>
      <div class="info-item">
        <label>Trạng thái</label>
        <span class="info-value">Đã nhận đơn — Chờ shop xác nhận</span>
      </div>
    </div>

    <!-- SẢN PHẨM -->
    <p class="section-label">Sản phẩm đã đặt</p>
    <table class="items-table">
      <thead>
        <tr>
          <th>Sản phẩm</th>
          <th>Biến thể</th>
          <th>SL</th>
          <th style="text-align:right">Thành tiền</th>
        </tr>
      </thead>
      <tbody>
        ${(order.items || []).map((item) => `
        <tr>
          <td><strong>${escapeHtml(item.productName)}</strong></td>
          <td style="color:#7A6E6E">${escapeHtml(item.variant)}</td>
          <td>x${item.quantity}</td>
          <td class="price-td">${formatVND(item.totalPrice)}</td>
        </tr>
        `).join('')}
      </tbody>
    </table>

    <!-- TỔNG TIỀN -->
    <div class="total-section">
      ${buildTotalTableHTML(order, 'Tổng cộng')}
    </div>

    <!-- COD NOTICE -->
    <div class="cod-notice">
      <div class="cod-notice-title">Thanh toán khi nhận hàng (COD)</div>
      <div class="cod-notice-text">
        Bạn sẽ thanh toán <strong>${formatVND(order.total)}</strong> bằng tiền mặt
        khi nhận hàng. Vui lòng chuẩn bị đúng số tiền để thuận tiện cho nhân viên giao hàng.
        <br><br>
        Thời gian giao hàng dự kiến: <strong>${hasPreOrder ? '7–10 ngày làm việc (Đơn có sản phẩm Đặt Trước)' : '2–4 ngày làm việc'}</strong> kể từ ngày shop xác nhận đơn.
      </div>
    </div>
    ${hasPreOrder ? `
    <div style="background:#FAF5F0;border:1px solid #D4AF37;border-left:4px solid #D4AF37;padding:14px 18px;margin-bottom:20px;border-radius:2px;">
      <strong style="color:#631521;font-family:${FONT_HEADING};font-size:12px;text-transform:uppercase;">Lưu ý sản phẩm Đặt Trước</strong>
      <p style="font-family:${FONT_BODY};font-size:13px;color:#4A3F38;margin-top:4px;line-height:1.5;">
        ${isSplitShipping
          ? `Bạn đã chọn <strong>Tách đơn giao trước</strong>: Các sản phẩm có sẵn sẽ được giao trong <strong>2–4 ngày làm việc</strong>; sản phẩm Đặt Trước <strong>${escapeHtml(preOrderDisplay)}</strong> đang được may đo và giao sau <strong>7–10 ngày làm việc</strong>.`
          : `Sản phẩm <strong>${escapeHtml(preOrderDisplay)}</strong> đang được may đo kỹ lưỡng theo đơn của bạn. Toàn bộ kiện hàng sẽ được vận chuyển đồng bộ ngay khi hoàn tất (dự kiến <strong>7–10 ngày làm việc</strong>).`}
      </p>
    </div>` : ''}

    <!-- ĐỊA CHỈ GIAO HÀNG -->
    <p class="section-label">Địa chỉ giao hàng</p>
    <div class="shipping-info">
      <strong>${escapeHtml(order.customer.fullName)}</strong><br>
      SĐT: ${escapeHtml(order.customer.phone)}<br>
      Địa chỉ: ${escapeHtml(order.shipping.fullAddress)}
      ${order.note ? `<br><br><em>Ghi chú: ${escapeHtml(order.note)}</em>` : ''}
    </div>

    <!-- LIÊN HỆ -->
    <div class="contact-section">
      <p class="contact-text">Cần hỗ trợ? Chúng tôi luôn sẵn sàng giúp bạn.</p>
      <div class="contact-links">
        <a href="tel:0973486218">Hotline: 0973 486 218</a>
        <a href="mailto:quannguyens403@gmail.com">Email hỗ trợ</a>
      </div>
    </div>
  </div>

  <!-- FOOTER -->
  <div class="footer">
    <div class="footer-logo">QuanNguyenS</div>
    <div class="footer-tagline">Style to be lived in</div>
    <div class="footer-info">
      Hai Bà Trưng, Hà Nội<br>
      0973 486 218 · quannguyens403@gmail.com
    </div>
  </div>

</div>
</body>
</html>
`
}

// ──────────────────────────────────────────────────────────
// Template 2: ĐÃ THANH TOÁN (VietQR / Chuyển khoản xác nhận)
// ──────────────────────────────────────────────────────────
export const buildPaidEmailHTML = (order) => {
  const { hasPreOrder, preOrderDisplay, isSplitShipping } = getPreOrderEmailInfo(order)
  return `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Đã xác nhận thanh toán đơn #${escapeHtml(order.orderId)}</title>
  ${EMAIL_GOOGLE_FONTS_LINK}
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: ${FONT_BODY}; background: #F5F0E8; color: #3A3535; padding: 20px; }
    .email-wrapper { max-width: 600px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E8DFD5; }
    .header { background: #631521; padding: 32px 40px; text-align: center; }
    .header-logo { font-family: ${FONT_HEADING}; font-size: 28px; font-weight: 700; color: #FAF8F5; letter-spacing: 2px; }
    .header-tagline { font-family: ${FONT_BODY}; font-size: 11px; color: rgba(245,240,232,0.7); letter-spacing: 3px; text-transform: uppercase; margin-top: 6px; }
    .paid-banner { background: #E8F5E9; border-left: 4px solid #2E7D32; padding: 22px 40px; text-align: center; }
    .paid-title { font-family: ${FONT_HEADING}; font-size: 22px; color: #2E7D32; margin-top: 8px; font-weight: 700; }
    .paid-subtitle { font-family: ${FONT_BODY}; font-size: 13px; color: #4A3F38; margin-top: 6px; line-height: 1.6; }
    .paid-badge {
      display: inline-block;
      background: #2E7D32;
      color: white;
      font-family: ${FONT_HEADING};
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
      padding: 4px 14px;
      border-radius: 2px;
    }
    .content { padding: 32px 40px; }
    .greeting { font-family: ${FONT_HEADING}; font-size: 18px; font-weight: 700; margin-bottom: 16px; color: #1A1614; }
    .body-text { font-family: ${FONT_BODY}; font-size: 14px; line-height: 1.7; margin-bottom: 24px; color: #3A3535; }
    .section-label { font-family: ${FONT_HEADING}; font-size: 11px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; color: #631521; border-bottom: 1px solid #E8DFD5; padding-bottom: 8px; margin-bottom: 16px; }
    .order-info-grid { margin-bottom: 24px; background: #FAF8F5; padding: 20px; border: 1px solid #E8DFD5; }
    .info-item { margin-bottom: 10px; }
    .info-item:last-child { margin-bottom: 0; }
    .info-item label { font-family: ${FONT_BODY}; font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #8C7E74; display: block; margin-bottom: 2px; }
    .info-item .info-value { font-family: ${FONT_BODY}; font-size: 14px; font-weight: 700; color: #1A1614; }
    .items-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    .items-table th { background: #631521; color: #FAF8F5; font-family: ${FONT_HEADING}; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; padding: 10px 12px; text-align: left; }
    .items-table td { padding: 12px; font-family: ${FONT_BODY}; font-size: 13px; border-bottom: 1px solid #E8DFD5; }
    .items-table tr:nth-child(even) td { background: #FAF8F5; }
    .price-td { font-family: ${FONT_BODY}; font-size: 14px; color: #631521; font-weight: 700; text-align: right; }
    .total-section { background: #FAF5F0; padding: 20px; margin-bottom: 24px; border: 1px solid #E8DFD5; }
    .shipping-info { background: #FAF8F5; padding: 20px; margin-bottom: 24px; border: 1px solid #E8DFD5; font-family: ${FONT_BODY}; font-size: 13px; line-height: 1.7; }
    .contact-section { border-top: 1px solid #E8DFD5; padding-top: 24px; text-align: center; }
    .contact-text { font-family: ${FONT_BODY}; font-size: 13px; color: #8C7E74; margin-bottom: 12px; }
    .contact-links a { font-family: ${FONT_BODY}; font-size: 13px; color: #631521; text-decoration: none; margin: 0 10px; font-weight: 700; }
    .footer { background: #1A1614; padding: 24px 40px; text-align: center; }
    .footer-logo { font-family: ${FONT_HEADING}; font-size: 18px; font-weight: 700; color: #FAF8F5; letter-spacing: 2px; }
    .footer-tagline { font-family: ${FONT_BODY}; font-size: 10px; color: rgba(245,240,232,0.5); letter-spacing: 2px; text-transform: uppercase; margin-top: 4px; }
    .footer-info { font-family: ${FONT_BODY}; font-size: 11px; color: rgba(245,240,232,0.6); margin-top: 12px; line-height: 1.8; }
  </style>
</head>
<body>
<div class="email-wrapper">

  <div class="header">
    <div class="header-logo">QuanNguyenS</div>
    <div class="header-tagline">Style to be lived in</div>
  </div>

  <!-- PAID SUCCESS BANNER -->
  <div class="paid-banner">
    <div class="paid-badge">ĐÃ XÁC NHẬN THANH TOÁN</div>
    <div class="paid-title">Thanh toán thành công!</div>
    <div class="paid-subtitle">
      Đơn hàng của bạn đã được thanh toán và xác nhận.<br>
      Chúng tôi đang chuẩn bị hàng và sẽ giao trong thời gian sớm nhất.
    </div>
  </div>

  <div class="content">
    <p class="greeting">Xin chào ${escapeHtml(order.customer.fullName)},</p>
    <p class="body-text">
      Chúng tôi đã nhận được thanh toán của bạn qua <strong>${escapeHtml(order.payment?.methodLabel || 'Chuyển khoản VietQR')}</strong>.
      Đơn hàng đã được xác nhận và đang được chuẩn bị chu đáo. Bạn sẽ nhận được hàng trong
      <strong>${hasPreOrder ? '7–10 ngày làm việc (Đơn có sản phẩm Đặt Trước)' : '2–4 ngày làm việc'}</strong>.
    </p>

    ${hasPreOrder ? `
    <div style="background:#FAF5F0;border:1px solid #D4AF37;border-left:4px solid #D4AF37;padding:14px 18px;margin-bottom:20px;border-radius:2px;">
      <strong style="color:#631521;font-family:${FONT_HEADING};font-size:12px;text-transform:uppercase;">Lưu ý sản phẩm Đặt Trước</strong>
      <p style="font-family:${FONT_BODY};font-size:13px;color:#4A3F38;margin-top:4px;line-height:1.5;">
        ${isSplitShipping
          ? `Bạn đã chọn <strong>Tách đơn giao trước</strong>: Các sản phẩm có sẵn được giao trong <strong>2–4 ngày làm việc</strong>; sản phẩm Đặt Trước <strong>${escapeHtml(preOrderDisplay)}</strong> được may đo và giao sau <strong>7–10 ngày làm việc</strong>.`
          : `Sản phẩm <strong>${escapeHtml(preOrderDisplay)}</strong> đang được may đo theo đơn đặt của bạn. Chúng tôi sẽ thông báo ngay khi kiện hàng bắt đầu được chuyển phát (dự kiến <strong>7–10 ngày làm việc</strong>).`}
      </p>
    </div>` : ''}

    <p class="section-label">Thông tin đơn hàng</p>
    <div class="order-info-grid">
      <div class="info-item">
        <label>Mã đơn hàng</label>
        <span class="info-value">${escapeHtml(order.orderId)}</span>
      </div>
      <div class="info-item">
        <label>Ngày đặt</label>
        <span class="info-value">${escapeHtml(order.orderDateVN)}</span>
      </div>
      <div class="info-item">
        <label>Phương thức TT</label>
        <span class="info-value">${escapeHtml(order.payment?.methodLabel || 'Chuyển khoản VietQR')}</span>
      </div>
      <div class="info-item">
        <label>Trạng thái TT</label>
        <span class="info-value" style="color:#2E7D32">Đã thanh toán</span>
      </div>
    </div>

    <p class="section-label">Sản phẩm đã đặt</p>
    <table class="items-table">
      <thead>
        <tr>
          <th>Sản phẩm</th>
          <th>Biến thể</th>
          <th>SL</th>
          <th style="text-align:right">Thành tiền</th>
        </tr>
      </thead>
      <tbody>
        ${(order.items || []).map((item) => `
        <tr>
          <td><strong>${escapeHtml(item.productName)}</strong></td>
          <td style="color:#7A6E6E">${escapeHtml(item.variant)}</td>
          <td>x${item.quantity}</td>
          <td class="price-td">${formatVND(item.totalPrice)}</td>
        </tr>
        `).join('')}
      </tbody>
    </table>

    <div class="total-section">
      ${buildTotalTableHTML(order, 'Đã thanh toán')}
    </div>

    <p class="section-label">Địa chỉ giao hàng</p>
    <div class="shipping-info">
      <strong>${escapeHtml(order.customer.fullName)}</strong><br>
      SĐT: ${escapeHtml(order.customer.phone)}<br>
      Địa chỉ: ${escapeHtml(order.shipping.fullAddress)}
      ${order.note ? `<br><br><em>Ghi chú: ${escapeHtml(order.note)}</em>` : ''}
    </div>

    <div class="contact-section">
      <p class="contact-text">Cần hỗ trợ sau mua? Chúng tôi luôn sẵn sàng.</p>
      <div class="contact-links">
        <a href="tel:0973486218">Hotline: 0973 486 218</a>
        <a href="mailto:quannguyens403@gmail.com">Email hỗ trợ</a>
      </div>
    </div>
  </div>

  <div class="footer">
    <div class="footer-logo">QuanNguyenS</div>
    <div class="footer-tagline">Style to be lived in</div>
    <div class="footer-info">
      Hai Bà Trưng, Hà Nội<br>
      0973 486 218 · quannguyens403@gmail.com
    </div>
  </div>

</div>
</body>
</html>
`
}

