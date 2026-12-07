import { VIETNAM_PROVINCES } from './provinces'

import { isPreOrderItem, analyzeCartFulfillment, getDisplayColorName } from '../lib/productUtils'

export const PAYMENT_METHODS = [
  {
    value: "COD",
    label: "Thanh toán khi nhận hàng (COD)",
    icon: "🚚",
    description: "Thanh toán bằng tiền mặt khi nhận hàng — Áp dụng giao hàng toàn quốc",
  },
  {
    value: "BANK_TRANSFER",
    label: "Chuyển khoản qua QR ",
    icon: "🏦",
    discountPercent: 10,
    badge: "Giảm 10% trực tiếp",
    description: "Thanh toán qua VietQR — Giảm thêm 10% trên giá trị đơn hàng sau các ưu đãi khác",
    bankInfo: {
      bankName: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BANK_NAME) || "Vietcombank (Ngân hàng TMCP Ngoại thương Việt Nam)",
      bankCode: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BANK_CODE) || "VCB",
      bin: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BANK_BIN) || "970436",
      accountNumber: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BANK_ACCOUNT_NUMBER) || "1050773506",
      accountName: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BANK_ACCOUNT_NAME) || "NGUYEN DUC QUAN",
      branch: "Vietcombank",
      contentPrefix: "Tên + SĐT",
      contentGuide: "Tên + SĐT của bạn",
    },
  },
]

export const PAYMENT_LABELS = {
  COD: "Thanh toán khi nhận hàng (COD)",
  BANK_TRANSFER: "Chuyển khoản",
}

export const ORDER_STATUSES = {
  AWAITING_PAYMENT: { label: "Chờ thanh toán", color: "blue", step: 0 },
  CUSTOMER_CLAIMED_PAID: { label: "Đã gửi thông tin CK — Chờ đối soát", color: "purple", step: 0 },
  EXPIRED_TIMEOUT: { label: "Hết hạn thanh toán", color: "rose", step: -1 },
  PENDING: { label: "Đã nhận đơn — Chờ shop xác nhận", color: "amber", step: 1 },
  CONFIRMED: { label: "Đã xác nhận đơn", color: "amber", step: 2 },
  PACKING: { label: "Đang đóng gói", color: "indigo", step: 3 },
  SHIPPED: { label: "Đang giao hàng", color: "purple", step: 4 },
  DELIVERED: { label: "Đã giao thành công", color: "emerald", step: 5 },
  CANCELLED: { label: "Đã hủy đơn", color: "rose", step: -1 },
}

export const DEFAULT_CARRIER = "Viettel Post"

export const CARRIERS = [
  { id: "Viettel Post", name: "Viettel Post (Mặc định)", trackingUrl: (code) => `https://viettelpost.com.vn/tra-cuu-hanh-trinh-don-hang/?order_number=${code}` },
  { id: "Giao Hàng Tiết Kiệm", name: "Giao Hàng Tiết Kiệm (GHTK)", trackingUrl: (code) => `https://i.ghtk.vn/${code}` },
  { id: "Giao Hàng Nhanh", name: "Giao Hàng Nhanh (GHN)", trackingUrl: (code) => `https://tracking.ghn.vn/?order_code=${code}` },
  { id: "SPX Express", name: "SPX Express", trackingUrl: (code) => `https://spx.vn/track?bill_no=${code}` },
]

export const CARRIER_TRACKING_URLS = {
  VIETTEL_POST: (code) => `https://viettelpost.com.vn/tra-cuu-hanh-trinh-don-hang/?order_number=${code}`,
  VIETTEL: (code) => `https://viettelpost.com.vn/tra-cuu-hanh-trinh-don-hang/?order_number=${code}`,
  "Viettel Post": (code) => `https://viettelpost.com.vn/tra-cuu-hanh-trinh-don-hang/?order_number=${code}`,
  GHN: (code) => `https://tracking.ghn.vn/?order_code=${code}`,
  "Giao Hàng Nhanh": (code) => `https://tracking.ghn.vn/?order_code=${code}`,
  GHTK: (code) => `https://i.ghtk.vn/${code}`,
  "Giao Hàng Tiết Kiệm": (code) => `https://i.ghtk.vn/${code}`,
  SPX: (code) => `https://spx.vn/track?bill_no=${code}`,
  "SPX Express": (code) => `https://spx.vn/track?bill_no=${code}`,
}

export const getCarrierTrackingUrl = (carrier, trackingCode) => {
  if (!trackingCode) return null
  const c = String(carrier || '').toUpperCase()
  if (c.includes('GHTK') || c.includes('TIẾT KIỆM')) return CARRIER_TRACKING_URLS.GHTK(trackingCode)
  if (c.includes('GHN') || c.includes('NHANH')) return CARRIER_TRACKING_URLS.GHN(trackingCode)
  if (c.includes('SPX') || c.includes('SHOPEE')) return CARRIER_TRACKING_URLS.SPX(trackingCode)
  return CARRIER_TRACKING_URLS.VIETTEL_POST(trackingCode)
}

export const validators = {
  fullName: (v) => (!v || v.trim().length < 2 ? "Vui lòng nhập họ tên đầy đủ" : null),
  phone: (v) =>
    !v || !/^(0|\+84)[0-9]{9}$/.test(v.replace(/\s/g, ''))
      ? "Số điện thoại không hợp lệ (10 số, bắt đầu bằng 0)"
      : null,
  email: (v) =>
    !v || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
      ? "Email không hợp lệ (ví dụ: name@example.com)"
      : null,
  address: (v) =>
    !v || v.trim().length < 5 ? "Vui lòng nhập địa chỉ chi tiết (số nhà, tên đường)" : null,
  ward: (v) => (!v || v.trim().length < 1 ? "Vui lòng nhập phường/xã" : null),
  district: () => null,
  city: (v) => (!v || v === "" ? "Vui lòng chọn tỉnh/thành phố" : null),
  payment: (v) => (!v || v === "" ? "Vui lòng chọn phương thức thanh toán" : null),
}

// Helper: Tạo mã đơn hàng duy nhất dạng QNS-XXXXXX-XXXXXX (ngẫu nhiên mật mã học)
export const generateOrderId = () => {
  const ts = Date.now().toString().slice(-6)
  let rand = ''
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(6)
      crypto.getRandomValues(bytes)
      const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      rand = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
    }
  } catch {}
  if (!rand) {
    rand = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X')
  }
  return `QNS-${ts}-${rand}`
}

// Helper: Format ngày giờ Việt Nam
export const formatVNDate = (date = new Date()) => {
  return new Date(date).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  })
}

// Helper: Format tiền tệ Việt Nam
export const formatVND = (amount) =>
  Number(amount || 0).toLocaleString('vi-VN') + 'đ'

export function buildFormattedFullAddress({ address = '', ward = '', district = '', city = '' } = {}) {
  const parts = [address, ward, district, city]
    .map((p) => String(p || '').trim())
    .filter(Boolean)
  const normalize = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ')
  const deduped = []
  const seenSegments = new Set()
  for (const part of parts) {
    const normPart = normalize(part)
    if (seenSegments.has(normPart)) continue
    deduped.push(part)
    for (const seg of part.split(',')) {
      const normSeg = normalize(seg)
      if (normSeg) seenSegments.add(normSeg)
    }
  }
  return deduped.join(', ')
}

// Helper: Đóng gói payload đơn hàng hoàn chỉnh
export const createOrderPayload = (formData, cartItems, cartSummary) => {
  const orderId = generateOrderId()
  const now = new Date()
  const fulfillment = analyzeCartFulfillment(cartItems)
  const hasPreOrder = fulfillment.hasPreOrder
  const deliveryOption =
    fulfillment.isMixed && cartSummary.deliveryOption === 'SPLIT_SHIPPING'
      ? 'SPLIT_SHIPPING'
      : 'COMBINED'

  return {
    // ── ĐỊNH DANH ──────────────────────────────────────────
    orderId,
    createdAt: now.toISOString(),
    orderDate: now.toISOString(),
    orderDateVN: formatVNDate(now),
    status: formData.paymentMethod === "COD" ? "PENDING" : "AWAITING_PAYMENT",
    hasPreOrder,
    isMixedPreOrder: fulfillment.isMixed,
    deliveryOption,
    preOrderEstimate: hasPreOrder
      ? deliveryOption === 'SPLIT_SHIPPING'
        ? 'Giao hàng có sẵn trong 2–4 ngày làm việc; hàng Đặt Trước sau 7–10 ngày làm việc'
        : 'Dự kiến giao trong 7–10 ngày làm việc'
      : 'Giao tiêu chuẩn 2–4 ngày làm việc',

    // ── THÔNG TIN KHÁCH HÀNG ──────────────────────────────
    customer: {
      fullName: formData.fullName.trim(),
      phone: formData.phone.trim(),
      email: formData.email.trim(),
    },

    // ── ĐỊA CHỈ GIAO HÀNG ────────────────────────────────
    shipping: {
      address: formData.address.trim(),
      ward: formData.ward.trim(),
      district: formData.district.trim(),
      city: formData.city,
      fullAddress: buildFormattedFullAddress({
        address: formData.address,
        ward: formData.ward,
        district: formData.district,
        city: formData.city,
      }),
    },

    // ── SẢN PHẨM ──────────────────────────────────────────
    items: cartItems.map((item) => {
      const isItemPreOrder = isPreOrderItem(item)
      const displayColor = getDisplayColorName(item.color) || ''
      return {
        productId: item.productId || item.slug,
        slug: item.slug,
        productName: item.name,
        variant: `${displayColor} | Size ${item.size}`,
        color: displayColor,
        size: item.size,
        quantity: item.quantity,
        unitPrice: item.price,
        totalPrice: item.price * item.quantity,
        image: item.image || item.imageSrc || '',
        isPreOrder: isItemPreOrder,
        preOrderLeadTime: isItemPreOrder ? '7–10 ngày làm việc' : null,
      }
    }),

    // ── GIÁ TRỊ ───────────────────────────────────────────
    subtotal: cartSummary.subtotal,
    shippingFee: cartSummary.shippingFee || 0,
    baseShippingFee: cartSummary.baseShippingFee || 0,
    splitShippingFee: cartSummary.splitShippingFee || 0,
    tierDiscountPercent: cartSummary.tierDiscountPercent || 0,
    tierDiscountAmount: cartSummary.tierDiscountAmount || 0,
    voucherDiscount: cartSummary.voucherDiscount || 0,
    bankTransferDiscount: cartSummary.bankTransferDiscount || 0,
    discount: cartSummary.discount || 0,
    voucherCode: cartSummary.voucherCode || "",
    total: cartSummary.total,

    // ── THANH TOÁN ────────────────────────────────────────
    payment: {
      method: formData.paymentMethod,
      methodLabel: PAYMENT_LABELS[formData.paymentMethod] || formData.paymentMethod,
      status: formData.paymentMethod === "COD" ? "UNPAID" : "PENDING_VERIFICATION",
      paidAt: null,
    },

    // ── VẬN CHUYỂN ──────────────────────────────────────
    carrier: DEFAULT_CARRIER,

    // ── GHI CHÚ ──────────────────────────────────────────
    note: formData.note ? formData.note.trim() : "",

    // ── META & ATTRIBUTION ──────────────────────────────
    source: "website",
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'browser',
    utm: (() => {
      try {
        return JSON.parse(sessionStorage.getItem('pijama_utm') || '{}')
      } catch {
        return {}
      }
    })(),
  }
}
