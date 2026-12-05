import { useState, useMemo, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ChevronLeft,
  AlertCircle,
  Loader2,
  Check,
  Gift,
  Lock,
} from 'lucide-react'
import Header from '../components/layout/Header'
import CartDrawer from '../components/cart/CartDrawer'
import VoucherInput from '../components/cart/VoucherInput'
import LoyaltyCheckoutPerks from '../components/loyalty/LoyaltyCheckoutPerks'
import { calculateOrderTotals, FREE_SHIP_THRESHOLD } from '../lib/pricingCalculator'
import { isPreOrderItem, getDisplayColorName } from '../lib/productUtils'
import Section12Footer from '../components/sections/Section12Footer'
import { useCart } from '../hooks/useCart'
import { VIETNAM_PROVINCES } from '../data/provinces'
import {
  PAYMENT_METHODS,
  validators,
  formatVND,
  createOrderPayload,
} from '../data/checkoutConfig'
import { submitOrder } from '../lib/orderService'
import { evaluateCodEligibility } from '../lib/distanceUtils'
import { trackPixelInitiateCheckout, trackPixelPurchase } from '../lib/metaPixel'

export default function CheckoutPage() {
  const navigate = useNavigate()
  const initiateCheckoutTrackedRef = useRef(false)
  const {
    items,
    subtotal,
    shippingFee,
    clearCart,
    appliedVoucher,
    setAppliedVoucher,
    deliveryOption,
    setDeliveryOption,
    fulfillment,
    syncFromServerCart,
  } = useCart()

  useEffect(() => {
    syncFromServerCart?.()
  }, [])

  useEffect(() => {
    if (!initiateCheckoutTrackedRef.current && items.length > 0) {
      initiateCheckoutTrackedRef.current = true
      trackPixelInitiateCheckout(items, subtotal)
    }
  }, [items, subtotal])
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false)

  // Khôi phục thông tin khách hàng từ lần trước để tránh phải điền lại từ đầu
  const getInitialFormData = () => {
    try {
      const savedInfo = localStorage.getItem('qns_checkout_customer_info')
      if (savedInfo) {
        const parsed = JSON.parse(savedInfo)
        if (parsed && typeof parsed === 'object') {
          return {
            fullName: parsed.fullName || '',
            phone: parsed.phone || '',
            email: parsed.email || '',
            address: parsed.address || '',
            ward: parsed.ward || '',
            district: parsed.district || '',
            city: parsed.city || 'Hà Nội',
            paymentMethod: parsed.paymentMethod || 'COD',
            note: parsed.note || '',
          }
        }
      }
      const savedAcc = localStorage.getItem('qns_customer_account')
      if (savedAcc) {
        const acc = JSON.parse(savedAcc)
        if (acc && typeof acc === 'object') {
          return {
            fullName: acc.fullName || '',
            phone: acc.phone || '',
            email: acc.email || '',
            address: acc.address || '',
            ward: acc.ward || '',
            district: acc.district || '',
            city: acc.city || 'Hà Nội',
            paymentMethod: 'COD',
            note: '',
          }
        }
      }
    } catch { }
    return {
      fullName: '',
      phone: '',
      email: '',
      address: '',
      ward: '',
      district: '',
      city: 'Hà Nội',
      paymentMethod: 'COD',
      note: '',
    }
  }

  // Form State
  const [formData, setFormData] = useState(getInitialFormData)

  // Validation errors & touched state
  const [touched, setTouched] = useState({})
  const [errors, setErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)
  const [tierDiscountPercent, setTierDiscountPercent] = useState(0)

  // ── KIỂM TRA BÁN KÍNH 30KM ĐỐI VỚI SHIP COD (AMBER RIVERSIDE, 622 MINH KHAI) ──
  const [codStatus, setCodStatus] = useState(() =>
    evaluateCodEligibility({
      address: '',
      ward: '',
      district: '',
      city: 'Hà Nội',
    })
  )

  useEffect(() => {
    // 1. Phân tích ngay lập tức từ thuật toán nội suy tọa độ client (0 delay)
    const localCheck = evaluateCodEligibility({
      address: formData.address,
      ward: formData.ward,
      district: formData.district,
      city: formData.city,
    })
    setCodStatus(localCheck)

    // Nếu vượt quá 30km và khách đang để COD -> Tự động chuyển mặc định sang VietQR
    if (!localCheck.isCodAllowed && formData.paymentMethod === 'COD') {
      setFormData((prev) => ({ ...prev, paymentMethod: 'BANK_TRANSFER' }))
    }

    // Nếu chưa đủ dữ liệu địa chỉ (chỉ mới chọn Hà Nội, chưa có Phường/Xã hoặc Quận/Huyện), chưa gọi API server ghi đè
    if (localCheck.needsMoreInfo) {
      return undefined
    }

    // 2. Gọi API server (Google Maps API + Fallback) để tính toán chính xác
    const timer = setTimeout(async () => {
      try {
        const q = new URLSearchParams({
          address: formData.address || '',
          ward: formData.ward || '',
          district: formData.district || '',
          city: formData.city || 'Hà Nội',
        })
        const res = await fetch(`/api/shipping/check-cod?${q.toString()}`)
        if (res.ok) {
          const data = await res.json()
          if (data && typeof data.isCodAllowed === 'boolean') {
            setCodStatus(data)
            if (!data.isCodAllowed && formData.paymentMethod === 'COD') {
              setFormData((prev) => ({ ...prev, paymentMethod: 'BANK_TRANSFER' }))
            }
          }
        }
      } catch (e) {
        // Giữ nguyên kết quả localCheck
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [formData.city, formData.district, formData.ward, formData.address])

  // Tính toán lũy tiến Hạng Hội Viên -> Voucher -> VietQR 10% dùng chung với Backend
  const isBankTransfer = formData.paymentMethod === 'BANK_TRANSFER'
  const pricingTotals = useMemo(
    () =>
      calculateOrderTotals({
        subtotal,
        tierDiscountPercent,
        voucher: appliedVoucher,
        paymentMethod: formData.paymentMethod,
        isMixedPreOrder: fulfillment.isMixed,
        deliveryOption,
      }),
    [subtotal, tierDiscountPercent, appliedVoucher, formData.paymentMethod, fulfillment.isMixed, deliveryOption]
  )

  const tierDiscountAmount = pricingTotals.tierDiscountAmount
  const voucherDiscount = pricingTotals.voucherDiscount
  const bankTransferDiscount = pricingTotals.bankTransferDiscount
  const effectiveShippingFee = pricingTotals.shippingFee
  const totalDiscount = pricingTotals.totalDiscount
  const total = pricingTotals.total

  // Handle Input Changes
  const handleInputChange = (field, value) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value }
      try {
        localStorage.setItem('qns_checkout_customer_info', JSON.stringify(next))
      } catch { }
      return next
    })
    // If field was already touched, validate in real-time
    if (touched[field]) {
      const validator = validators[field]
      if (validator) {
        const errorMsg = validator(value)
        setErrors((prev) => ({ ...prev, [field]: errorMsg }))
      }
    }
  }

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }))
    const validator = validators[field]
    if (validator) {
      const errorMsg = validator(formData[field])
      setErrors((prev) => ({ ...prev, [field]: errorMsg }))
    }
  }

  // Validate all fields before submission
  const validateForm = () => {
    const newErrors = {}
    let isValid = true

    const fieldsToValidate = [
      'fullName',
      'phone',
      'email',
      'address',
      'ward',
      'district',
      'city',
      'paymentMethod',
    ]

    fieldsToValidate.forEach((field) => {
      const validator = validators[field]
      if (validator) {
        const errorMsg = validator(formData[field])
        if (errorMsg) {
          newErrors[field] = errorMsg
          isValid = false
        }
      }
    })

    setErrors(newErrors)
    setTouched(
      fieldsToValidate.reduce((acc, f) => ({ ...acc, [f]: true }), {})
    )

    if (!isValid) {
      const firstErrField = fieldsToValidate.find((f) => newErrors[f])
      const el = document.querySelector(`[name="${firstErrField}"]`)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        setTimeout(() => el.focus(), 300)
      } else {
        window.scrollTo({ top: 100, behavior: 'smooth' })
      }
    }

    return isValid
  }

  // Form Submit Handler
  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError(null)

    if (items.length === 0) {
      setSubmitError('Giỏ hàng của bạn đang trống. Vui lòng chọn sản phẩm trước khi thanh toán.')
      return
    }

    if (!validateForm()) {
      return
    }

    setIsSubmitting(true)

    try {
      // 1. Tạo payload đơn hàng chuẩn
      const orderPayload = createOrderPayload(
        formData,
        items,
        {
          subtotal,
          shippingFee: effectiveShippingFee,
          baseShippingFee: pricingTotals.baseShippingFee,
          splitShippingFee: pricingTotals.splitShippingFee,
          deliveryOption: pricingTotals.deliveryOption,
          tierDiscountPercent: pricingTotals.tierDiscountPercent,
          tierDiscountAmount,
          voucherDiscount,
          bankTransferDiscount,
          discount: totalDiscount,
          voucherCode: appliedVoucher ? appliedVoucher.code : '',
          total,
        }
      )

      // 2. Gửi đơn hàng lên hệ thống (Google Sheets + Gmail)
      const result = await submitOrder(orderPayload)

      if (result && result.success && !result.isOfflineFallback) {
        // Nếu đã dùng voucher, xóa voucher active trên máy để không gợi ý lại
        if (appliedVoucher) {
          try {
            localStorage.removeItem('qns_active_voucher')
          } catch {
            // ignore
          }
        }

        const finalOrderId = result.orderId || orderPayload.orderId
        const savedOrder = {
          ...(result.order || orderPayload),
          orderId: finalOrderId,
          id: finalOrderId,
          payment: (result.order?.payment || orderPayload.payment)
            ? {
                ...(result.order?.payment || orderPayload.payment),
                transferContent: finalOrderId,
              }
            : undefined,
          ...(result.trackingToken ? { trackingToken: result.trackingToken } : {}),
        }

        // Lưu đơn hàng vừa tạo vào session storage & localStorage (kèm kho lưu trữ vĩnh viễn)
        try {
          sessionStorage.setItem(`last_order_${finalOrderId}`, JSON.stringify(savedOrder))
          sessionStorage.setItem('latest_order', JSON.stringify(savedOrder))
          const existingOrders = JSON.parse(localStorage.getItem('pijama_orders') || '[]')
          const filtered = existingOrders.filter(
            (o) => (o.orderId || o.id) !== finalOrderId && (o.orderId || o.id) !== orderPayload.orderId
          )
          localStorage.setItem('pijama_orders', JSON.stringify([savedOrder, ...filtered]))

          try {
            const archive = JSON.parse(localStorage.getItem('pijama_orders_archive') || '[]')
            const filteredArchive = archive.filter(
              (o) => (o.orderId || o.id) !== finalOrderId && (o.orderId || o.id) !== orderPayload.orderId
            )
            localStorage.setItem('pijama_orders_archive', JSON.stringify([savedOrder, ...filteredArchive]))
          } catch { }

          window.dispatchEvent(new Event('orders_updated'))
        } catch (err) {
          console.error(err)
        }

        // Lưu thông tin khách hàng và danh sách sản phẩm để bảo lưu nếu đơn bị hủy
        try {
          localStorage.setItem('qns_checkout_customer_info', JSON.stringify(formData))
          localStorage.setItem('qns_last_ordered_items', JSON.stringify(items))
        } catch { }

        // 3. Kích hoạt sự kiện Meta Pixel Purchase ngay khi đặt đơn thành công (có chống trùng theo orderId)
        trackPixelPurchase(savedOrder)

        // 4. Xóa giỏ hàng: Đối với COD xóa ngay, đối với Chuyển khoản (VietQR) bảo lưu giỏ hàng cho đến khi thanh toán thành công
        if (formData.paymentMethod !== 'BANK_TRANSFER') {
          clearCart()
        }

        // 5. Chuyển hướng theo phương thức thanh toán
        if (formData.paymentMethod === 'BANK_TRANSFER') {
          navigate(`/thanh-toan-chuyen-khoan?orderId=${result.orderId}`, {
            state: { order: savedOrder },
          })
        } else {
          navigate(`/dat-hang-thanh-cong?orderId=${result.orderId}`, {
            state: { order: savedOrder },
          })
        }
      } else {
        throw new Error(
          result?.error ||
          result?.message ||
          'Không thể kết nối đến máy chủ xử lý đơn hàng. Vui lòng thử lại hoặc liên hệ Hotline: 0973 486 218.'
        )
      }
    } catch (err) {
      console.error('Checkout error:', err)
      setSubmitError(
        err.message || 'Có lỗi xảy ra trong quá trình đặt hàng. Vui lòng thử lại hoặc gọi 0973 486 218.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1A1614] selection:bg-[#631521] selection:text-white">
      <title>Thanh Toán Đơn Hàng — QuanNguyenS</title>

      <CartDrawer isOpen={cartDrawerOpen} onClose={() => setCartDrawerOpen(false)} />
      <Header onCartOpen={() => setCartDrawerOpen(true)} />

      <div className="h-14 md:h-16" />

      <main className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-8 md:py-12">
        {/* Back Link */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/gio-hang"
            className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold tracking-wider text-[#631521] hover:underline uppercase transition-all"
          >
            <ChevronLeft className="w-4 h-4" /> Quay lại giỏ hàng
          </Link>

          <span className="font-sans text-xs tracking-[0.2em] text-[#631521] uppercase hidden sm:flex items-center gap-1.5 font-semibold">
            <Lock className="w-3.5 h-3.5 text-[#631521]" />
            {"\n"}
          </span>
        </div>

        {/* Global Error Banner if any */}
        {submitError && (
          <div className="mb-8 p-4 bg-[#631521]/10 border border-[#631521]/30 rounded-[3px] text-[#631521] text-xs sm:text-sm font-sans flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Lưu ý khi đặt hàng:</p>
              <p>{submitError}</p>
            </div>
          </div>
        )}

        {items.length === 0 ? (
          <div className="bg-white p-12 rounded-[4px] border border-[#E8DFD5] text-center max-w-lg mx-auto shadow-sm my-8">
            <h2 className="font-serif text-2xl font-bold text-[#1A1614] mb-3">
              Giỏ hàng của bạn đang trống
            </h2>
            <p className="text-sm font-normal text-[#4A3F38] mb-6">
              Vui lòng chọn sản phẩm vào giỏ hàng trước khi tiến hành thanh toán.
            </p>
            <Link
              to="/"
              className="inline-block bg-[#631521] text-[#FAF8F5] font-sans font-bold text-xs uppercase tracking-[0.15em] px-8 py-3.5 rounded-[2px] hover:bg-[#4A0D17] transition-colors shadow-sm"
            >
              Khám Phá Bộ Sưu Tập
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              {/* ─── LEFT COLUMN (60% ~ 7 cols): Form Thông Tin ─── */}
              <div className="lg:col-span-7 space-y-8">
                {/* SECTION 1: THÔNG TIN KHÁCH HÀNG */}
                <div className="bg-white p-6 sm:p-8 rounded-[4px] border border-[#E8DFD5] shadow-xs">
                  <div className="flex items-center gap-2.5 pb-4 mb-6 border-b border-[#E8DFD5]">
                    <span className="w-6 h-6 rounded-full bg-[#631521] text-white flex items-center justify-center text-xs font-bold font-mono">
                      1
                    </span>
                    <h2 className="font-serif text-lg font-bold text-[#1A1614] tracking-wide">
                      Thông Tin Khách Hàng
                    </h2>
                  </div>

                  <div className="space-y-4">
                    {/* Họ và tên */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                        Họ và tên <span className="text-[#631521]">*</span>
                      </label>
                      <input
                        type="text"
                        name="fullName"
                        value={formData.fullName}
                        onChange={(e) => handleInputChange('fullName', e.target.value)}
                        onBlur={() => handleBlur('fullName')}
                        placeholder="Ví dụ: Nguyễn Văn A"
                        className={`w-full px-3.5 py-2.5 bg-[#FAF8F5] border text-base sm:text-sm rounded-[2px] focus:bg-white focus:outline-none transition-colors ${errors.fullName && touched.fullName
                          ? 'border-[#631521] focus:ring-1 focus:ring-[#631521]'
                          : 'border-[#E8DFD5] focus:border-[#631521]'
                          }`}
                      />
                      {errors.fullName && touched.fullName && (
                        <p className="mt-1 text-xs text-[#631521] font-sans flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.fullName}
                        </p>
                      )}
                    </div>

                    {/* Số điện thoại & Email */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                          Số điện thoại <span className="text-[#631521]">*</span>
                        </label>
                        <input
                          type="tel"
                          name="phone"
                          value={formData.phone}
                          onChange={(e) => handleInputChange('phone', e.target.value)}
                          onBlur={() => handleBlur('phone')}
                          placeholder="0973 486 218"
                          className={`w-full px-3.5 py-2.5 bg-[#FAF8F5] border text-base sm:text-sm rounded-[2px] focus:bg-white focus:outline-none transition-colors ${errors.phone && touched.phone
                            ? 'border-[#631521] focus:ring-1 focus:ring-[#631521]'
                            : 'border-[#E8DFD5] focus:border-[#631521]'
                            }`}
                        />
                        {errors.phone && touched.phone && (
                          <p className="mt-1 text-xs text-[#631521] font-sans flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.phone}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                          Email <span className="text-[#631521]">*</span>
                        </label>
                        <input
                          type="email"
                          name="email"
                          value={formData.email}
                          onChange={(e) => handleInputChange('email', e.target.value)}
                          onBlur={() => handleBlur('email')}
                          placeholder="name@gmail.com"
                          className={`w-full px-3.5 py-2.5 bg-[#FAF8F5] border text-base sm:text-sm rounded-[2px] focus:bg-white focus:outline-none transition-colors ${errors.email && touched.email
                            ? 'border-[#631521] focus:ring-1 focus:ring-[#631521]'
                            : 'border-[#E8DFD5] focus:border-[#631521]'
                            }`}
                        />
                        {errors.email && touched.email ? (
                          <p className="mt-1 text-xs text-[#631521] font-sans flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.email}
                          </p>
                        ) : (
                          <p className="mt-1 text-[0.7rem] text-[#8C7E74]">
                            Xác nhận đơn hàng và hóa đơn sẽ được gửi đến email này
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* SECTION 2: ĐỊA CHỈ GIAO HÀNG */}
                <div className="bg-white p-6 sm:p-8 rounded-[4px] border border-[#E8DFD5] shadow-xs">
                  <div className="flex items-center gap-2.5 pb-4 mb-6 border-b border-[#E8DFD5]">
                    <span className="w-6 h-6 rounded-full bg-[#631521] text-white flex items-center justify-center text-xs font-bold font-mono">
                      2
                    </span>
                    <h2 className="font-serif text-lg font-bold text-[#1A1614] tracking-wide">
                      Địa Chỉ Giao Hàng
                    </h2>
                  </div>

                  <div className="space-y-4">
                    {/* Tỉnh / Thành phố */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                        Tỉnh / Thành phố <span className="text-[#631521]">*</span>
                      </label>
                      <select
                        name="city"
                        value={formData.city}
                        onChange={(e) => handleInputChange('city', e.target.value)}
                        onBlur={() => handleBlur('city')}
                        className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border border-[#E8DFD5] text-base sm:text-sm rounded-[2px] focus:bg-white focus:outline-none focus:border-[#631521] transition-colors"
                      >
                        {VIETNAM_PROVINCES.map((province) => (
                          <option key={province} value={province}>
                            {province}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Quận/Huyện & Phường/Xã */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                          Quận / Huyện <span className="text-[11px] font-normal normal-case text-[#8C7E74]">(không bắt buộc nếu dùng địa chỉ 2 cấp)</span>
                        </label>
                        <input
                          type="text"
                          name="district"
                          value={formData.district}
                          onChange={(e) => handleInputChange('district', e.target.value)}
                          onBlur={() => handleBlur('district')}
                          placeholder="Ví dụ: Quận Hai Bà Trưng (hoặc bỏ trống)"
                          className={`w-full px-3.5 py-2.5 bg-[#FAF8F5] border text-base sm:text-sm rounded-[2px] focus:bg-white focus:outline-none transition-colors ${errors.district && touched.district
                            ? 'border-[#631521] focus:ring-1 focus:ring-[#631521]'
                            : 'border-[#E8DFD5] focus:border-[#631521]'
                            }`}
                        />
                        {errors.district && touched.district && (
                          <p className="mt-1 text-xs text-[#631521] font-sans flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.district}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                          Phường / Xã <span className="text-[#631521]">*</span>
                        </label>
                        <input
                          type="text"
                          name="ward"
                          value={formData.ward}
                          onChange={(e) => handleInputChange('ward', e.target.value)}
                          onBlur={() => handleBlur('ward')}
                          placeholder="Ví dụ: Phường Vĩnh Tuy"
                          className={`w-full px-3.5 py-2.5 bg-[#FAF8F5] border text-base sm:text-sm rounded-[2px] focus:bg-white focus:outline-none transition-colors ${errors.ward && touched.ward
                            ? 'border-[#631521] focus:ring-1 focus:ring-[#631521]'
                            : 'border-[#E8DFD5] focus:border-[#631521]'
                            }`}
                        />
                        {errors.ward && touched.ward && (
                          <p className="mt-1 text-xs text-[#631521] font-sans flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.ward}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Địa chỉ cụ thể */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                        Địa chỉ chi tiết <span className="text-[#631521]">*</span>
                      </label>
                      <input
                        type="text"
                        name="address"
                        value={formData.address}
                        onChange={(e) => handleInputChange('address', e.target.value)}
                        onBlur={() => handleBlur('address')}
                        placeholder="Số nhà, toà nhà, tên đường, ngõ/ngách..."
                        className={`w-full px-3.5 py-2.5 bg-[#FAF8F5] border text-base sm:text-sm rounded-[2px] focus:bg-white focus:outline-none transition-colors ${errors.address && touched.address
                          ? 'border-[#631521] focus:ring-1 focus:ring-[#631521]'
                          : 'border-[#E8DFD5] focus:border-[#631521]'
                          }`}
                      />
                      {errors.address && touched.address && (
                        <p className="mt-1 text-xs text-[#631521] font-sans flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.address}
                        </p>
                      )}
                    </div>

                    {/* Ghi chú đơn hàng */}
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                        Ghi chú đơn hàng (không bắt buộc)
                      </label>
                      <textarea
                        name="note"
                        rows={3}
                        value={formData.note}
                        onChange={(e) => handleInputChange('note', e.target.value)}
                        placeholder="Ví dụ: Giao giờ hành chính, gọi trước khi giao, đóng gói kèm thiệp quà tặng..."
                        className="w-full px-3.5 py-2.5 bg-[#FAF8F5] border border-[#E8DFD5] text-base sm:text-sm rounded-[2px] focus:bg-white focus:outline-none focus:border-[#631521] transition-colors resize-none"
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 3: PHƯƠNG THỨC THANH TOÁN */}
                <div className="bg-white p-6 sm:p-8 rounded-[4px] border border-[#E8DFD5] shadow-xs">
                  <div className="flex items-center gap-3 pb-3 border-b border-[#E8DFD5] mb-4">
                    <span className="w-6 h-6 rounded-full bg-[#631521] text-[#FAF8F5] flex items-center justify-center font-serif text-xs font-bold">
                      3
                    </span>
                    <h2 className="font-serif text-lg font-bold text-[#1A1614] tracking-wide">
                      Phương Thức Thanh Toán
                    </h2>
                  </div>

                  {/* Thông báo nếu vượt quá bán kính 30km COD */}
                  {!codStatus.isCodAllowed && (
                    <div className="p-3.5 mb-4 bg-[#FFF8E1] border border-[#FFE082] rounded-[3px] text-xs text-[#8D6E63] flex items-start gap-2.5 shadow-xs">
                      <AlertCircle className="w-4 h-4 text-[#F57C00] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-[#E65100]">
                          Chỉ hỗ trợ Ship COD trong bán kính 30km từ kho hàng (Hai Bà Trưng, Hà Nội)
                        </p>
                        <p className="text-[#5D4037] mt-1 leading-relaxed">
                          Địa chỉ của bạn cách kho hàng ~<strong>{codStatus.distanceKm}km</strong> (vượt quá bán kính 30km). Hệ thống đã tự động chọn phương thức <strong>Chuyển khoản VietQR</strong> để bạn nhận ngay ưu đãi <strong>GIẢM THÊM 10%</strong> trực tiếp!
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    {PAYMENT_METHODS.map((method) => {
                      const isCod = method.value === 'COD'
                      const isCodDisabled = isCod && !codStatus.isCodAllowed
                      const isSelected = formData.paymentMethod === method.value
                      const hasDiscount = method.discountPercent > 0

                      return (
                        <div
                          key={method.value}
                          onClick={() => {
                            if (isCodDisabled) return
                            handleInputChange('paymentMethod', method.value)
                          }}
                          className={`p-4 rounded-[3px] border transition-all ${isCodDisabled
                            ? 'border-[#E8DFD5] bg-[#FAF8F5] opacity-60 cursor-not-allowed'
                            : isSelected
                              ? 'border-[#631521] bg-[#FAF5F0] shadow-xs ring-1 ring-[#631521] cursor-pointer'
                              : 'border-[#E8DFD5] bg-white hover:border-[#631521]/60 hover:bg-[#FAF8F5] cursor-pointer'
                            }`}
                        >
                          <div className="flex items-start gap-3.5">
                            <div className="pt-0.5">
                              <div
                                className={`w-4 h-4 rounded-full border flex items-center justify-center ${isCodDisabled
                                  ? 'border-[#D9CFC4] bg-[#E8DFD5]'
                                  : isSelected
                                    ? 'border-[#631521] bg-[#631521]'
                                    : 'border-[#8C7E74]'
                                  }`}
                              >
                                {isSelected && !isCodDisabled && <Check className="w-3 h-3 text-white stroke-[3]" />}
                              </div>
                            </div>

                            <div className="flex-1">
                              <div className="flex items-center justify-between flex-wrap gap-1.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-base">{method.icon}</span>
                                  <span className="font-serif text-sm font-bold text-[#1A1614]">
                                    {method.label}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {isCodDisabled && (
                                    <span className="inline-flex items-center gap-1 bg-[#FFEBEE] text-[#C62828] border border-[#FFCDD2] text-[10px] font-bold px-2 py-0.5 rounded-[2px]">
                                      Vượt quá 30km (Chỉ áp dụng VietQR)
                                    </span>
                                  )}
                                  {isCod && !isCodDisabled && (
                                    <span className="inline-flex items-center gap-1 bg-[#E8F5E9] text-[#2E7D32] border border-[#A5D6A7] text-[10px] font-bold px-2 py-0.5 rounded-[2px]">
                                      {codStatus.needsMoreInfo ? 'Kiểm tra theo địa chỉ (≤ 30km)' : 'Áp dụng trong bán kính 30km'}
                                    </span>
                                  )}
                                  {hasDiscount && (
                                    <span className="inline-flex items-center gap-1 bg-[#E8F5E9] text-[#2E7D32] border border-[#A5D6A7] text-[10.5px] font-bold px-2 py-0.5 rounded-[2px]">
                                      <Gift className="w-3 h-3" />
                                      GIẢM {method.discountPercent}%
                                    </span>
                                  )}
                                </div>
                              </div>

                              <p className="font-sans text-xs text-[#4A3F38] mt-1 font-normal leading-relaxed">
                                {isCodDisabled
                                  ? `Chỉ áp dụng trong bán kính 30km từ kho Hai Bà Trưng, Hà Nội. Khoảng cách hiện tại là ~${codStatus.distanceKm}km.`
                                  : method.description}
                              </p>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* ─── RIGHT COLUMN (40% ~ 5 cols): Xác Nhận Đơn Hàng (Sticky) ─── */}
              <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
                <div className="bg-white p-6 sm:p-8 rounded-[4px] border border-[#E8DFD5] shadow-luxury">
                  <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#E8DFD5]">
                    <h2 className="font-serif text-lg font-bold text-[#1A1614]">
                      Đơn Hàng Của Bạn
                    </h2>
                    <span className="text-xs font-sans font-semibold text-[#631521] bg-[#FAF5F0] px-2.5 py-0.5 rounded-[2px] border border-[#E8DFD5]">
                      {items.reduce((sum, i) => sum + i.quantity, 0)} sản phẩm
                    </span>
                  </div>

                  {/* Pre-Order Notice & Mixed Cart Split Delivery Selector */}
                  {fulfillment.hasPreOrder && (
                    <div className="mb-5 p-3.5 bg-[#FAF5F0] border-2 border-[#D4AF37] rounded-[3px] text-xs text-[#631521] font-sans space-y-3">
                      <div className="flex items-start gap-2.5">
                        <span className="text-base shrink-0">⏱</span>
                        <div>
                          <p className="font-bold uppercase tracking-wider text-[11px] mb-0.5">
                            Lưu ý đơn hàng Đặt Trước (Pre-Order)
                          </p>
                          <p className="text-[#4A3F38] leading-relaxed">
                            Sản phẩm Đặt Trước ({fulfillment.preOrderItems.map((i) => i.name || i.productName).filter((v, idx, self) => self.indexOf(v) === idx).join(' & ') || 'Pre-Order'}) được hoàn thiện thủ công và giao trong 7–10 ngày làm việc.
                          </p>
                        </div>
                      </div>

                      {fulfillment.isMixed && (
                        <div className="pt-2.5 border-t border-[#D4AF37]/40 space-y-2">
                          <p className="font-bold text-[11px] uppercase tracking-wider text-[#631521]">
                            Tùy chọn giao đơn gồm hàng có sẵn & Đặt Trước:
                          </p>
                          <label className={`flex items-start gap-2.5 p-2.5 rounded-[2px] border cursor-pointer transition-colors ${deliveryOption !== 'SPLIT_SHIPPING' ? 'bg-white border-[#631521]' : 'bg-white/60 border-[#E8DFD5]'}`}>
                            <input
                              type="radio"
                              name="deliveryOption"
                              value="COMBINED"
                              checked={deliveryOption !== 'SPLIT_SHIPPING'}
                              onChange={() => setDeliveryOption('COMBINED')}
                              className="mt-0.5 accent-[#631521]"
                            />
                            <div className="flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#1A1614]">Giao gộp chung 1 lần (Khuyên dùng)</span>
                                <span className="font-bold text-[#2E7D32]">Miễn phụ phí</span>
                              </div>
                              <p className="text-[11px] text-[#4A3F38] mt-0.5">
                                Toàn bộ đơn hàng được đóng gói hộp quà và giao cùng lúc sau 7–10 ngày làm việc.
                              </p>
                            </div>
                          </label>
                          <label className={`flex items-start gap-2.5 p-2.5 rounded-[2px] border cursor-pointer transition-colors ${deliveryOption === 'SPLIT_SHIPPING' ? 'bg-white border-[#631521]' : 'bg-white/60 border-[#E8DFD5]'}`}>
                            <input
                              type="radio"
                              name="deliveryOption"
                              value="SPLIT_SHIPPING"
                              checked={deliveryOption === 'SPLIT_SHIPPING'}
                              onChange={() => setDeliveryOption('SPLIT_SHIPPING')}
                              className="mt-0.5 accent-[#631521]"
                            />
                            <div className="flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#1A1614]">Tách giao 2 đợt (Nhận hàng có sẵn trước)</span>
                                <span className="font-bold text-[#631521]">+30.000đ</span>
                              </div>
                              <p className="text-[11px] text-[#4A3F38] mt-0.5">
                                Gửi ngay sản phẩm có sẵn (2–4 ngày làm việc); gửi tiếp sản phẩm Pre-order sau 7–10 ngày làm việc.
                              </p>
                            </div>
                          </label>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Items List */}
                  <div className="space-y-4 max-h-[340px] overflow-y-auto pr-1 pdp-scrollbar mb-6">
                    {items.map((item, idx) => {
                      const isItemPreOrder = isPreOrderItem(item)
                      return (
                        <div key={`${item.id}-${item.color?.name || item.color}-${item.size}-${idx}`} className="flex gap-3.5 pb-4 border-b border-[#F0EAE1] last:border-b-0 last:pb-0">
                          <div className="w-16 h-20 bg-[#FAF8F5] border border-[#E8DFD5] rounded-[2px] overflow-hidden shrink-0">
                            {item.image ? (
                              <img
                                src={item.image}
                                alt={item.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs text-[#8C7E74]">
                                Sleepwear
                              </div>
                            )}
                          </div>

                          <div className="flex-1 flex flex-col justify-between">
                            <div>
                              <h3 className="font-serif text-sm font-bold text-[#1A1614] leading-snug line-clamp-1">
                                {item.name}
                              </h3>
                              <p className="font-sans text-xs text-[#8C7E74] mt-0.5">
                                {getDisplayColorName(item.color)} · Size {item.size}
                              </p>
                              {isItemPreOrder && (
                                <span className="inline-block font-sans text-[10px] font-bold text-[#631521] bg-[#FAF5F0] border border-[#D4AF37]/60 px-1.5 py-0.5 rounded-[2px] mt-1">
                                  ⏱ Đặt trước (giao 7-10 ngày làm việc)
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-between mt-2">
                              <span className="text-xs text-[#4A3F38] font-sans">
                                SL: <strong>x{item.quantity}</strong>
                              </span>
                              <span className="font-serif font-bold text-sm text-[#631521]">
                                {formatVND(item.price * item.quantity)}
                              </span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Loyalty Perks & Points Redemption */}
                  <div className="pt-2 pb-2 border-t border-[#E8DFD5]">
                    <LoyaltyCheckoutPerks
                      subtotal={subtotal}
                      paymentMethod={formData.paymentMethod}
                      customerPhone={formData.phone}
                      customerEmail={formData.email}
                      customerName={formData.fullName}
                      appliedVoucher={appliedVoucher}
                      isMixedPreOrder={fulfillment.isMixed}
                      deliveryOption={deliveryOption}
                      onApplyVoucher={(v) => setAppliedVoucher(v)}
                      onTierStatusChange={(info) => setTierDiscountPercent(Number(info?.tierDiscountPercent) || 0)}
                    />
                  </div>

                  {/* Voucher Input */}
                  <div className="pt-2 pb-2 border-t border-[#E8DFD5]">
                    <span className="font-serif text-xs font-bold text-[#631521] uppercase tracking-wider block mb-1">
                      Mã Voucher
                    </span>
                    <VoucherInput
                      onApply={(v) => setAppliedVoucher(v)}
                      currentSubtotal={subtotal}
                      initialVoucher={appliedVoucher}
                    />
                  </div>

                  {/* Price Calculations (theo đúng thứ tự tính lũy tiến của hệ thống) */}
                  <div className="space-y-2.5 pt-4 border-t border-[#E8DFD5] text-xs font-sans">
                    <div className="flex justify-between text-[#4A3F38]">
                      <span>Tạm tính (tiền hàng)</span>
                      <span className="font-medium">{formatVND(subtotal)}</span>
                    </div>

                    {/* 1. Loyalty Tier Discount Breakdown */}
                    {tierDiscountAmount > 0 && (
                      <div className="flex justify-between items-center bg-[#FAF5F0] px-2.5 py-1.5 rounded-[2px] border border-[#D4AF37]/50 text-[#631521]">
                        <span className="font-medium flex items-center gap-1">
                          <Gift className="w-3.5 h-3.5" />
                          Ưu đãi Hạng Hội Viên (-{pricingTotals.tierDiscountPercent}% trên tạm tính)
                        </span>
                        <span className="font-serif font-bold text-sm">
                          -{formatVND(tierDiscountAmount)}
                        </span>
                      </div>
                    )}

                    {/* 2. Voucher Discount Breakdown */}
                    {voucherDiscount > 0 && (
                      <div className="flex justify-between items-center bg-[#FAF5F0] px-2.5 py-1.5 rounded-[2px] border border-[#D4AF37]/50 text-[#631521]">
                        <span className="font-medium flex items-center gap-1.5">
                          <Gift className="w-3.5 h-3.5" />
                          <span>Ưu đãi Voucher ({appliedVoucher?.code || 'VOUCHER'})</span>
                          {appliedVoucher && (
                            <button
                              type="button"
                              onClick={() => setAppliedVoucher(null)}
                              className="text-[11px] text-[#8C7E74] underline hover:text-[#631521] cursor-pointer"
                            >
                              Hủy mã
                            </button>
                          )}
                        </span>
                        <span className="font-serif font-bold text-sm">
                          -{formatVND(voucherDiscount)}
                        </span>
                      </div>
                    )}

                    {/* 3. Bank Transfer 10% Discount Breakdown */}
                    {bankTransferDiscount > 0 && (
                      <div className="flex justify-between items-center bg-[#E8F5E9] px-2.5 py-1.5 rounded-[2px] border border-[#C8E6C9] text-[#2E7D32]">
                        <span className="font-medium flex items-center gap-1">
                          <Gift className="w-3.5 h-3.5" />
                          Ưu đãi Chuyển khoản VietQR (-10% tiền hàng còn lại)
                        </span>
                        <span className="font-serif font-bold text-sm">
                          -{formatVND(bankTransferDiscount)}
                        </span>
                      </div>
                    )}

                    {/* 4. Shipping Fee */}
                    <div className="flex justify-between text-[#4A3F38]">
                      <span>Phí vận chuyển tiêu chuẩn</span>
                      <span>
                        {pricingTotals.baseShippingFee === 0 ? (
                          <span className="text-[#2E7D32] font-semibold">
                            Miễn phí {appliedVoucher?.freeShipping && subtotal < FREE_SHIP_THRESHOLD ? '(Voucher)' : `(Đơn từ ${formatVND(FREE_SHIP_THRESHOLD)})`}
                          </span>
                        ) : (
                          formatVND(pricingTotals.baseShippingFee)
                        )}
                      </span>
                    </div>

                    {pricingTotals.splitShippingFee > 0 && (
                      <div className="flex justify-between text-[#4A3F38]">
                        <span>Phụ phí tách giao đợt 2 (Pre-order)</span>
                        <span className="font-medium text-[#631521]">+{formatVND(pricingTotals.splitShippingFee)}</span>
                      </div>
                    )}

                    <p className="text-[11px] text-[#8C7E74] leading-relaxed">
                      Freeship áp dụng cho đơn có tạm tính trước giảm giá từ {formatVND(FREE_SHIP_THRESHOLD)}. Tối đa 01 mã voucher/đơn; ưu đãi VietQR 10% tính trên tiền hàng còn lại, không tính trên phí vận chuyển.
                    </p>

                    <div className="flex justify-between items-baseline pt-3 mt-3 border-t border-[#E8DFD5]">
                      <span className="font-serif text-sm font-bold text-[#1A1614] uppercase tracking-wider">
                        Tổng thanh toán
                      </span>
                      <div className="text-right">
                        <span className="font-serif text-2xl font-bold text-[#631521] block leading-none">
                          {formatVND(total)}
                        </span>
                        {bankTransferDiscount > 0 && (
                          <span className="text-[0.65rem] text-[#2E7D32] font-semibold mt-0.5 block">
                            (Đã áp dụng giảm 10% VietQR theo chiết khấu lũy tiến)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full mt-6 bg-[#631521] text-[#FAF8F5] font-sans font-bold text-xs uppercase tracking-[0.2em] py-4 rounded-[2px] hover:bg-[#4A0D17] border border-[#D4AF37]/30 shadow-luxury transition-all duration-200 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                        <span>ĐANG XỬ LÝ ĐƠN HÀNG...</span>
                      </>
                    ) : (
                      <span>&nbsp;ĐẶT HÀNG</span>
                    )}
                  </button>

                  <p className="text-[0.7rem] text-center text-[#8C7E74] mt-3 italic">
                    Bằng việc bấm xác nhận, bạn đồng ý với chính sách mua hàng của QuanNguyenS.
                  </p>
                </div>

              </div>
            </div>
          </form>
        )}
      </main>

      <Section12Footer />
    </div>
  )
}
