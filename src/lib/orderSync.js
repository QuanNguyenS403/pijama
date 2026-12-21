import useCartStore from '../store/cartStore.js'
import { apiGet, getAccessToken } from './apiClient.js'
// src/lib/orderSync.js
// Quản lý đồng bộ trạng thái đơn hàng thời gian thực giữa Admin và Khách hàng
// NGUYÊN TẮC BẢO MẬT: Tuyệt đối không tự ý xóa nội dung đơn hàng (sản phẩm, giá tiền, địa chỉ) khi đơn đã xác nhận, đang xử lý hoặc hoàn tất.

export const ACTIVE_ORDERS_KEY = 'pijama_orders'
export const PERMANENT_ORDERS_KEY = 'pijama_orders_archive'
const CUSTOMER_ACCOUNT_KEY = 'qns_customer_account'
const LEGACY_CUTOFF_MS = Date.parse('2026-12-04T17:00:00.000Z') // 00:00 05/12/2026 (VN)
const SYNTHETIC_FALLBACK_DATE = '2026-08-26T00:00:00.000Z' // ngày giả lập khi đơn thiếu createdAt

function isOrderCancelledOrExpired(order) {
  if (!order || typeof order !== 'object') return false
  const isCancelled = String(order?.status || '').toUpperCase() === 'CANCELLED'
  const isExpired =
    String(order?.paymentStatus || '').toUpperCase() === 'EXPIRED_TIMEOUT' ||
    String(order?.payment?.status || '').toUpperCase() === 'EXPIRED_TIMEOUT' ||
    String(order?.status || '').toUpperCase() === 'EXPIRED_TIMEOUT'
  return isCancelled || isExpired
}

function getOrderTimestampMs(order) {
  const raw = order?.createdAt || order?.orderDate || 0
  const ts = new Date(raw).getTime()
  return Number.isFinite(ts) ? ts : 0
}

function safeReadLocalArray(key) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return []
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function safeWriteLocalArray(key, list) {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(Array.isArray(list) ? list : []))
  } catch (err) {
    console.warn(`Lỗi ghi ${key}:`, err)
  }
}

/**
 * Đọc tài khoản khách hàng đang hoạt động từ localStorage (nếu có)
 */
export function getActiveCustomerAccount() {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(CUSTOMER_ACCOUNT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && typeof parsed.id === 'string' && parsed.id.trim()) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

export function isLegacyTestOrder(order) {
  if (!order || typeof order !== 'object') return false
  const items = Array.isArray(order.items) ? order.items : []
  const hasLegacyName = items.some((it) => {
    const n = String(it?.productName || it?.name || '').toUpperCase()
    return n.includes('DAYBREAK') || n.includes('STILLWATER') || n.includes('HEARTH')
  })
  if (hasLegacyName) return true

  const rawDate = order.createdAt || order.orderDate
  if (rawDate && rawDate !== SYNTHETIC_FALLBACK_DATE) {
    const ts = Date.parse(rawDate)
    if (Number.isFinite(ts) && ts < LEGACY_CUTOFF_MS) return true
  } else if (typeof order.orderDateVN === 'string') {
    const m = order.orderDateVN.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
    if (m) {
      const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}T00:00:00+07:00`
      const ts = Date.parse(iso)
      if (Number.isFinite(ts) && ts < LEGACY_CUTOFF_MS) return true
    }
  }
  return false
}

export function removeOrderLocallyOnly(orderId, { keepDeliveredArchive = false } = {}) {
  if (typeof window === 'undefined' || !orderId) return
  try {
    for (const key of [ACTIVE_ORDERS_KEY, PERMANENT_ORDERS_KEY]) {
      const list = safeReadLocalArray(key)
      const next = list.filter((o) => {
        if ((o?.orderId || o?.id) !== orderId) return true
        return (
          keepDeliveredArchive &&
          key === PERMANENT_ORDERS_KEY &&
          String(o?.status || '').toUpperCase() === 'DELIVERED'
        )
      })
      if (next.length !== list.length) {
        safeWriteLocalArray(key, next)
      }
    }
    if (typeof sessionStorage !== 'undefined') {
      const latest = JSON.parse(sessionStorage.getItem('latest_order') || 'null')
      if (latest && (latest.orderId || latest.id) === orderId) {
        sessionStorage.removeItem('latest_order')
      }
      sessionStorage.removeItem(`last_order_${orderId}`)
    }
  } catch {}
}

export function purgeLegacyLocalOrders() {
  if (typeof window === 'undefined') return
  try {
    for (const key of [ACTIVE_ORDERS_KEY, PERMANENT_ORDERS_KEY]) {
      const list = safeReadLocalArray(key)
      const cleaned = list.filter((o) => !isLegacyTestOrder(o))
      if (cleaned.length !== list.length) {
        safeWriteLocalArray(key, cleaned)
      }
    }
    if (typeof sessionStorage !== 'undefined') {
      const latest = JSON.parse(sessionStorage.getItem('latest_order') || 'null')
      if (latest && isLegacyTestOrder(latest)) {
        sessionStorage.removeItem('latest_order')
      }
    }
  } catch {}
}

/**
 * Dọn các bản ghi ngoại lai do trang Admin từng chèn nhầm vào localStorage khách hàng
 * (có object `.raw` của formatAdminOrder nhưng không có `trackingToken` và không có `placedOnThisDevice`),
 * đồng thời gỡ bỏ `.raw` và `.adminNote` khỏi các đơn hợp lệ của khách.
 */
export function purgeAdminPollutedLocalOrders() {
  if (typeof window === 'undefined') return
  try {
    const acc = getActiveCustomerAccount()
    const currentAccountId = acc?.id || null

    for (const key of [ACTIVE_ORDERS_KEY, PERMANENT_ORDERS_KEY]) {
      const list = safeReadLocalArray(key)
      if (list.length === 0) continue
      let modified = false
      const cleaned = []

      for (const order of list) {
        if (!order || typeof order !== 'object') {
          modified = true
          continue
        }
        const hasAdminRaw = Boolean(order.raw && typeof order.raw === 'object')
        const ownsViaCurrentAccount =
          Boolean(currentAccountId) && order.customer?.accountId === currentAccountId
        const isForeignAdminInjected =
          hasAdminRaw &&
          !order.trackingToken &&
          !order.placedOnThisDevice &&
          !ownsViaCurrentAccount

        if (isForeignAdminInjected) {
          modified = true
          continue
        }

        if (hasAdminRaw || 'adminNote' in order) {
          const { raw: _omitRaw, adminNote: _omitAdminNote, ...cleanOrder } = order
          cleaned.push(cleanOrder)
          modified = true
        } else {
          cleaned.push(order)
        }
      }

      if (modified) {
        safeWriteLocalArray(key, cleaned)
      }
    }
  } catch {}
}

const eventSourcesMap = new Map()
const sseRetryTimers = new Map()
const sseErrorCounts = new Map()
const MAX_CONCURRENT_SSE_ORDERS = 3
let broadcastChannelInstance = null
let isInitialized = false
let inFlightCustomerSyncPromise = null

/**
 * Xóa sạch danh sách đơn hàng đã lưu trong localStorage và sessionStorage trên thiết bị
 * Được gọi khi đăng xuất tài khoản để bảo mật tuyệt đối thông tin cá nhân và đơn hàng
 */
export function clearLocalOrders() {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(ACTIVE_ORDERS_KEY)
    localStorage.removeItem(PERMANENT_ORDERS_KEY)
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem('latest_order')
    }
    window.dispatchEvent(new CustomEvent('orders_updated', { detail: null }))
    window.dispatchEvent(new CustomEvent('customer_orders_resolved', { detail: { orders: [] } }))
  } catch (e) {
    console.warn('Lỗi khi dọn dẹp đơn hàng cục bộ:', e)
  }
}

/**
 * Khôi phục toàn bộ sản phẩm của đơn hàng bị hủy vào giỏ hàng của khách hàng (Zustand cartStore)
 */
export function restoreOrderItemsToCart(order) {
  if (!order) return
  const rawItems =
    Array.isArray(order.items) && order.items.length > 0
      ? order.items
      : Array.isArray(order.cartItems)
        ? order.cartItems
        : []
  if (!rawItems || rawItems.length === 0) return

  try {
    const addItem = useCartStore.getState().addItem
    const currentItems = useCartStore.getState().items || []

    rawItems.forEach((item) => {
      const itemId = item.id || item.productId || item.slug
      if (!itemId) return
      const alreadyInCart = currentItems.some((ci) => (ci.id || ci.productId || ci.slug) === itemId)
      if (!alreadyInCart) {
        addItem({
          id: itemId,
          productId: item.productId || item.slug || itemId,
          name: item.name || item.productName || 'Thiết kế QNS',
          price: Number(item.price || item.unitPrice || 0),
          originalPrice: item.originalPrice ? Number(item.originalPrice) : null,
          quantity: Math.max(1, Number(item.quantity || 1)),
          color: item.color || item.variant || '',
          size: item.size || 'S',
          variant: item.variant || item.color || '',
          image: item.image || item.productImage || '',
          slug: item.slug || item.productId || '',
        })
      }
    })
  } catch (err) {
    console.warn('Lỗi khôi phục giỏ hàng:', err)
  }
}

/**
 * Xóa một đơn hàng bị hủy hoặc hết hạn khỏi localStorage của khách hàng và khôi phục giỏ hàng
 */
export function purgeCancelledOrderLocally(orderId) {
  if (typeof window === 'undefined' || !orderId) return
  try {
    const active = safeReadLocalArray(ACTIVE_ORDERS_KEY)
    const foundOrder = active.find((o) => (o.orderId || o.id) === orderId)
    if (foundOrder) restoreOrderItemsToCart(foundOrder)

    const filteredActive = active.filter((o) => (o.orderId || o.id) !== orderId)
    if (filteredActive.length !== active.length) {
      safeWriteLocalArray(ACTIVE_ORDERS_KEY, filteredActive)
    }

    const archive = safeReadLocalArray(PERMANENT_ORDERS_KEY)
    const foundArchive = archive.find((o) => (o.orderId || o.id) === orderId)
    if (foundArchive && !foundOrder) restoreOrderItemsToCart(foundArchive)

    const filteredArchive = archive.filter((o) => (o.orderId || o.id) !== orderId)
    if (filteredArchive.length !== archive.length) {
      safeWriteLocalArray(PERMANENT_ORDERS_KEY, filteredArchive)
    }

    if (typeof sessionStorage !== 'undefined') {
      const latest = JSON.parse(sessionStorage.getItem('latest_order') || 'null')
      if (latest && (latest.orderId || latest.id) === orderId) {
        sessionStorage.removeItem('latest_order')
      }
      sessionStorage.removeItem(`last_order_${orderId}`)
    }

    window.dispatchEvent(new CustomEvent('orders_updated', { detail: { orderId, isDeleted: true } }))
  } catch (e) {
    console.warn('Lỗi khi xóa đơn hủy cục bộ:', e)
  }
}

/**
 * Quét dọn toàn bộ các đơn hàng đã bị hủy hoặc hết hạn thanh toán khỏi localStorage
 */
export function purgeCancelledOrdersFromStorage() {
  if (typeof window === 'undefined') return
  try {
    const active = safeReadLocalArray(ACTIVE_ORDERS_KEY)
    if (active.length > 0) {
      active.forEach((o) => {
        if (isOrderCancelledOrExpired(o)) restoreOrderItemsToCart(o)
      })
      const cleanedActive = active.filter((o) => !isOrderCancelledOrExpired(o))
      if (cleanedActive.length !== active.length) {
        safeWriteLocalArray(ACTIVE_ORDERS_KEY, cleanedActive)
      }
    }

    const archive = safeReadLocalArray(PERMANENT_ORDERS_KEY)
    if (archive.length > 0) {
      archive.forEach((o) => {
        if (isOrderCancelledOrExpired(o)) restoreOrderItemsToCart(o)
      })
      const cleanedArchive = archive.filter((o) => !isOrderCancelledOrExpired(o))
      if (cleanedArchive.length !== archive.length) {
        safeWriteLocalArray(PERMANENT_ORDERS_KEY, cleanedArchive)
      }
    }
  } catch {}
}

/**
 * Lấy toàn bộ danh sách đơn hàng đã lưu với cơ chế tự phục hồi từ kho lưu trữ vĩnh viễn
 * @param {object} [options]
 * @param {string} [options.filterAccountId] - Nếu truyền, chỉ lấy các đơn của accountId này
 * @param {boolean} [options.excludeAccountOrders] - Nếu true, chỉ lấy đơn khách ẩn danh (không có accountId)
 */
export function getSavedOrders({ filterAccountId = null, excludeAccountOrders = false } = {}) {
  if (typeof window === 'undefined') return []
  try {
    purgeLegacyLocalOrders()
    purgeAdminPollutedLocalOrders()
    const active = safeReadLocalArray(ACTIVE_ORDERS_KEY)
    const archive = safeReadLocalArray(PERMANENT_ORDERS_KEY)

    const map = new Map()

    // 1. Nạp từ kho lưu trữ vĩnh viễn (đặc biệt là các đơn đã xác nhận / DELIVERED)
    archive.forEach((o) => {
      const id = o?.orderId || o?.id
      if (id) map.set(id, o)
    })

    // 2. Nạp và đối chiếu với active orders
    active.forEach((o) => {
      const id = o?.orderId || o?.id
      if (id) {
        const existing = map.get(id)
        if (existing) {
          // Bảo toàn items & trackingToken: Không để danh sách sản phẩm bị rỗng
          const items =
            Array.isArray(o.items) && o.items.length > 0
              ? o.items
              : Array.isArray(existing.items) && existing.items.length > 0
                ? existing.items
                : []
          const trackingToken = o.trackingToken || existing.trackingToken || ''
          map.set(id, { ...existing, ...o, items, ...(trackingToken ? { trackingToken } : {}) })
        } else {
          map.set(id, o)
        }
      }
    })

    let mergedList = Array.from(map.values())

    // 3. Phân chia dữ liệu theo tài khoản để tránh nhảy đơn chéo giữa các tài khoản
    if (filterAccountId) {
      mergedList = mergedList.filter((o) => o?.customer?.accountId === filterAccountId)
    } else if (excludeAccountOrders) {
      // Chỉ giữ đơn khách ẩn danh (không có accountId), không làm rò rỉ đơn của tài khoản đã đăng nhập
      mergedList = mergedList.filter((o) => !o?.customer?.accountId)
    }

    // LOẠI BỎ HOÀN TOÀN: Đơn hàng bị hủy do hết hạn VietQR hoặc do admin hủy
    mergedList = mergedList.filter((o) => {
      if (isOrderCancelledOrExpired(o)) {
        restoreOrderItemsToCart(o)
        return false
      }
      return true
    })

    // Sắp xếp đơn mới nhất lên đầu
    mergedList.sort((a, b) => getOrderTimestampMs(b) - getOrderTimestampMs(a))
    return mergedList
  } catch (err) {
    console.error('Lỗi khi đọc danh sách đơn hàng đã lưu:', err)
    return []
  }
}

/**
 * Đọc bản gốc thô của 1 đơn hàng trong localStorage (không lọc accountId)
 */
function findRawLocalOrderById(orderId) {
  const active = safeReadLocalArray(ACTIVE_ORDERS_KEY)
  const archive = safeReadLocalArray(PERMANENT_ORDERS_KEY)
  const inActive = active.find((o) => (o?.orderId || o?.id) === orderId) || null
  const inArchive = archive.find((o) => (o?.orderId || o?.id) === orderId) || null
  if (!inActive && !inArchive) return null
  if (inActive && inArchive) {
    const items =
      Array.isArray(inActive.items) && inActive.items.length > 0
        ? inActive.items
        : Array.isArray(inArchive.items) && inArchive.items.length > 0
          ? inArchive.items
          : []
    return { ...inArchive, ...inActive, items }
  }
  return inActive || inArchive
}

/**
 * Tạo bản chiếu công khai an toàn từ payload Admin/Server trước khi đồng bộ sang tab khách
 */
function sanitizeOrderUpdatePayload(order) {
  if (!order || typeof order !== 'object') return null
  const orderId = order.orderId || order.id
  if (!orderId) return null

  const {
    raw: _omitRaw,
    adminNote: _omitAdminNote,
    paymentProofBackup: _omitProofBackup,
    ...rest
  } = order

  const safeCustomer = rest.customer && typeof rest.customer === 'object'
    ? (() => {
        const { accountId: _omitAccId, ...publicCust } = rest.customer
        return publicCust
      })()
    : undefined

  return {
    ...rest,
    orderId,
    id: orderId,
    ...(safeCustomer ? { customer: safeCustomer } : {}),
  }
}

/**
 * Cập nhật đơn hàng cục bộ vào localStorage và sessionStorage.
 * Mặc định allowInsert = false để thao tác bên Admin trên đơn của khách khác KHÔNG chèn vào lịch sử khách hàng trên trình duyệt này.
 * Khi allowInsert = true (lúc khách đặt đơn mới hoặc đồng bộ /api/auth/my-orders của chính tài khoản đăng nhập), đơn mới sẽ được ghi vào kho lịch sử vĩnh viễn.
 * @param {object} updatedOrder Dữ liệu đơn hàng mới nhất từ Server hoặc Admin
 * @param {object} [options]
 * @param {boolean} [options.allowInsert=false]
 * @param {string|null|undefined} [options.bindAccountId=undefined]
 * @param {boolean} [options.silent=false]
 */
export function applyOrderUpdateLocally(updatedOrder, options = {}) {
  if (!updatedOrder || typeof updatedOrder !== 'object') return null
  const orderId = updatedOrder.orderId || updatedOrder.id
  if (!orderId) return null

  const { allowInsert = false, bindAccountId = undefined, silent = false } = options

  try {
    // Nếu đơn hàng bị hủy hoặc hết hạn hoặc bị xóa: Loại bỏ khỏi hệ thống phía khách hàng & khôi phục giỏ hàng
    if (isOrderCancelledOrExpired(updatedOrder) || updatedOrder.isDeleted) {
      purgeCancelledOrderLocally(orderId)
      return null
    }

    const { raw: _omitRaw, adminNote: _omitAdminNote, paymentProofBackup: _omitBackup, ...safeUpdate } = updatedOrder

    // 1. Tìm bản ghi hiện có trong kho thô (không lọc accountId)
    const existing = findRawLocalOrderById(orderId)

    // Không cho phép luồng broadcast/sync chèn đơn lạ chưa từng được đặt trên máy này
    if (!existing && !allowInsert) {
      if (!silent && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('orders_updated', { detail: { ...safeUpdate, orderId, id: orderId } }))
      }
      return null
    }

    // 2. Bảo tồn tuyệt đối nội dung đơn hàng (Items, Customer, Shipping, Totals)
    const preservedItems =
      Array.isArray(safeUpdate.items) && safeUpdate.items.length > 0
        ? safeUpdate.items
        : Array.isArray(existing?.items) && existing.items.length > 0
          ? existing.items
          : []

    const resolvedAccountId =
      bindAccountId !== undefined
        ? bindAccountId
        : existing
          ? (existing.customer?.accountId ?? null)
          : (safeUpdate.customer?.accountId ?? null)

    const preservedCustomer = {
      ...(existing?.customer || {}),
      ...(safeUpdate.customer || {}),
      fullName:
        safeUpdate.customer?.fullName ||
        safeUpdate.customerName ||
        existing?.customer?.fullName ||
        existing?.customerName ||
        '',
      phone:
        safeUpdate.customer?.phone ||
        safeUpdate.customerPhone ||
        existing?.customer?.phone ||
        existing?.customerPhone ||
        '',
      email:
        safeUpdate.customer?.email ||
        safeUpdate.customerEmail ||
        existing?.customer?.email ||
        existing?.customerEmail ||
        '',
      accountId: resolvedAccountId,
    }

    const preservedShipping = {
      ...(existing?.shipping || {}),
      ...(safeUpdate.shipping || {}),
      fullAddress:
        safeUpdate.shipping?.fullAddress ||
        safeUpdate.shippingAddress ||
        existing?.shipping?.fullAddress ||
        existing?.shippingAddress ||
        '',
      carrier:
        safeUpdate.carrier ||
        safeUpdate.shipping?.carrier ||
        existing?.carrier ||
        existing?.shipping?.carrier ||
        'Viettel Post',
    }

    const finalStatus = safeUpdate.status || existing?.status || 'PENDING'
    const isDelivered = finalStatus === 'DELIVERED'
    const isBankTransfer =
      safeUpdate.paymentMethod === 'BANK_TRANSFER' ||
      safeUpdate.payment?.method === 'BANK_TRANSFER' ||
      existing?.paymentMethod === 'BANK_TRANSFER' ||
      existing?.payment?.method === 'BANK_TRANSFER'

    const resolvedCreatedAt =
      safeUpdate.createdAt && safeUpdate.createdAt !== SYNTHETIC_FALLBACK_DATE
        ? safeUpdate.createdAt
        : existing?.createdAt && existing.createdAt !== SYNTHETIC_FALLBACK_DATE
          ? existing.createdAt
          : safeUpdate.orderDate || existing?.orderDate || new Date().toISOString()

    const resolvedPaymentStatus =
      safeUpdate.paymentStatus ||
      safeUpdate.payment?.status ||
      existing?.paymentStatus ||
      existing?.payment?.status ||
      (!isBankTransfer && isDelivered ? 'PAID' : undefined)

    const mergedOrder = {
      ...(existing || {}),
      ...safeUpdate,
      orderId,
      id: orderId,
      items: preservedItems,
      customer: preservedCustomer,
      shipping: preservedShipping,
      status: finalStatus,
      isDelivered: isDelivered || Boolean(existing?.isDelivered),
      deliveredAt: isDelivered
        ? safeUpdate.deliveredAt || existing?.deliveredAt || new Date().toISOString()
        : existing?.deliveredAt || null,
      isPermanentRetention: true,
      placedOnThisDevice: Boolean(safeUpdate.placedOnThisDevice || existing?.placedOnThisDevice),
      subtotal: safeUpdate.subtotal ?? existing?.subtotal ?? 0,
      total: safeUpdate.total ?? existing?.total ?? 0,
      discount: safeUpdate.discount ?? existing?.discount ?? 0,
      shippingFee: safeUpdate.shippingFee ?? existing?.shippingFee ?? 0,
      voucherCode: safeUpdate.voucherCode ?? existing?.voucherCode ?? '',
      voucherDiscount: safeUpdate.voucherDiscount ?? existing?.voucherDiscount ?? 0,
      tierDiscountPercent: safeUpdate.tierDiscountPercent ?? existing?.tierDiscountPercent ?? 0,
      tierDiscountAmount: safeUpdate.tierDiscountAmount ?? existing?.tierDiscountAmount ?? 0,
      bankTransferDiscount: safeUpdate.bankTransferDiscount ?? existing?.bankTransferDiscount ?? 0,
      deliveryOption: safeUpdate.deliveryOption || existing?.deliveryOption || 'COMBINED',
      hasPreOrder: Boolean(safeUpdate.hasPreOrder ?? existing?.hasPreOrder),
      isMixedPreOrder: Boolean(safeUpdate.isMixedPreOrder ?? existing?.isMixedPreOrder),
      orderDateVN: safeUpdate.orderDateVN || existing?.orderDateVN || '',
      createdAt: resolvedCreatedAt,
      orderDate: safeUpdate.orderDate || existing?.orderDate || resolvedCreatedAt,
      trackingToken: safeUpdate.trackingToken || existing?.trackingToken || '',
      trackingCode:
        safeUpdate.trackingCode ||
        safeUpdate.trackingNumber ||
        existing?.trackingCode ||
        existing?.trackingNumber ||
        '',
      trackingNumber:
        safeUpdate.trackingCode ||
        safeUpdate.trackingNumber ||
        existing?.trackingCode ||
        existing?.trackingNumber ||
        '',
      carrier: safeUpdate.carrier || existing?.carrier || 'Viettel Post',
      viettelPostStatus: safeUpdate.viettelPostStatus ?? existing?.viettelPostStatus ?? '',
      viettelPostLocation: safeUpdate.viettelPostLocation ?? existing?.viettelPostLocation ?? '',
      viettelPostLastSync: safeUpdate.viettelPostLastSync ?? existing?.viettelPostLastSync ?? '',
      paymentMethod:
        safeUpdate.paymentMethod ||
        safeUpdate.payment?.method ||
        existing?.paymentMethod ||
        existing?.payment?.method ||
        (isBankTransfer ? 'BANK_TRANSFER' : 'COD'),
      paymentStatus: resolvedPaymentStatus,
      paymentProof: safeUpdate.paymentProof || existing?.paymentProof || null,
      payment: {
        ...(existing?.payment || {}),
        ...(safeUpdate.payment || {}),
        method:
          safeUpdate.payment?.method ||
          safeUpdate.paymentMethod ||
          existing?.payment?.method ||
          existing?.paymentMethod ||
          (isBankTransfer ? 'BANK_TRANSFER' : 'COD'),
        status:
          safeUpdate.paymentStatus ||
          safeUpdate.payment?.status ||
          (!isBankTransfer && isDelivered ? 'PAID' : existing?.payment?.status),
      },
      cancelReason: safeUpdate.cancelReason || existing?.cancelReason || '',
      updatedAt: safeUpdate.updatedAt || new Date().toISOString(),
    }

    // 3. Ghi an toàn vào cả ACTIVE và ARCHIVE vĩnh viễn mà không làm mất đơn khác
    for (const key of [ACTIVE_ORDERS_KEY, PERMANENT_ORDERS_KEY]) {
      const list = safeReadLocalArray(key)
      const idx = list.findIndex((o) => (o?.orderId || o?.id) === orderId)
      if (idx >= 0) {
        list[idx] = mergedOrder
      } else {
        list.unshift(mergedOrder)
      }
      safeWriteLocalArray(key, list)
    }

    // 4. Cập nhật sessionStorage nếu đúng đơn hàng vừa xem
    try {
      if (typeof sessionStorage !== 'undefined') {
        const latestOrder = JSON.parse(sessionStorage.getItem('latest_order') || 'null')
        if (latestOrder && (latestOrder.orderId || latestOrder.id) === orderId) {
          sessionStorage.setItem('latest_order', JSON.stringify(mergedOrder))
        }
        const specificOrder = JSON.parse(sessionStorage.getItem(`last_order_${orderId}`) || 'null')
        if (specificOrder) {
          sessionStorage.setItem(`last_order_${orderId}`, JSON.stringify(mergedOrder))
        }
      }
    } catch {}

    // 5. Bắn CustomEvent để React components tự re-render ngay lập tức
    if (!silent && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('orders_updated', { detail: mergedOrder }))
    }

    return mergedOrder
  } catch (err) {
    console.error('Lỗi khi áp dụng cập nhật đơn hàng cục bộ:', err)
    return null
  }
}

/**
 * Lưu đơn hàng mới vừa được khách hàng đặt thành công trên trình duyệt này vào lịch sử vĩnh viễn
 */
export function saveCustomerOrderLocally(order) {
  if (!order || typeof order !== 'object') return null
  const orderId = order.orderId || order.id
  if (!orderId) return null

  const nowIso = new Date().toISOString()
  const activeAccount = getActiveCustomerAccount()
  const accountId =
    order.customer?.accountId !== undefined
      ? order.customer.accountId
      : (activeAccount?.id || null)

  const normalized = {
    ...order,
    orderId,
    id: orderId,
    createdAt: order.createdAt || order.orderDate || nowIso,
    orderDate: order.orderDate || order.createdAt || nowIso,
    placedOnThisDevice: true,
    customer: {
      ...(order.customer || {}),
      accountId,
    },
  }

  const saved = applyOrderUpdateLocally(normalized, {
    allowInsert: true,
    bindAccountId: accountId,
    silent: false,
  })

  try {
    if (typeof sessionStorage !== 'undefined') {
      const snapshot = saved || normalized
      sessionStorage.setItem(`last_order_${orderId}`, JSON.stringify(snapshot))
      sessionStorage.setItem('latest_order', JSON.stringify(snapshot))
    }
  } catch {}

  return saved || normalized
}

/**
 * Phát sự kiện đồng bộ qua BroadcastChannel cho các tab khác trong cùng trình duyệt.
 * Tuyệt đối không chèn đơn lạ của khách khác vào localStorage của trình duyệt Admin.
 */
export function broadcastOrderUpdateClient(order) {
  if (!order) return
  const cleanOrder = sanitizeOrderUpdatePayload(order)
  if (!cleanOrder) return

  applyOrderUpdateLocally(cleanOrder, { allowInsert: false })

  try {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      if (!broadcastChannelInstance) {
        broadcastChannelInstance = new BroadcastChannel('pijama_order_sync')
      }
      broadcastChannelInstance.postMessage({ type: 'ORDER_UPDATED', order: cleanOrder })
    }
  } catch (e) {
    console.warn('Lỗi BroadcastChannel:', e)
  }
}

// Throttling: Giãn cách tối thiểu giữa các lần auto-sync nền là 15 giây
const BATCH_SYNC_THROTTLE_MS = 15 * 1000
let lastBatchSyncTime = 0

/**
 * Gửi yêu cầu kiểm tra và đồng bộ trạng thái mới nhất cho danh sách mã đơn hàng.
 * TUYỆT ĐỐI KHÔNG xóa đơn hàng khỏi lịch sử local nếu server tạm thời chưa trả về mã đơn đó.
 * @param {Array<string>} orderIds Danh sách mã đơn
 * @param {object} options Cấu hình (force: ép buộc đồng bộ không qua throttle; silent: không phát sự kiện trùng)
 */
export async function syncBatchOrders(orderIds, { force = false, silent = false } = {}) {
  if (!Array.isArray(orderIds) || orderIds.length === 0) return []

  const now = Date.now()
  if (!force && now - lastBatchSyncTime < BATCH_SYNC_THROTTLE_MS) {
    return []
  }

  try {
    const cleanIds = Array.from(
      new Set(orderIds.map((id) => String(id || '').trim()).filter(Boolean))
    ).slice(0, 50)
    if (cleanIds.length === 0) return []

    const res = await fetch('/api/orders/sync-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderIds: cleanIds }),
    })

    if (res.status === 503) return []
    if (!res.ok) return []
    const data = await res.json().catch(() => null)
    if (!data?.success) return []

    lastBatchSyncTime = Date.now()

    if (data.success && Array.isArray(data.orders)) {
      data.orders.forEach((order) => {
        applyOrderUpdateLocally(order, { allowInsert: false, silent: true })
      })
      if (!silent && data.orders.length > 0 && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('orders_updated', { detail: null }))
      }
      return data.orders
    }
  } catch (err) {
    console.warn('Không thể đồng bộ hàng loạt đơn hàng:', err.message)
  }
  return []
}

/**
 * NGUỒN SỰ THẬT DUY NHẤT (Sync): Lấy danh sách đơn hàng hiển thị cho khách hàng hiện tại
 * Dùng chung cho Header badge, OrdersHistoryDrawer và AccountPage.
 */
export function getVisibleCustomerOrdersSync() {
  if (typeof window === 'undefined') return []
  purgeLegacyLocalOrders()
  purgeAdminPollutedLocalOrders()
  purgeCancelledOrdersFromStorage()

  const activeAccount = getActiveCustomerAccount()
  if (activeAccount?.id) {
    const allSaved = getSavedOrders()
    return allSaved.filter(
      (o) => !o?.customer?.accountId || o.customer.accountId === activeAccount.id
    )
  }

  return getSavedOrders({ excludeAccountOrders: true })
}

/**
 * NGUỒN SỰ THẬT DUY NHẤT (Async): Đồng bộ và hợp nhất lịch sử đơn hàng của khách hàng từ Server + LocalStorage.
 * Đảm bảo Header badge, OrdersHistoryDrawer và AccountPage luôn hiển thị CÙNG MỘT danh sách & CÙNG MỘT số lượng,
 * đồng thời cập nhật tức thì mọi trạng thái Admin thao tác.
 */
export async function fetchAndSyncCustomerOrders({ forceBatchSync = false } = {}) {
  if (typeof window === 'undefined') return []
  if (!forceBatchSync && inFlightCustomerSyncPromise) {
    return inFlightCustomerSyncPromise
  }

  const run = async () => {
    try {
      purgeLegacyLocalOrders()
      purgeAdminPollutedLocalOrders()
      purgeCancelledOrdersFromStorage()

      const activeAccount = getActiveCustomerAccount()
      const hasCustomerSession = Boolean(getAccessToken()) || Boolean(activeAccount?.id)

      if (hasCustomerSession) {
        try {
          const authRes = await apiGet('/api/auth/my-orders').catch(() => null)
          if (authRes && authRes.ok) {
            const authData = await authRes.json().catch(() => null)
            if (authData?.success && Array.isArray(authData.orders)) {
              const validServerOrders = authData.orders.filter((o) => !isOrderCancelledOrExpired(o))
              const serverIds = new Set()

              for (const serverOrder of validServerOrders) {
                const oid = serverOrder?.orderId || serverOrder?.id
                if (!oid) continue
                serverIds.add(oid)
                applyOrderUpdateLocally(serverOrder, {
                  allowInsert: true,
                  bindAccountId: serverOrder.customer?.accountId || activeAccount?.id || null,
                  silent: true,
                })
              }

              // Đồng bộ thêm trạng thái cho các đơn guest đặt trên cùng máy chưa gắn với tài khoản
              const localVisibleBefore = getVisibleCustomerOrdersSync()
              const extraLocalIds = localVisibleBefore
                .map((o) => o.orderId || o.id)
                .filter((id) => id && !serverIds.has(id))

              if (extraLocalIds.length > 0) {
                await syncBatchOrders(extraLocalIds, { force: forceBatchSync, silent: true })
              }

              // Gộp serverOrders + các đơn local hợp lệ còn lại
              const localAfter = getVisibleCustomerOrdersSync()
              const mergedMap = new Map()
              localAfter.forEach((o) => {
                const id = o?.orderId || o?.id
                if (id) mergedMap.set(id, o)
              })
              validServerOrders.forEach((sOrd) => {
                const id = sOrd?.orderId || sOrd?.id
                if (!id) return
                const localMatch = mergedMap.get(id)
                if (localMatch) {
                  const items =
                    Array.isArray(sOrd.items) && sOrd.items.length > 0
                      ? sOrd.items
                      : Array.isArray(localMatch.items)
                        ? localMatch.items
                        : []
                  mergedMap.set(id, {
                    ...localMatch,
                    ...sOrd,
                    items,
                    trackingToken: sOrd.trackingToken || localMatch.trackingToken || '',
                  })
                } else {
                  mergedMap.set(id, sOrd)
                }
              })

              const finalOrders = Array.from(mergedMap.values())
                .filter((o) => !isOrderCancelledOrExpired(o))
                .sort((a, b) => getOrderTimestampMs(b) - getOrderTimestampMs(a))

              window.dispatchEvent(
                new CustomEvent('customer_orders_resolved', { detail: { orders: finalOrders } })
              )
              return finalOrders
            }
          }
        } catch (authErr) {
          console.warn('Không thể tải /api/auth/my-orders, chuyển sang đồng bộ hàng loạt:', authErr?.message)
        }
      }

      // Nhánh Guest HOẶC khi phiên đăng nhập hết hạn / mạng lỗi: vẫn giữ trọn đơn hợp lệ và đồng bộ trạng thái từ server
      const localVisible = getVisibleCustomerOrdersSync()
      const ids = localVisible.map((o) => o.orderId || o.id).filter(Boolean)
      if (ids.length > 0) {
        await syncBatchOrders(ids, { force: forceBatchSync, silent: true })
      }
      const finalOrders = getVisibleCustomerOrdersSync()
      window.dispatchEvent(
        new CustomEvent('customer_orders_resolved', { detail: { orders: finalOrders } })
      )
      return finalOrders
    } catch (err) {
      console.warn('Lỗi đồng bộ danh sách đơn hàng khách hàng:', err?.message)
      const fallback = getVisibleCustomerOrdersSync()
      window.dispatchEvent(
        new CustomEvent('customer_orders_resolved', { detail: { orders: fallback } })
      )
      return fallback
    } finally {
      inFlightCustomerSyncPromise = null
    }
  }

  const promise = run()
  if (!forceBatchSync) {
    inFlightCustomerSyncPromise = promise
  }
  return promise
}

/**
 * Khởi tạo listener thời gian thực toàn ứng dụng (Multi-Order SSE + BroadcastChannel + Visibility/Focus Sync)
 */
export function initOrderSync() {
  if (typeof window === 'undefined' || isInitialized) return

  isInitialized = true
  purgeLegacyLocalOrders()
  purgeAdminPollutedLocalOrders()

  // 1. Lắng nghe BroadcastChannel đa tab (từ tab Admin hoặc tab Checkout khác trong cùng trình duyệt)
  try {
    if ('BroadcastChannel' in window) {
      broadcastChannelInstance = new BroadcastChannel('pijama_order_sync')
      broadcastChannelInstance.onmessage = (event) => {
        if (event.data?.type === 'ORDER_UPDATED' && event.data?.order) {
          applyOrderUpdateLocally(event.data.order, { allowInsert: false })
          fetchAndSyncCustomerOrders({ forceBatchSync: true })
        }
      }
    }
  } catch (err) {
    console.warn('Không thể khởi tạo BroadcastChannel:', err)
  }

  // 2. Kết nối Server-Sent Events (SSE) song song cho tối đa 3 đơn đang hoạt động
  const findTrackableOrders = () => {
    const targets = []
    const seen = new Set()
    const pushIfTrackable = (o) => {
      if (!o || typeof o !== 'object') return
      const id = o.orderId || o.id
      const token = o.trackingToken
      const status = String(o.status || '').toUpperCase()
      if (!id || !token || seen.has(id)) return
      if (status === 'DELIVERED' || status === 'CANCELLED') return
      seen.add(id)
      targets.push({ orderId: id, token })
    }

    try {
      if (typeof sessionStorage !== 'undefined') {
        const latestRaw = sessionStorage.getItem('latest_order')
        if (latestRaw) {
          pushIfTrackable(JSON.parse(latestRaw))
        }
      }
      const saved = getVisibleCustomerOrdersSync()
      for (const o of saved) {
        if (targets.length >= MAX_CONCURRENT_SSE_ORDERS) break
        pushIfTrackable(o)
      }
    } catch {}
    return targets.slice(0, MAX_CONCURRENT_SSE_ORDERS)
  }

  const closeSseForOrder = (orderId) => {
    const existingEs = eventSourcesMap.get(orderId)
    if (existingEs) {
      try {
        existingEs.close()
      } catch {}
      eventSourcesMap.delete(orderId)
    }
    const timer = sseRetryTimers.get(orderId)
    if (timer) {
      clearTimeout(timer)
      sseRetryTimers.delete(orderId)
    }
  }

  const connectSSE = () => {
    if (typeof EventSource === 'undefined') return
    try {
      const targets = findTrackableOrders()
      const desiredIds = new Set(targets.map((t) => t.orderId))

      // Đóng các kết nối SSE cho đơn đã hoàn tất / không còn theo dõi
      for (const existingId of Array.from(eventSourcesMap.keys())) {
        if (!desiredIds.has(existingId)) {
          closeSseForOrder(existingId)
        }
      }

      for (const target of targets) {
        if (eventSourcesMap.has(target.orderId)) continue
        const sseUrl = `/api/orders/events?orderId=${encodeURIComponent(target.orderId)}&token=${encodeURIComponent(target.token)}`
        const es = new EventSource(sseUrl)
        eventSourcesMap.set(target.orderId, es)

        es.onopen = () => {
          sseErrorCounts.set(target.orderId, 0)
        }

        es.addEventListener('order_updated', (e) => {
          try {
            const payload = JSON.parse(e.data)
            if (payload?.order) {
              applyOrderUpdateLocally(payload.order, { allowInsert: false })
              fetchAndSyncCustomerOrders({ forceBatchSync: true })
            }
          } catch (parseErr) {
            console.warn('Lỗi parse SSE order_updated:', parseErr)
          }
        })

        es.onerror = () => {
          const nextErr = (sseErrorCounts.get(target.orderId) || 0) + 1
          sseErrorCounts.set(target.orderId, nextErr)
          if (nextErr >= 2) {
            closeSseForOrder(target.orderId)
            const retryTimer = setTimeout(() => {
              sseErrorCounts.set(target.orderId, 0)
              sseRetryTimers.delete(target.orderId)
              connectSSE()
            }, 30000)
            sseRetryTimers.set(target.orderId, retryTimer)
          }
        }
      }
    } catch (sseErr) {
      console.warn('Không thể kết nối SSE:', sseErr.message)
    }
  }

  connectSSE()
  window.addEventListener('orders_updated', () => {
    connectSSE()
  })
  window.addEventListener('customer_orders_resolved', () => {
    connectSSE()
  })

  // 3. Đồng bộ ban đầu khi mở ứng dụng
  fetchAndSyncCustomerOrders({ forceBatchSync: false })

  // 4. Tự động phục hồi kết nối và đồng bộ khi tab trở lại active hoặc focus
  try {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        connectSSE()
        fetchAndSyncCustomerOrders({ forceBatchSync: true })
      }
    })
    window.addEventListener('focus', () => {
      connectSSE()
      fetchAndSyncCustomerOrders({ forceBatchSync: true })
    })
  } catch {}
}
