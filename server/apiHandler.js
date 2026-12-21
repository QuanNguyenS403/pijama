import crypto from 'crypto'
import { appendOrderToSheet } from './lib/googleSheets.js'
import { sendCustomerEmail } from './lib/emailCustomer.js'
import { sendOwnerEmail } from './lib/emailOwner.js'
import { orderPaymentStore } from './lib/paymentWebhook.js'
import { validateOrderPricing } from './lib/pricingValidator.js'
// ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
import { isChristmasCampaignEnabled } from '../src/campaigns/christmas/shared/christmasConfig.js'
import { validateChristmasOrderPricing } from '../src/campaigns/christmas/server/christmasPricing.js'
// ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
import { validateOrderStock } from './lib/stockValidator.js'
import { redeemVoucher } from './lib/voucherValidator.js'
import { generateTrackingToken } from './lib/orderTokenService.js'
import { PAYMENT_QR_TTL_SECONDS } from './lib/paymentState.js'
import { maskEmail } from './lib/httpsEmailService.js'
import { verifyTurnstileToken } from './lib/turnstileService.js'

function timingSafeEqualStr(a = '', b = '') {
  const strA = String(a || '')
  const strB = String(b || '')
  if (!strA || !strB) return false
  const bufA = Buffer.from(strA, 'utf8')
  const bufB = Buffer.from(strB, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function maskPhoneForLog(phone = '') {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length < 7) return '***'
  return `${digits.slice(0, 3)}***${digits.slice(-3)}`
}

/**
 * Xác minh người gửi trùng orderId thực sự là chủ sở hữu đơn hàng đó (G5-b)
 * trước khi trả lại trackingToken trong nhánh idempotency.
 */
function isCallerOwnerOfExistingOrder(existingOrder, incomingOrder, context = {}) {
  if (!existingOrder || !incomingOrder) return false

  const existingAccountId = existingOrder.accountId || existingOrder.customer?.accountId || null
  if (context.customerAccount?.id && existingAccountId && context.customerAccount.id === existingAccountId) {
    return true
  }

  const existingPhone = String(existingOrder.customer?.phone || '').replace(/\D/g, '')
  const incomingPhone = String(incomingOrder.customer?.phone || '').replace(/\D/g, '')
  const existingEmail = String(existingOrder.customer?.email || '').trim().toLowerCase()
  const incomingEmail = String(incomingOrder.customer?.email || '').trim().toLowerCase()

  return (
    timingSafeEqualStr(existingPhone, incomingPhone) &&
    timingSafeEqualStr(existingEmail, incomingEmail)
  )
}

function buildIdempotentOrderResponse(existingOrder, incomingOrder, context = {}) {
  const callerIsOwner = isCallerOwnerOfExistingOrder(existingOrder, incomingOrder, context)
  if (!callerIsOwner) {
    console.warn(`⚠️ [IDEMPOTENCY TOKEN GUARD] Từ chối trả trackingToken cho đơn ${existingOrder.orderId} do thông tin người gọi không khớp chủ đơn.`)
  }
  return {
    status: 200,
    data: {
      success: true,
      orderId: existingOrder.orderId,
      status: existingOrder.status,
      trackingToken: callerIsOwner
        ? (existingOrder.trackingToken || generateTrackingToken(existingOrder.orderId, existingOrder.customer?.phone))
        : '',
      message: 'Đơn hàng đã được tiếp nhận thành công.',
      ...(callerIsOwner
        ? {
            createdAt: existingOrder.createdAt || existingOrder.orderDate || '',
            orderDateVN: existingOrder.orderDateVN || '',
            accountId: existingOrder.customer?.accountId || null,
            paymentStatus: existingOrder.payment?.status || existingOrder.paymentStatus || 'UNPAID',
            qrExpiresAt: existingOrder.payment?.qrExpiresAt,
          }
        : {}),
    },
  }
}

/**
 * Controller xử lý submit đơn hàng:
 * 1. Idempotency check: Tránh duplicate orderId (COM-002 / G-18 / G5-b)
 * 2. Vùng đồng bộ nguyên tử: Validate ĐƠN GIÁ + TỒN KHO + Ghi đơn + Khóa voucher (P0-1 / P0-4 / G6)
 * 3. Phân loại luồng theo Phương thức thanh toán:
 *    - COD: Ghi Sheet + Gửi Email xác nhận đặt hàng ngay lập tức (áp dụng toàn quốc, không tính khoảng cách).
 *    - BANK_TRANSFER: Ghi Sheet ở trạng thái CHỜ THANH TOÁN. Trạng thái payment ban đầu là AWAITING_PAYMENT.
 *      TUYỆT ĐỐI CHƯA gửi email xác nhận thanh toán cho đến khi tiền thực sự về tài khoản.
 */
export async function handleOrderSubmit(order, context = {}) {
  // Bind verified account from session if available; strip client-spoofed accountId on HTTP requests
  if (context.customerAccount) {
    if (order.customer) {
      order.customer.accountId = context.customerAccount.id
    }
  } else if (context.fromHttpRequest) {
    if (order.customer) {
      order.customer.accountId = null
    }
  }
  // 1. Validate tối thiểu
  if (!order || !order.orderId || !order.customer?.email || !order.items?.length) {
    return {
      status: 400,
      data: {
        success: false,
        error: 'Dữ liệu đơn hàng không hợp lệ (thiếu mã đơn, email hoặc sản phẩm)',
      },
    }
  }

  // 1.1 Idempotency check: Nếu đơn hàng đã tồn tại trong store (COM-002 / G-18 / G5-b)
  const existingOrder = orderPaymentStore.get(order.orderId)
  if (existingOrder) {
    console.log(`ℹ️ [IDEMPOTENCY] Đơn hàng ${order.orderId} đã tồn tại. Trả lại canonical response không lặp side-effects.`)
    return buildIdempotentOrderResponse(existingOrder, order, context)
  }

  // 1.2 Tùy chọn kiểm tra Cloudflare Turnstile trước khi đặt đơn (khi bật TURNSTILE_ENFORCE_ORDER=true)
  if (String(process.env.TURNSTILE_ENFORCE_ORDER || '').trim().toLowerCase() === 'true') {
    const turnstileToken = order.turnstileToken || context.turnstileToken || ''
    const turnstileCheck = await verifyTurnstileToken(turnstileToken, context.clientIp || '')
    if (!turnstileCheck.success) {
      return {
        status: 403,
        data: {
          success: false,
          code: 'CAPTCHA_FAILED',
          error: 'Xác thực chống bot không hợp lệ. Vui lòng tải lại trang và thử lại.',
        },
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 2. VÙNG ĐỒNG BỘ NGUYÊN TỬ (ATOMIC SYNCHRONOUS SECTION — KHÔNG CÓ AWAIT)
  // Kiểm lại idempotency sau bước Turnstile (nếu có) -> Kiểm giá -> Kiểm tồn kho -> Ghi đơn -> Khóa voucher
  // ─────────────────────────────────────────────────────────────────────────
  const existingAfterAsync = orderPaymentStore.get(order.orderId)
  if (existingAfterAsync) {
    return buildIdempotentOrderResponse(existingAfterAsync, order, context)
  }

  // 3.1 Kiểm tra tính toàn vẹn giá (P0-1)
  const pricingOptions = {
    loyaltyMember: context.loyaltyMember || null,
    accountId: context.accountId || order.accountId || null,
  }
  let pricingCheck = null
  // ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
  if (isChristmasCampaignEnabled()) {
    pricingCheck = validateChristmasOrderPricing(order, pricingOptions)
  }
  // ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
  if (!pricingCheck) {
    pricingCheck = validateOrderPricing(order, pricingOptions)
  }
  if (!pricingCheck.isValid) {
    console.warn(`⛔ [PRICING REJECTED] Đơn hàng ${order.orderId} bị từ chối: ${pricingCheck.error}`)
    return {
      status: 400,
      data: {
        success: false,
        error: pricingCheck.error || 'Giá sản phẩm hoặc tổng tiền không hợp lệ',
      },
    }
  }

  // 3.2 Kiểm tra tồn kho khả dụng (P0-4 / INV-001)
  const stockCheck = validateOrderStock(order)
  if (!stockCheck.isValid) {
    console.warn(`⛔ [STOCK REJECTED] Đơn hàng ${order.orderId} bị từ chối: ${stockCheck.error}`)
    return {
      status: 400,
      data: {
        success: false,
        error: stockCheck.error || 'Sản phẩm đã hết hàng trong kho',
      },
    }
  }

  const isBankTransfer = order.payment?.method === 'BANK_TRANSFER'
  const now = Date.now()

  // Gán lại các giá trị đã được server xác thực chuẩn xác 100%
  const validatedSummary = pricingCheck.summary
  const createdDate = order.createdAt || new Date().toISOString()
  const trackingToken = generateTrackingToken(order.orderId, order.customer?.phone)

  // Bỏ mọi trường loyalty do client tự gửi (chống giả mạo hội viên); chỉ tin hội viên đã xác thực ở server
  const { loyalty: _clientLoyalty, loyaltyMemberId: _clientLoyaltyMemberId, ...safeClientOrder } = order

  const orderRecord = {
    ...safeClientOrder,
    items: validatedSummary.items,
    subtotal: validatedSummary.subtotal,
    shippingFee: validatedSummary.shippingFee,
    discount: validatedSummary.discount,
    voucherCode: validatedSummary.voucherCode || null,
    loyaltyMemberId: context?.loyaltyMember?.id || null,
    tierDiscountPercent: validatedSummary.tierDiscountPercent ?? 0,
    tierDiscountAmount: validatedSummary.tierDiscountAmount ?? 0,
    voucherDiscount: validatedSummary.voucherDiscount ?? 0,
    bankTransferDiscount: validatedSummary.bankTransferDiscount ?? 0,
    baseShippingFee: validatedSummary.baseShippingFee ?? validatedSummary.shippingFee ?? 0,
    splitShippingFee: validatedSummary.splitShippingFee ?? 0,
    deliveryOption: validatedSummary.deliveryOption || 'COMBINED',
    isMixedPreOrder: Boolean(validatedSummary.isMixedPreOrder),
    hasPreOrder: Boolean(
      validatedSummary.isMixedPreOrder ||
        order.hasPreOrder ||
        (validatedSummary.items || []).some((i) => i?.isPreOrder)
    ),
    total: validatedSummary.total,
    status: isBankTransfer ? 'AWAITING_PAYMENT' : 'PENDING',
    trackingToken,
    payment: {
      ...(order.payment || {}),
      method: isBankTransfer ? 'BANK_TRANSFER' : 'COD',
      status: isBankTransfer ? 'AWAITING_PAYMENT' : 'UNPAID', // PAY-001: Ban đầu là AWAITING_PAYMENT
      qrGeneratedAt: now,
      qrExpiresAt: now + PAYMENT_QR_TTL_SECONDS * 1000, // Hiệu lực cấu hình (10 phút)
      isQrInvalidated: false,
    },
    createdAt: createdDate,
    orderDate: order.orderDate || createdDate,
    orderDateVN: order.orderDateVN || new Date(createdDate).toLocaleString('vi-VN', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
      timeZone: 'Asia/Ho_Chi_Minh',
    }),
  }

  console.log(`\n📦 [ORDER VALIDATED] Đang tiếp nhận đơn hàng: ${order.orderId}`)
  console.log(`👤 Khách hàng: ${order.customer?.fullName} (${maskPhoneForLog(order.customer?.phone)} | ${maskEmail(order.customer?.email)})`)
  console.log(`💰 Tổng tiền xác thực: ${orderRecord.total}đ (Tạm tính: ${orderRecord.subtotal}đ, Giảm: ${orderRecord.discount}đ, Ship: ${orderRecord.shippingFee}đ) | Phương thức: ${order.payment?.methodLabel || order.payment?.method}`)
  if (orderRecord.voucherCode) {
    console.log(`🎟️ Áp dụng voucher: ${orderRecord.voucherCode}`)
  }

  orderPaymentStore.set(order.orderId, orderRecord)

  // Khóa voucher ngay lập tức khi đơn hàng đã được tiếp nhận thành công
  if (orderRecord.voucherCode) {
    redeemVoucher(orderRecord.voucherCode, order.orderId)
  }

  if (isBankTransfer) {
    // ── LUỒNG CHUYỂN KHOẢN NGÂN HÀNG (VIETQR) ─────────────────
    // 1. Chỉ ghi nhận vào Google Sheets với trạng thái Chờ thanh toán
    // 2. KHÔNG gửi Gmail xác nhận đặt hàng lúc này (chờ tiền vào tài khoản)
    console.log(`⏳ Đơn hàng ${order.orderId} chọn VietQR: Đang chờ khách quét mã thanh toán... (Chưa gửi Gmail xác nhận)`)

    appendOrderToSheet({
      ...orderRecord,
      status: 'CHỜ CHUYỂN KHOẢN (VIETQR)',
    }).catch((err) => {
      console.warn('⚠️ Ghi Google Sheets lỗi/chưa cấu hình:', err.message)
    })

    return {
      status: 200,
      data: {
        success: true,
        orderId: order.orderId,
        trackingToken,
        status: 'AWAITING_PAYMENT',
        paymentStatus: orderRecord.payment.status,
        createdAt: orderRecord.createdAt,
        orderDateVN: orderRecord.orderDateVN,
        accountId: orderRecord.customer?.accountId || null,
        message: 'Đơn hàng đã được khởi tạo. Đang chờ chuyển khoản để kích hoạt email xác nhận.',
        qrExpiresAt: orderRecord.payment.qrExpiresAt,
      },
    }
  } else {
    // ── LUỒNG COD (THANH TOÁN KHI NHẬN HÀNG) ────────────────────
    // Ghi Sheet + Gửi Gmail xác nhận đặt hàng ngay
    const tasks = [
      appendOrderToSheet(orderRecord).catch((err) => {
        console.warn('⚠️ Ghi Google Sheets lỗi:', err.message)
        return { status: 'rejected', reason: err.message }
      }),
      sendCustomerEmail(orderRecord).catch((err) => {
        console.warn('⚠️ Gửi email khách lỗi:', err.message)
        return { status: 'rejected', reason: err.message }
      }),
      sendOwnerEmail(orderRecord).catch((err) => {
        console.warn('⚠️ Gửi email chủ shop lỗi:', err.message)
        return { status: 'rejected', reason: err.message }
      }),
    ]

    const results = await Promise.allSettled(tasks)
    const [sheetResult, customerEmailResult, ownerEmailResult] = results

    console.log(`📊 Kết quả tự động hóa COD cho đơn ${order.orderId}:`)
    console.log(`  - Google Sheets : ${sheetResult.status === 'fulfilled' ? '✅ Thành công' : '⚠️ ' + (sheetResult.reason || 'Bỏ qua')}`)
    console.log(`  - Email Khách   : ${customerEmailResult.status === 'fulfilled' ? '✅ Đã gửi' : '⚠️ ' + (customerEmailResult.reason || 'Bỏ qua')}`)
    console.log(`  - Email Chủ Shop: ${ownerEmailResult.status === 'fulfilled' ? '✅ Đã gửi' : '⚠️ ' + (ownerEmailResult.reason || 'Bỏ qua')}`)

    return {
      status: 200,
      data: {
        success: true,
        orderId: order.orderId,
        trackingToken,
        status: 'PENDING',
        paymentStatus: orderRecord.payment.status,
        createdAt: orderRecord.createdAt,
        orderDateVN: orderRecord.orderDateVN,
        accountId: orderRecord.customer?.accountId || null,
        message: 'Đơn hàng COD đã được xác nhận thành công',
        details: {
          sheet: sheetResult.status,
          customerEmail: customerEmailResult.status,
          ownerEmail: ownerEmailResult.status,
        },
      },
    }
  }
}
