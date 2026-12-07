import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  Package,
  Clock,
  CheckCircle2,
  Copy,
  Check,
  Search,
  QrCode,
  Truck,
  ArrowRight,
  Ban,
  AlertCircle,
} from 'lucide-react'
import { formatVND } from '../../data/checkoutConfig'
import { getVisibleCustomerOrdersSync, fetchAndSyncCustomerOrders } from '../../lib/orderSync'
import { copyTextSafely } from '../../lib/clipboard'

// Order Timeline Stepper Component
function OrderTrackingTimeline({ status, paymentStatus, submittedAt }) {
  const normalizedStatus = String(status || 'PENDING').toUpperCase()
  const normalizedPayStatus = String(paymentStatus || '').toUpperCase()
  const isWaitingAdminConfirm =
    normalizedPayStatus === 'PENDING_ADMIN_CONFIRMATION' ||
    normalizedPayStatus === 'CUSTOMER_CLAIMED_PAID' ||
    Boolean(submittedAt)

  if (normalizedStatus === 'CANCELLED' || (!isWaitingAdminConfirm && normalizedStatus === 'AWAITING_PAYMENT')) {
    return null
  }

  if (isWaitingAdminConfirm && normalizedPayStatus !== 'PAID' && normalizedStatus === 'AWAITING_PAYMENT') {
    return (
      <div className="py-2.5 px-3 bg-[#FFF8E1] border border-[#FFE082] rounded-[3px] flex items-center justify-between text-xs text-[#B45309] font-sans gap-2">
        <span className="flex items-center gap-1.5 font-semibold">
          <Clock className="w-4 h-4 text-[#D97706] shrink-0" />
          Đã gửi ảnh chuyển khoản — Chờ admin xác nhận
        </span>
        <span className="text-[11px] bg-white px-2 py-0.5 rounded border border-[#FDE68A] font-semibold shrink-0">
          Chờ duyệt
        </span>
      </div>
    )
  }

  // Steps definition
  const steps = [
    { key: 'PENDING', label: 'Đã nhận đơn' },
    { key: 'CONFIRMED', label: 'Đã xác nhận' },
    { key: 'PACKING', label: 'Đang đóng gói' },
    { key: 'SHIPPED', label: 'Đang giao' },
    { key: 'DELIVERED', label: 'Đã giao' },
  ]

  let activeIndex = 0
  if (normalizedStatus === 'PENDING') activeIndex = 0
  else if (normalizedStatus === 'CONFIRMED') activeIndex = 1
  else if (normalizedStatus === 'PACKING' || normalizedStatus === 'PROCESSING') activeIndex = 2
  else if (normalizedStatus === 'SHIPPED') activeIndex = 3
  else if (normalizedStatus === 'DELIVERED') activeIndex = 4

  return (
    <div className="py-2">
      <div className="flex items-center justify-between relative">
        {/* Connecting Progress Line */}
        <div className="absolute left-3 right-3 top-3 -translate-y-1/2 h-0.5 bg-[#E8DFD5] -z-0">
          <div
            className="h-full bg-[#631521] transition-all duration-500"
            style={{ width: `${(activeIndex / (steps.length - 1)) * 100}%` }}
          />
        </div>

        {steps.map((step, idx) => {
          const isPassed = idx <= activeIndex
          const isCurrent = idx === activeIndex

          return (
            <div key={step.key} className="flex flex-col items-center relative z-10">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${isPassed
                  ? 'bg-[#631521] text-white ring-2 ring-white shadow-xs'
                  : 'bg-[#FAF8F5] border-2 border-[#E8DFD5] text-[#8C7E74]'
                  }`}
              >
                {idx < activeIndex ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : idx + 1}
              </div>
              <span
                className={`text-[10px] font-sans mt-1 whitespace-nowrap ${isCurrent
                  ? 'font-bold text-[#631521]'
                  : isPassed
                    ? 'font-medium text-[#1A1614]'
                    : 'text-[#8C7E74]'
                  }`}
              >
                {step.label}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default function OrdersHistoryDrawer({ isOpen, onClose }) {
  const [orders, setOrders] = useState(() => getVisibleCustomerOrdersSync())
  const [searchQuery, setSearchQuery] = useState('')
  const [copiedKey, setCopiedKey] = useState(null)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [syncToast, setSyncToast] = useState(null)

  // Nạp và đồng bộ danh sách đơn hàng qua nguồn sự thật duy nhất (khớp 100% với badge Header & trạng thái Admin)
  const loadOrders = async ({ forceBatchSync = false } = {}) => {
    try {
      const instant = getVisibleCustomerOrdersSync()
      if (Array.isArray(instant) && instant.length > 0) {
        setOrders(instant)
      }
      const synced = await fetchAndSyncCustomerOrders({ forceBatchSync })
      if (Array.isArray(synced)) {
        setOrders(synced)
      }
    } catch (e) {
      console.error('Error loading orders:', e)
      setOrders(getVisibleCustomerOrdersSync())
    }
  }

  useEffect(() => {
    let livePollInterval = null

    if (isOpen) {
      loadOrders({ forceBatchSync: true })
      document.body.style.overflow = 'hidden'

      // Khi khách đang mở ngăn theo dõi đơn, tự động kiểm tra đồng bộ trạng thái từ Admin mỗi 8 giây
      livePollInterval = setInterval(() => {
        fetchAndSyncCustomerOrders({ forceBatchSync: true }).then((synced) => {
          if (Array.isArray(synced)) {
            setOrders(synced)
          }
        })
      }, 8000)
    } else {
      document.body.style.overflow = ''
    }

    const handleOrdersResolved = (e) => {
      if (Array.isArray(e?.detail?.orders)) {
        setOrders(e.detail.orders)
      }
    }

    const handleUpdate = (e) => {
      loadOrders({ forceBatchSync: true })
      if (e?.detail) {
        const orderId = e.detail.orderId || e.detail.id
        if (orderId) {
          setSyncToast(`Đơn hàng #${orderId} vừa được cập nhật trạng thái mới nhất!`)
          setTimeout(() => setSyncToast(null), 3500)
        }
      }
    }

    const handleAuthOrStorage = () => {
      loadOrders({ forceBatchSync: true })
    }

    window.addEventListener('customer_orders_resolved', handleOrdersResolved)
    window.addEventListener('orders_updated', handleUpdate)
    window.addEventListener('customer_auth_changed', handleAuthOrStorage)
    window.addEventListener('storage', handleAuthOrStorage)

    return () => {
      if (livePollInterval) clearInterval(livePollInterval)
      document.body.style.overflow = ''
      window.removeEventListener('customer_orders_resolved', handleOrdersResolved)
      window.removeEventListener('orders_updated', handleUpdate)
      window.removeEventListener('customer_auth_changed', handleAuthOrStorage)
      window.removeEventListener('storage', handleAuthOrStorage)
    }
  }, [isOpen])

  // Copy to clipboard helper
  const handleCopy = async (text, key) => {
    if (!text) return
    const ok = await copyTextSafely(text)
    if (ok) {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(null), 2000)
    }
  }

  // Helper xác định đơn đang chờ duyệt (COD PENDING hoặc VietQR đã gửi ảnh chờ admin xác nhận)
  const isWaitingReview = (o) => {
    const st = String(o?.status || 'PENDING').toUpperCase()
    const paySt = String(o?.payment?.status || o?.paymentStatus || '').toUpperCase()
    if (st === 'PENDING') return true
    if (
      st === 'AWAITING_PAYMENT' &&
      paySt !== 'PAID' &&
      (paySt === 'PENDING_ADMIN_CONFIRMATION' || paySt === 'CUSTOMER_CLAIMED_PAID' || Boolean(o?.payment?.submittedAt))
    ) {
      return true
    }
    return false
  }

  const isConfirmedOrPacking = (o) => {
    const st = String(o?.status || '').toUpperCase()
    return st === 'CONFIRMED' || st === 'PROCESSING' || st === 'PACKING'
  }

  // Filtered orders
  const filteredOrders = useMemo(() => {
    let result = orders

    if (statusFilter === 'PENDING_REVIEW') {
      result = result.filter(isWaitingReview)
    } else if (statusFilter === 'CONFIRMED_GROUP') {
      result = result.filter(isConfirmedOrPacking)
    } else if (statusFilter === 'DELIVERED') {
      result = result.filter((o) => o.status === 'DELIVERED' || o.isDelivered)
    } else if (statusFilter === 'SHIPPED') {
      result = result.filter((o) => o.status === 'SHIPPED')
    } else if (statusFilter === 'AWAITING_PAYMENT') {
      result = result.filter((o) => o.status === 'AWAITING_PAYMENT')
    } else if (statusFilter !== 'ALL') {
      result = result.filter((o) => o.status === statusFilter)
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase()
      result = result.filter(
        (o) =>
          o.orderId?.toLowerCase().includes(q) ||
          o.customer?.phone?.toLowerCase().includes(q) ||
          o.customer?.fullName?.toLowerCase().includes(q) ||
          (o.trackingCode && o.trackingCode.toLowerCase().includes(q))
      )
    }

    return result
  }, [orders, searchQuery, statusFilter])

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 transition-opacity"
            aria-hidden="true"
          />

          {/* Slide-over Drawer */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed inset-y-0 right-0 z-50 w-full max-w-[560px] bg-[#FAF8F5] shadow-2xl flex flex-col border-l border-[#E8DFD5]"
            aria-label="Đơn hàng đã đặt"
          >
            {/* Header */}
            <div className="bg-[#631521] text-[#FAF8F5] px-6 py-[18px] flex items-center justify-between border-b border-[#D4AF37]/30 relative overflow-hidden">
              <div className="flex items-center gap-3 relative z-10">
                <div className="w-9 h-9 rounded-full bg-white/10 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-serif text-base sm:text-lg font-bold tracking-wide flex items-center gap-2">
                    Đơn Hàng Của Bạn
                    {orders.length > 0 && (
                      <span className="text-[11px] font-sans font-semibold bg-[#D4AF37] text-[#2C201A] px-2 py-0.5 rounded-full">
                        {orders.length}
                      </span>
                    )}
                  </h2>
                </div>
              </div>

              <button
                onClick={onClose}
                className="text-white/80 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors relative z-10 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sync Notification Banner */}
            <AnimatePresence>
              {syncToast && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-[#2E7D32] text-white px-4 py-2 text-xs font-sans font-medium flex items-center gap-2 shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#A5D6A7] shrink-0" />
                  <span>{syncToast}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Search & Filter Bar */}
            {orders.length > 0 && (
              <div className="p-4 bg-white border-b border-[#E8DFD5] space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#8C7E74] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo Mã đơn (QNS-...) hoặc Số điện thoại..."
                    className="w-full pl-9 pr-8 py-2 bg-[#FAF8F5] border border-[#E8DFD5] rounded-[3px] text-base sm:text-xs text-[#1A1614] placeholder-[#8C7E74] focus:outline-none focus:border-[#631521] focus:bg-white transition-colors"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C7E74] hover:text-[#1A1614] text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Filter chips */}
                <div className="flex items-center gap-2 text-[11px] font-sans flex-wrap">
                  <span className="text-[#8C7E74]">Lọc:</span>
                  <button
                    onClick={() => setStatusFilter('ALL')}
                    className={`px-2.5 py-1 rounded-[2px] border transition-colors cursor-pointer ${statusFilter === 'ALL'
                      ? 'bg-[#631521] text-white border-[#631521] font-semibold'
                      : 'bg-[#FAF8F5] text-[#4A3F38] border-[#E8DFD5] hover:bg-white'
                      }`}
                  >
                    Tất cả ({orders.length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('PENDING_REVIEW')}
                    className={`px-2.5 py-1 rounded-[2px] border transition-colors cursor-pointer ${statusFilter === 'PENDING_REVIEW'
                      ? 'bg-[#D97706] text-white border-[#D97706] font-semibold'
                      : 'bg-[#FAF8F5] text-[#B45309] border-[#FDE68A] hover:bg-white'
                      }`}
                  >
                    Chờ xác nhận ({orders.filter(isWaitingReview).length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('CONFIRMED_GROUP')}
                    className={`px-2.5 py-1 rounded-[2px] border transition-colors cursor-pointer ${statusFilter === 'CONFIRMED_GROUP'
                      ? 'bg-[#2563EB] text-white border-[#2563EB] font-semibold'
                      : 'bg-[#FAF8F5] text-[#2563EB] border-[#BFDBFE] hover:bg-white'
                      }`}
                  >
                    Đã xác nhận ({orders.filter(isConfirmedOrPacking).length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('SHIPPED')}
                    className={`px-2.5 py-1 rounded-[2px] border transition-colors cursor-pointer ${statusFilter === 'SHIPPED'
                      ? 'bg-[#EA580C] text-white border-[#EA580C] font-semibold'
                      : 'bg-[#FAF8F5] text-[#EA580C] border-[#FED7AA] hover:bg-white'
                      }`}
                  >
                    Đang giao ({orders.filter((o) => o.status === 'SHIPPED').length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('DELIVERED')}
                    className={`px-2.5 py-1 rounded-[2px] border transition-colors cursor-pointer ${statusFilter === 'DELIVERED'
                      ? 'bg-[#2E7D32] text-white border-[#2E7D32] font-semibold'
                      : 'bg-[#FAF8F5] text-[#2E7D32] border-[#C8E6C9] hover:bg-white'
                      }`}
                  >
                    Đã giao ({orders.filter((o) => o.status === 'DELIVERED' || o.isDelivered).length})
                  </button>
                  <button
                    onClick={() => setStatusFilter('AWAITING_PAYMENT')}
                    className={`px-2.5 py-1 rounded-[2px] border transition-colors cursor-pointer ${statusFilter === 'AWAITING_PAYMENT'
                      ? 'bg-[#1967D2] text-white border-[#1967D2] font-semibold'
                      : 'bg-[#FAF8F5] text-[#1967D2] border-[#AECBFA] hover:bg-white'
                      }`}
                  >
                    Chờ VietQR ({orders.filter((o) => o.status === 'AWAITING_PAYMENT').length})
                  </button>
                </div>
              </div>
            )}

            {/* Body / Order List */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 pdp-scrollbar">
              {orders.length === 0 ? (
                /* Empty state */
                <div className="flex flex-col items-center justify-center text-center py-16 px-4">
                  <div className="w-16 h-16 rounded-full bg-[#FAF5F0] border border-[#E8DFD5] flex items-center justify-center text-[#8C7E74] mb-4">
                    <Package className="w-8 h-8 stroke-[1.5]" />
                  </div>
                  <h3 className="font-serif text-lg font-bold text-[#1A1614] mb-1.5">
                    Chưa có đơn hàng nào trong danh sách
                  </h3>
                  <p className="text-xs text-[#8C7E74] max-w-xs mb-6 font-normal leading-relaxed">
                    Khi bạn đặt hàng, thông tin đơn hàng và hành trình vận chuyển sẽ xuất hiện tại đây.
                  </p>
                  <button
                    onClick={onClose}
                    className="inline-flex items-center gap-2 bg-[#631521] text-white font-sans font-bold text-xs uppercase tracking-[0.15em] px-6 py-3 rounded-[2px] hover:bg-[#4A0D17] border border-[#D4AF37]/30 transition-all shadow-sm"
                  >
                    <span>Khám Phá Bộ Sưu Tập</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : filteredOrders.length === 0 ? (
                /* No search result */
                <div className="text-center py-12 text-[#8C7E74] text-xs">
                  <p>Không tìm thấy đơn hàng phù hợp với từ khóa "<strong>{searchQuery}</strong>".</p>
                  <button
                    onClick={() => {
                      setSearchQuery('')
                      setStatusFilter('ALL')
                    }}
                    className="mt-3 text-[#631521] font-semibold underline"
                  >
                    Xem lại tất cả đơn
                  </button>
                </div>
              ) : (
                /* Order Cards */
                filteredOrders.map((order) => renderOrderCard(order))
              )}
            </div>

          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )

  // Render individual Order Card
  function renderOrderCard(order) {
    const isVietQR = (order.payment?.method || order.paymentMethod) === 'BANK_TRANSFER'
    const effectivePaymentStatus = order.payment?.status || order.paymentStatus || ''
    const isPaid = effectivePaymentStatus === 'PAID'
    const isWaitingAdminConfirm =
      !isPaid &&
      (effectivePaymentStatus === 'PENDING_ADMIN_CONFIRMATION' ||
        effectivePaymentStatus === 'CUSTOMER_CLAIMED_PAID' ||
        Boolean(order.payment?.submittedAt))
    const proofImageUrl = order.paymentProof?.imageUrl || order.payment?.proofImageUrl || ''

    return (
      <div
        key={order.orderId}
        className="bg-white rounded-[4px] border border-[#E8DFD5] shadow-xs overflow-hidden transition-all hover:border-[#D4AF37]/50 space-y-0"
      >
        {/* Order Header Bar */}
        <div className="bg-[#FAF5F0] p-3.5 sm:p-4 border-b border-[#E8DFD5] flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-xs sm:text-sm text-[#631521]">
                {order.orderId}
              </span>
              <button
                onClick={() => handleCopy(order.orderId, `id-${order.orderId}`)}
                className="text-[#8C7E74] hover:text-[#631521] p-1 rounded transition-colors"
                title="Sao chép mã đơn"
              >
                {copiedKey === `id-${order.orderId}` ? (
                  <Check className="w-3.5 h-3.5 text-[#2E7D32]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <span className="text-[11px] font-sans text-[#8C7E74] flex items-center gap-1 mt-0.5">
              <Clock className="w-3 h-3" />
              {order.orderDateVN || 'Vừa xong'}
            </span>
          </div>

          {/* Status & Payment Badge */}
          <div>
            {(() => {
              const st = String(order.status || 'PENDING').toUpperCase()
              const methodPrefix = isVietQR ? 'VietQR' : 'COD'
              if (st === 'CANCELLED') {
                return (
                  <span className="inline-flex items-center gap-1 bg-[#FFEBEE] text-[#C62828] text-[11px] font-bold px-2.5 py-1 rounded-[2px] border border-[#FFCDD2]">
                    <Ban className="w-3 h-3" />
                    Đã Hủy
                  </span>
                )
              }
              if (st === 'DELIVERED' || order.isDelivered) {
                return (
                  <span className="inline-flex items-center gap-1 bg-[#E8F5E9] text-[#2E7D32] text-[11px] font-bold px-2.5 py-1 rounded-[2px] border border-[#A5D6A7] shadow-xs">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2E7D32]" />
                    Đã giao thành công
                  </span>
                )
              }
              if (isVietQR && !isPaid) {
                return isWaitingAdminConfirm ? (
                  <span className="inline-flex items-center gap-1 bg-[#FFF8E1] text-[#B45309] text-[11px] font-bold px-2.5 py-1 rounded-[2px] border border-[#FDE68A]">
                    <Clock className="w-3 h-3 text-[#D97706]" />
                    Chờ admin xác nhận
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 bg-[#E8F0FE] text-[#1967D2] text-[11px] font-bold px-2.5 py-1 rounded-[2px] border border-[#AECBFA]">
                    <QrCode className="w-3 h-3" />
                    Chờ thanh toán QR
                  </span>
                )
              }
              if (st === 'SHIPPED') {
                return (
                  <span className="inline-flex items-center gap-1 bg-[#FFF7ED] text-[#EA580C] text-[11px] font-bold px-2.5 py-1 rounded-[2px] border border-[#FED7AA]">
                    <Truck className="w-3 h-3" />
                    {methodPrefix} · Đang giao hàng
                  </span>
                )
              }
              if (st === 'PROCESSING' || st === 'PACKING') {
                return (
                  <span className="inline-flex items-center gap-1 bg-[#F5F3FF] text-[#7C3AED] text-[11px] font-bold px-2.5 py-1 rounded-[2px] border border-[#DDD6FE]">
                    <Package className="w-3 h-3" />
                    {methodPrefix} · Đang đóng gói
                  </span>
                )
              }
              if (st === 'CONFIRMED') {
                return (
                  <span className="inline-flex items-center gap-1 bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-bold px-2.5 py-1 rounded-[2px] border border-[#BFDBFE]">
                    <CheckCircle2 className="w-3 h-3" />
                    {isVietQR ? 'VietQR · Đã xác nhận (Đã TT)' : 'COD · Đã xác nhận'}
                  </span>
                )
              }
              return (
                <span className="inline-flex items-center gap-1 bg-[#FAF5F0] text-[#631521] text-[11px] font-bold px-2.5 py-1 rounded-[2px] border border-[#D4AF37]/40">
                  <Truck className="w-3 h-3" />
                  {isVietQR ? 'VietQR (Đã thanh toán)' : 'COD · Đã nhận đơn (Chờ shop xác nhận)'}
                </span>
              )
            })()}
          </div>
        </div>

        {/* Status Timeline Progression */}
        {(() => {
          const showTimeline = order.status !== 'CANCELLED' && (order.status !== 'AWAITING_PAYMENT' || isWaitingAdminConfirm)
          if (!showTimeline) return null
          return (
            <div className="p-3.5 sm:p-4 bg-white border-b border-[#E8DFD5]">
              <OrderTrackingTimeline
                status={order.status}
                paymentStatus={effectivePaymentStatus}
                submittedAt={order.payment?.submittedAt}
              />
            </div>
          )
        })()}

        {/* Carrier Tracking Box (P1 Item 6) */}
        {order.trackingCode && (
          <div className="p-3.5 bg-[#F9F6F0] border-b border-[#E8DFD5] flex items-center justify-between flex-wrap gap-2 text-xs font-sans">
            <div>
              <p className="text-[11px] text-[#8C7E74]">Đơn vị vận chuyển:</p>
              <p className="font-bold text-[#1A1614] flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#631521]" />
                {order.carrier || 'Viettel Post'}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[11px] text-[#8C7E74]">Mã vận đơn:</span>
                <span className="font-mono font-bold text-[#631521]">{order.trackingCode}</span>
                <button
                  onClick={() => handleCopy(order.trackingCode, `track-${order.orderId}`)}
                  className="text-[#8C7E74] hover:text-[#631521]"
                  title="Sao chép mã vận đơn"
                >
                  {copiedKey === `track-${order.orderId}` ? (
                    <Check className="w-3 h-3 text-[#2E7D32]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Items */}
        {order.items && order.items.length > 0 ? (
          <div className="p-3.5 sm:p-4 space-y-3">
            {order.items.map((item, i) => (
              <div key={i} className="flex items-start gap-3 text-xs">
                <div className="w-12 h-14 bg-[#FAF8F5] border border-[#E8DFD5] rounded-[2px] overflow-hidden shrink-0">
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.productName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src="/images/logo.jpg"
                      alt="QuanNguyenS Logo"
                      className="w-full h-full object-cover opacity-80"
                    />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[#1A1614] line-clamp-1">
                    {item.productName}
                  </p>
                  <p className="text-[11px] text-[#8C7E74] mt-0.5">
                    {item.variant || `${item.color || ''} | Size ${item.size || ''}`} · SL: x{item.quantity}
                  </p>
                  <p className="font-serif font-bold text-[#631521] mt-1">
                    {formatVND(item.totalPrice || item.unitPrice * item.quantity)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-3.5 sm:p-4 bg-[#FAF8F5] text-xs text-[#4A3F38] italic flex items-center gap-2">
            <Package className="w-4 h-4 text-[#8C7E74]" />
            <span>Bộ sản phẩm Sleepwear thiết kế đồ ngủ cao cấp QuanNguyenS · Đơn hàng #{order.orderId}</span>
          </div>
        )}

        {/* Summary & Customer Info */}
        <div className="p-3.5 sm:p-4 bg-[#FAF8F5] border-t border-[#E8DFD5] text-xs font-sans space-y-2">
          <div className="flex justify-between text-[#4A3F38]">
            <span>Người nhận:</span>
            <span className="font-semibold text-[#1A1614]">
              {order.customer?.fullName} ({order.customer?.phone})
            </span>
          </div>
          <div className="flex justify-between text-[#4A3F38]">
            <span className="shrink-0 pr-2">Địa chỉ giao:</span>
            <span className="text-right text-[#1A1614] line-clamp-1" title={order.shipping?.fullAddress}>
              {order.shipping?.fullAddress}
            </span>
          </div>
          <div className="flex justify-between text-[#4A3F38]">
            <span>Thanh toán:</span>
            <span className="font-medium text-[#1A1614]">
              {order.payment?.methodLabel || (isVietQR ? 'VietQR (Giảm 10%)' : 'COD')}
            </span>
          </div>
          {order.discount > 0 && (() => {
            const hasOtherDiscount =
              Number(order.voucherDiscount || 0) > 0 || Number(order.tierDiscountAmount || 0) > 0
            const onlyBankDiscount = isVietQR && !hasOtherDiscount
            return (
              <div className="flex justify-between text-[#2E7D32] font-semibold">
                <span>{onlyBankDiscount ? 'Ưu đãi Chuyển khoản (10%):' : 'Tổng ưu đãi giảm giá:'}</span>
                <span>-{formatVND(order.discount)}</span>
              </div>
            )
          })()}
          <div className="flex justify-between items-baseline pt-2 border-t border-[#E8DFD5]">
            <span className="font-bold uppercase text-[#1A1614]">Tổng thanh toán:</span>
            <span className="font-serif text-base font-bold text-[#631521]">
              {formatVND(order.total)}
            </span>
          </div>
        </div>

        {/* VietQR Payment Action & Status Navigation */}
        {isVietQR && !isPaid && (
          <div className="p-3.5 sm:p-4 bg-[#FAF5F0] border-t border-[#E8DFD5] space-y-2.5">
            {isWaitingAdminConfirm ? (
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  {proofImageUrl && (
                    <a
                      href={proofImageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-10 h-12 rounded-[2px] border border-[#D4AF37]/50 overflow-hidden bg-white shrink-0"
                    >
                      <img src={proofImageUrl} alt="Ảnh chuyển khoản" className="w-full h-full object-cover" />
                    </a>
                  )}
                  <div className="text-xs text-[#4A3F38]">
                    <p className="font-semibold text-[#B45309]">Đang chờ admin duyệt thanh toán QR</p>
                    <p className="text-[11px] text-[#8C7E74]">Email xác nhận sẽ gửi ngay khi admin duyệt.</p>
                  </div>
                </div>
                <Link
                  to={`/cho-xac-nhan-thanh-toan?orderId=${encodeURIComponent(order.orderId)}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 bg-[#631521] text-white text-[11px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-[2px] hover:bg-[#4A0D17] transition-colors"
                >
                  <span>Theo dõi chờ xác nhận</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                </Link>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Link
                  to={`/thanh-toan-chuyen-khoan?orderId=${encodeURIComponent(order.orderId)}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 bg-[#631521] text-white text-[11px] font-bold uppercase tracking-wider px-3.5 py-2 rounded-[2px] hover:bg-[#4A0D17] transition-colors"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Quét mã QR & Tải ảnh CK</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }
}
