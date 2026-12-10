import React, { useState, useEffect, useRef } from 'react'
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ShieldCheck,
  Send,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  Crown,
  Gift,
  Sparkles,
  ExternalLink,
  ChevronRight,
  Check,
  LogIn,
  UserPlus,
} from 'lucide-react'
import Header from '../components/layout/Header'
import Section12Footer from '../components/sections/Section12Footer'
import CartDrawer from '../components/cart/CartDrawer'
import { TierBadge } from '../components/loyalty/LoyaltyBadges'
import { sanitizeDigitsInput } from '../lib/phoneInput'

function readSavedVerification() {
  try {
    return JSON.parse(sessionStorage.getItem('qns_pending_loyalty_verification') || '{}')
  } catch {
    return {}
  }
}

export default function VerifyLoyaltyPhonePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()

  const savedSession = readSavedVerification()

  // Lấy dữ liệu từ router state, search params hoặc sessionStorage (phòng F5)
  const statePhone = location.state?.phone || searchParams.get('phone') || savedSession.phone || ''
  const statePurpose =
    (location.state?.purpose || searchParams.get('purpose') || savedSession.purpose) === 'login'
      ? 'login'
      : 'enrollment'
  const stateFullName =
    statePurpose === 'enrollment'
      ? location.state?.fullName || searchParams.get('name') || savedSession.fullName || ''
      : ''
  const stateVerificationId =
    location.state?.verificationId || searchParams.get('v') || savedSession.verificationId || ''
  const stateTelegramUrl =
    location.state?.telegramUrl || searchParams.get('tg') || savedSession.telegramUrl || ''
  const stateDeliveredDirectly = Boolean(
    location.state?.deliveredDirectly ||
      searchParams.get('delivered') === '1' ||
      savedSession.deliveredDirectly
  )

  const [phone] = useState(statePhone)
  const [purpose] = useState(statePurpose)
  const [fullName] = useState(stateFullName)
  const [verificationId, setVerificationId] = useState(stateVerificationId)
  const [telegramUrl, setTelegramUrl] = useState(stateTelegramUrl)

  const [otp, setOtp] = useState('')
  const [loading, setLoading] = useState(false)
  const [sendingInitialOtp, setSendingInitialOtp] = useState(
    Boolean(statePhone && !stateVerificationId && (searchParams.get('send') === '1' || location.state?.autoSend))
  )
  const [error, setError] = useState(null)
  const [successMember, setSuccessMember] = useState(null)
  const [resendCooldown, setResendCooldown] = useState(60)
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState('')
  const [telegramDelivered, setTelegramDelivered] = useState(stateDeliveredDirectly)
  const [cartOpen, setCartOpen] = useState(false)
  const [hasCartItems, setHasCartItems] = useState(false)

  const inputRef = useRef(null)
  const autoSentRef = useRef(false)

  const isLoginFlow = purpose === 'login'
  const backRegisterUrl = isLoginFlow ? '/uu-dai-hoi-vien?mode=login' : '/uu-dai-hoi-vien?mode=enroll'

  // Kiểm tra giỏ hàng
  useEffect(() => {
    try {
      const cartStore = JSON.parse(localStorage.getItem('quannguyens-cart') || '{}')
      if (Array.isArray(cartStore?.state?.items) && cartStore.state.items.length > 0) {
        setHasCartItems(true)
      }
    } catch {}
  }, [])

  useEffect(() => {
    document.title = isLoginFlow
      ? 'Xác Thực Hội Viên Đã Đăng Ký — QuanNguyenS'
      : 'Xác Minh Đăng Ký Hội Viên Mới — QuanNguyenS'
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [isLoginFlow])

  // Tương thích ngược nếu đường dẫn cũ có ?send=1 nhưng chưa có verificationId
  useEffect(() => {
    const shouldSend =
      phone &&
      !autoSentRef.current &&
      !verificationId &&
      (searchParams.get('send') === '1' || location.state?.autoSend)

    if (!shouldSend) return
    autoSentRef.current = true

    let isMounted = true
    setSendingInitialOtp(true)
    setError(null)

    const requestBody = isLoginFlow
      ? { phone: phone.trim(), purpose: 'login' }
      : { phone: phone.trim(), fullName: fullName.trim() || undefined, purpose: 'enrollment' }

    fetch('/api/loyalty/phone/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(requestBody),
    })
      .then((r) => r.json())
      .then((data) => {
        if (!isMounted) return
        setSendingInitialOtp(false)
        if (!data.success) {
          if (data.errorCode === 'ALREADY_MEMBER') {
            navigate(`/uu-dai-hoi-vien?mode=login&phone=${encodeURIComponent(phone.trim())}`, {
              replace: true,
            })
            return
          }
          if (data.errorCode === 'MEMBER_NOT_FOUND') {
            navigate(`/uu-dai-hoi-vien?mode=enroll&phone=${encodeURIComponent(phone.trim())}`, {
              replace: true,
            })
            return
          }
          setError(data.error || 'Không thể tạo yêu cầu xác minh. Vui lòng bấm gửi lại mã.')
          return
        }

        const delivered = Boolean(data.deliveredDirectly)
        if (data.verificationId) setVerificationId(data.verificationId)
        if (data.telegramUrl) setTelegramUrl(data.telegramUrl)
        if (delivered) {
          setTelegramDelivered(true)
          setResendMessage('Mã xác nhận 6 chữ số đã được gửi qua Telegram tới Quý khách!')
        }

        const payload = {
          phone: data.phone || phone.trim(),
          fullName: isLoginFlow ? '' : fullName.trim(),
          purpose,
          verificationId: data.verificationId || '',
          telegramUrl: data.telegramUrl || '',
          deliveredDirectly: delivered,
        }
        try {
          sessionStorage.setItem('qns_pending_loyalty_verification', JSON.stringify(payload))
        } catch {}
      })
      .catch(() => {
        if (!isMounted) return
        setSendingInitialOtp(false)
        setError('Lỗi kết nối máy chủ khi gửi mã xác nhận. Vui lòng nhấn gửi lại.')
      })

    return () => {
      isMounted = false
    }
  }, [phone, fullName, verificationId, purpose, isLoginFlow, searchParams, location.state, navigate])

  // Tự động focus vào ô nhập mã
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus()
    }
  }, [])

  // Đếm ngược cooldown gửi lại mã OTP
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => {
      setResendCooldown((c) => (c > 0 ? c - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  // Kiểm tra trạng thái giao tin nhắn Telegram ngay lập tức (0ms) và mỗi 4s cho đến khi delivered
  useEffect(() => {
    if (!verificationId || successMember || telegramDelivered) return
    let active = true

    const checkStatus = async () => {
      try {
        const res = await fetch(`/api/loyalty/phone/status?v=${encodeURIComponent(verificationId)}`)
        if (!res.ok) return
        const data = await res.json()
        if (active && data.success && data.delivered) {
          setTelegramDelivered(true)
          try {
            const currentSaved = readSavedVerification()
            sessionStorage.setItem(
              'qns_pending_loyalty_verification',
              JSON.stringify({ ...currentSaved, deliveredDirectly: true })
            )
          } catch {}
        }
      } catch {}
    }

    checkStatus()
    const interval = setInterval(checkStatus, 4000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [verificationId, successMember, telegramDelivered])

  // Định dạng số điện thoại hiển thị (VD: 0973 ••• 218)
  const formatMaskedPhone = (num) => {
    const clean = String(num || '').trim()
    if (!clean) return 'Chưa xác định'
    if (clean.length >= 10) {
      return `${clean.slice(0, 4)} ••• ${clean.slice(-3)}`
    }
    return clean
  }

  // Telegram deep-link URL khi chưa giao trực tiếp vs URL mở thẳng chat bot khi đã giao trực tiếp
  const resolvedTelegramLink =
    telegramUrl ||
    (verificationId
      ? `https://t.me/QuanNguyenSbot?start=otp_${verificationId}`
      : 'https://t.me/QuanNguyenSbot')
  const resolvedTelegramChatUrl = resolvedTelegramLink.split('?')[0] || 'https://t.me/QuanNguyenSbot'

  // Xử lý gửi lại mã OTP qua Telegram
  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resending || !phone) return
    setError(null)
    setResending(true)
    setResendMessage('')

    try {
      const requestBody = isLoginFlow
        ? { phone: phone.trim(), purpose: 'login' }
        : { phone: phone.trim(), fullName: fullName.trim() || undefined, purpose: 'enrollment' }

      const res = await fetch('/api/loyalty/phone/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(requestBody),
      })

      const data = await res.json()
      if (!res.ok || !data.success) {
        if (data.errorCode === 'ALREADY_MEMBER') {
          navigate(`/uu-dai-hoi-vien?mode=login&phone=${encodeURIComponent(phone.trim())}`, {
            replace: true,
          })
          return
        }
        if (data.errorCode === 'MEMBER_NOT_FOUND') {
          navigate(`/uu-dai-hoi-vien?mode=enroll&phone=${encodeURIComponent(phone.trim())}`, {
            replace: true,
          })
          return
        }
        setError(data.error || 'Không thể gửi lại mã lúc này. Vui lòng thử lại sau.')
        return
      }

      const delivered = Boolean(data.deliveredDirectly)
      const nextVerificationId = data.verificationId || ''
      const nextTelegramUrl = data.telegramUrl || ''

      setVerificationId(nextVerificationId)
      setTelegramUrl(nextTelegramUrl)
      setTelegramDelivered(delivered)
      setResendCooldown(data.cooldownRemaining || 60)
      setResendMessage(
        delivered
          ? 'Mã xác nhận mới đã được gửi về Telegram của Quý khách!'
          : 'Mã xác nhận mới đã sẵn sàng. Quý khách vui lòng bấm "Mở Telegram Nhận Mã Ngay".'
      )
      setOtp('')

      try {
        sessionStorage.setItem(
          'qns_pending_loyalty_verification',
          JSON.stringify({
            phone: data.phone || phone.trim(),
            fullName: isLoginFlow ? '' : fullName.trim(),
            purpose,
            verificationId: nextVerificationId,
            telegramUrl: nextTelegramUrl,
            deliveredDirectly: delivered,
          })
        )
      } catch {}
    } catch {
      setError('Lỗi kết nối máy chủ. Vui lòng kiểm tra lại kết nối internet.')
    } finally {
      setResending(false)
    }
  }

  // Xử lý submit xác minh mã OTP: tách bạch hoàn toàn /api/loyalty/login vs /api/loyalty/enroll
  const handleVerify = async (e) => {
    e?.preventDefault()
    setError(null)

    const cleanOtp = otp.trim()
    if (!cleanOtp || cleanOtp.length !== 6) {
      setError('Vui lòng nhập đầy đủ 6 chữ số mã xác nhận từ Telegram.')
      return
    }

    if (!phone) {
      setError('Thiếu thông tin số điện thoại. Vui lòng quay lại nhập số điện thoại.')
      return
    }

    setLoading(true)

    try {
      if (isLoginFlow) {
        // LUỒNG 1: SĐT ĐÃ ĐĂNG KÝ -> CHỈ GỌI /api/loyalty/login
        const loginRes = await fetch('/api/loyalty/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            phone: phone.trim(),
            otpCode: cleanOtp,
          }),
        })
        const loginData = await loginRes.json()
        if (!loginRes.ok || !loginData.success) {
          setError(loginData.error || 'Mã xác nhận không chính xác hoặc đã hết hạn.')
          return
        }

        sessionStorage.removeItem('qns_pending_loyalty_verification')
        setSuccessMember(loginData.member)
        try {
          window.dispatchEvent(new CustomEvent('customer_auth_changed'))
        } catch {}
        return
      }

      // LUỒNG 2: SĐT CHƯA ĐĂNG KÝ -> CHỈ GỌI /api/loyalty/enroll
      const res = await fetch('/api/loyalty/enroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          phone: phone.trim(),
          fullName: fullName.trim() || 'Hội viên Thân Thiết',
          otpCode: cleanOtp,
          consentToTerms: true,
          ageConsent: true,
        }),
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        setError(data.error || 'Mã xác nhận không chính xác hoặc đã hết hạn.')
        return
      }

      sessionStorage.removeItem('qns_pending_loyalty_verification')
      setSuccessMember(data.member)
      try {
        window.dispatchEvent(new CustomEvent('customer_auth_changed'))
      } catch {}
    } catch {
      setError('Lỗi kết nối máy chủ. Quý khách vui lòng thử lại sau giây lát.')
    } finally {
      setLoading(false)
    }
  }

  const displayMemberName =
    successMember?.fullName || successMember?.full_name || fullName || 'Quý Hội Viên'
  const displayPointsBalance = Number(successMember?.pointsBalance ?? 0)

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#2C201A] flex flex-col font-sans">
      <Header onCartOpen={() => setCartOpen(true)} />
      <CartDrawer isOpen={cartOpen} onClose={() => setCartOpen(false)} />

      <main className="flex-1 pt-24 pb-12 sm:pt-28 sm:pb-16 px-4 sm:px-6">
        <div className="max-w-[560px] mx-auto">
          {/* Breadcrumb / Quay lại */}
          <div className="mb-6 flex items-center justify-between">
            <Link
              to={backRegisterUrl}
              className="inline-flex items-center gap-1.5 text-xs text-[#8C7E74] hover:text-[#631521] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Sửa số điện thoại</span>
            </Link>

            <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#D4AF37]">
              QuanNguyenS Privileged
            </span>
          </div>

          <AnimatePresence mode="wait">
            {!successMember ? (
              /* FORM ĐIỀN MÃ XÁC NHẬN TELEGRAM */
              <motion.div
                key="verify-card"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="bg-white border border-[#E8DFD5] rounded-[4px] shadow-xl overflow-hidden relative"
              >
                {/* Thanh tiến trình 3 bước phân biệt rõ theo luồng */}
                <div className="bg-[#FAF5F0] border-b border-[#E8DFD5] px-5 py-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#8C7E74]">
                    <div className="flex items-center gap-1.5 text-[#2C201A]">
                      <span className="w-5 h-5 rounded-full bg-[#631521] text-white flex items-center justify-center text-[10px]">
                        ✓
                      </span>
                      <span>{isLoginFlow ? '1. SĐT đã đăng ký' : '1. Đăng ký SĐT mới'}</span>
                    </div>
                    <div className="w-6 h-[1px] bg-[#D4AF37]" />
                    <div className="flex items-center gap-1.5 text-[#631521] font-bold">
                      <span className="w-5 h-5 rounded-full bg-[#631521] text-white flex items-center justify-center text-[10px]">
                        2
                      </span>
                      <span>2. Điền mã Telegram</span>
                    </div>
                    <div className="w-6 h-[1px] bg-[#E8DFD5]" />
                    <div className="flex items-center gap-1.5 opacity-60">
                      <span className="w-5 h-5 rounded-full bg-[#E8DFD5] text-[#8C7E74] flex items-center justify-center text-[10px]">
                        3
                      </span>
                      <span>{isLoginFlow ? '3. Đăng nhập' : '3. Kích hoạt ưu đãi'}</span>
                    </div>
                  </div>
                </div>

                {/* Tiêu đề & Thông báo Telegram */}
                <div className="p-6 sm:p-8 space-y-6">
                  <div className="text-center space-y-2">
                    <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#229ED9]/10 text-[#229ED9] mb-1">
                      <Send className="w-6 h-6 translate-x-[1px] -translate-y-[1px]" />
                    </div>
                    <div className="flex justify-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#FAF5F0] border border-[#D4AF37]/50 text-[#631521]">
                        {isLoginFlow ? 'Số điện thoại đã đăng ký' : 'Số điện thoại chưa đăng ký'}
                      </span>
                    </div>
                    <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#2C201A]">
                      {isLoginFlow ? 'Xác Thực Hội Viên Đã Đăng Ký' : 'Xác Minh Đăng Ký Hội Viên Mới'}
                    </h1>
                    <p className="text-xs sm:text-sm text-[#6C5F54] max-w-md mx-auto leading-relaxed">
                      {phone ? (
                        <>
                          Hệ thống gửi 01 tin nhắn mã xác nhận Telegram cho số điện thoại{' '}
                          <strong className="text-[#631521] font-mono text-sm sm:text-base font-bold">
                            {formatMaskedPhone(phone)}
                          </strong>
                          . Quý khách điền mã 6 số bên dưới để hoàn tất.
                        </>
                      ) : (
                        'Vui lòng chọn đúng trạng thái số điện thoại (đã đăng ký hoặc chưa đăng ký) để nhận mã xác nhận qua Telegram.'
                      )}
                    </p>
                  </div>

                  {/* TRƯỜNG HỢP CHƯA CÓ SĐT: Dẫn rõ về 2 luồng tách biệt */}
                  {!phone ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Link
                        to="/uu-dai-hoi-vien?mode=login"
                        className="py-3 px-4 bg-[#631521] hover:bg-[#4A0D17] text-white rounded-[2px] text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-md"
                      >
                        <LogIn className="w-4 h-4 text-[#D4AF37]" />
                        <span>SĐT Đã Đăng Ký</span>
                      </Link>
                      <Link
                        to="/uu-dai-hoi-vien?mode=enroll"
                        className="py-3 px-4 bg-[#FAF5F0] hover:bg-[#F3E9DD] text-[#631521] border border-[#D4AF37]/60 rounded-[2px] text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>SĐT Chưa Đăng Ký</span>
                      </Link>
                    </div>
                  ) : sendingInitialOtp ? (
                    <div className="p-4 bg-[#FAF5F0] border border-[#D4AF37]/50 rounded-[4px] flex items-center gap-3">
                      <Loader2 className="w-5 h-5 text-[#631521] animate-spin shrink-0" />
                      <div className="text-xs text-[#2C201A]">
                        <span className="font-bold">Đang gửi mã xác nhận qua Telegram...</span>
                        <p className="text-[11px] text-[#8C7E74] mt-0.5">
                          Hệ thống đang phát 01 mã xác nhận 6 chữ số tới Telegram của Quý khách.
                        </p>
                      </div>
                    </div>
                  ) : telegramDelivered ? (
                    <div className="p-4 bg-gradient-to-r from-[#EDF8F1] to-[#FAF5F0] border border-[#27AE60]/40 rounded-[4px] space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#27AE60] text-white flex items-center justify-center shrink-0 shadow-sm">
                          <CheckCircle2 className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h2 className="text-xs sm:text-sm font-bold text-[#1B5E20] flex items-center gap-1.5">
                            Đã gửi mã xác nhận về Telegram!
                          </h2>
                          <p className="text-[11px] text-[#4A3F38] leading-relaxed mt-0.5">
                            Quý khách vui lòng mở tin nhắn từ <strong>@QuanNguyenSbot</strong> và nhập mã 6 số vào ô bên dưới.
                          </p>
                        </div>
                      </div>

                      <a
                        href={resolvedTelegramChatUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-4 bg-[#229ED9] hover:bg-[#1B81B3] text-white rounded-[2px] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-md hover:shadow-lg cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                        <span>Mở Xem Tin Nhắn Trên Telegram</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                      </a>
                    </div>
                  ) : (
                    <div className="p-4 bg-gradient-to-r from-[#F0F8FF] to-[#FAF5F0] border border-[#229ED9]/30 rounded-[4px] space-y-2.5">
                      <p className="text-[11px] text-[#4A3F38] text-center leading-relaxed">
                        Bấm nút bên dưới và chọn <strong>Start</strong> trên Telegram để nhận 01 tin nhắn mã xác nhận từ <strong>@QuanNguyenSbot</strong>.
                      </p>
                      <a
                        href={resolvedTelegramLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-4 bg-[#229ED9] hover:bg-[#1B81B3] text-white rounded-[2px] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-md hover:shadow-lg cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                        <span>Mở Telegram Nhận Mã Ngay</span>
                        <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                      </a>
                    </div>
                  )}

                  {/* THÔNG BÁO LỖI HOẶC GỬI LẠI THÀNH CÔNG */}
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-3 bg-[#FDF2F2] border border-[#F8B4B4] rounded-[2px] text-xs text-[#9B1C1C] flex items-center gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{error}</span>
                    </motion.div>
                  )}

                  {resendMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-3 bg-[#EDF8F1] border border-[#A7E5BF] rounded-[2px] text-xs text-[#0E7A3D] flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{resendMessage}</span>
                    </motion.div>
                  )}

                  {phone && (
                    <>
                      {/* FORM NHẬP 6 CHỮ SỐ */}
                      <form onSubmit={handleVerify} className="space-y-4">
                        <div>
                          <label className="block text-center text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-2">
                            Nhập mã xác nhận 6 chữ số
                          </label>
                          <div className="relative max-w-[280px] mx-auto">
                            <input
                              ref={inputRef}
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              autoComplete="one-time-code"
                              maxLength={6}
                              value={otp}
                              onChange={(e) => setOtp(sanitizeDigitsInput(e.target.value, 6))}
                              placeholder="••••••"
                              className="w-full py-3 text-center text-3xl font-mono tracking-[0.4em] bg-[#FAF8F5] text-[#1A1614] placeholder:text-[#8C7E74] caret-[#631521] border-2 border-[#D4AF37] rounded-[2px] focus:bg-white focus:border-[#631521] focus:outline-none transition-all shadow-inner"
                            />
                          </div>
                          <p className="text-[11px] text-center text-[#8C7E74] mt-1.5">
                            Mã có hiệu lực trong vòng <strong>5 phút</strong>
                          </p>
                        </div>

                        <button
                          type="submit"
                          disabled={loading || otp.length !== 6}
                          className="w-full py-3 bg-[#631521] hover:bg-[#4A0D17] text-white rounded-[2px] text-xs sm:text-sm font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {loading ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Đang xác thực mã...</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                              <span>
                                {isLoginFlow ? 'Xác Nhận & Đăng Nhập' : 'Xác Nhận & Hoàn Tất Đăng Ký'}
                              </span>
                            </>
                          )}
                        </button>
                      </form>

                      {/* HÀNH ĐỘNG PHỤ: GỬI LẠI MÃ & SỬA SỐ */}
                      <div className="pt-4 border-t border-[#F0EAE1] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                        <button
                          type="button"
                          disabled={resendCooldown > 0 || resending}
                          onClick={handleResendOtp}
                          className="inline-flex items-center gap-1.5 text-[#631521] font-semibold hover:underline disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {resending ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {resendCooldown > 0
                              ? `Gửi lại mã Telegram (${resendCooldown}s)`
                              : 'Gửi lại mã xác nhận qua Telegram'}
                          </span>
                        </button>

                        <Link
                          to={backRegisterUrl}
                          className="text-[#8C7E74] hover:text-[#2C201A] transition-colors"
                        >
                          Đổi số điện thoại khác
                        </Link>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            ) : (
              /* MÀN HÌNH HOÀN TẤT (PHÂN BIỆT ĐĂNG NHẬP HỘI VIÊN CŨ VS ĐĂNG KÝ MỚI) */
              <motion.div
                key="success-card"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white border-2 border-[#D4AF37] rounded-[4px] shadow-2xl overflow-hidden text-center"
              >
                {/* Banner Hoàng Gia */}
                <div className="bg-[#631521] text-white p-6 relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-[#D4AF37]/10 rounded-full blur-2xl pointer-events-none" />
                  <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] text-[#D4AF37] mb-3">
                    <Crown className="w-8 h-8" />
                  </div>
                  <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-[#D4AF37] block mb-1">
                    {isLoginFlow ? 'Xác Thực Thành Công' : 'Đăng Ký Thành Công'}
                  </span>
                  <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white leading-tight">
                    {isLoginFlow ? 'Chào Mừng Quý Hội Viên!' : 'Chào Mừng Hội Viên Mới!'}
                  </h1>
                  <p className="text-xs sm:text-sm text-white/80 mt-1 max-w-sm mx-auto">
                    Số điện thoại <span className="font-mono font-bold text-[#D4AF37]">{phone}</span> đã
                    {isLoginFlow
                      ? ' đăng nhập phiên Hội viên thành công.'
                      : ' được đăng ký và kích hoạt Hội viên thành công.'}
                  </p>
                </div>

                {/* Chi tiết đặc quyền */}
                <div className="p-6 sm:p-8 space-y-6">
                  <div className="bg-[#FAF5F0] border border-[#D4AF37]/50 rounded-[4px] p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-[#E8DFD5] pb-3">
                      <div className="text-left">
                        <span className="text-[10px] uppercase font-bold text-[#8C7E74] tracking-wider block">
                          Chủ tài khoản Hội viên
                        </span>
                        <strong className="text-sm sm:text-base font-serif text-[#2C201A]">
                          {displayMemberName}
                        </strong>
                      </div>
                      <TierBadge tier={successMember.tier || 'MEMBER'} size="md" />
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-left">
                      <div className="p-2.5 bg-white rounded-[2px] border border-[#E8DFD5]">
                        <span className="text-[10px] uppercase text-[#8C7E74] font-semibold block">
                          Điểm tích lũy
                        </span>
                        <span className="text-base font-serif font-bold text-[#631521]">
                          {displayPointsBalance} Điểm
                        </span>
                        <span className="text-[9.5px] text-[#8C7E74] block mt-0.5">
                          100.000đ = 1 điểm
                        </span>
                      </div>

                      <div className="p-2.5 bg-white rounded-[2px] border border-[#E8DFD5]">
                        <span className="text-[10px] uppercase text-[#8C7E74] font-semibold block">
                          Đặc quyền chiết khấu
                        </span>
                        <span className="text-base font-serif font-bold text-[#631521]">
                          Đến 15%
                        </span>
                        <span className="text-[9.5px] text-[#8C7E74] block mt-0.5">
                          Thăng hạng tự động
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Danh sách quyền lợi */}
                  <div className="space-y-2 text-left">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#4A3F38] flex items-center gap-1.5">
                      <Gift className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>Đặc quyền Hội viên QuanNguyenS:</span>
                    </div>

                    <div className="space-y-1.5 text-xs text-[#4A3F38]">
                      <div className="flex items-center gap-2 p-2 bg-[#FAF8F5] rounded-[2px] border border-[#E8DFD5]">
                        <Check className="w-3.5 h-3.5 text-[#0E7A3D] shrink-0" />
                        <span>Tặng Voucher sinh nhật theo hạng Hội viên khi đến tháng sinh</span>
                      </div>
                      <div className="flex items-center gap-2 p-2 bg-[#FAF8F5] rounded-[2px] border border-[#E8DFD5]">
                        <Check className="w-3.5 h-3.5 text-[#0E7A3D] shrink-0" />
                        <span>Cộng dồn ưu đãi giảm thêm <strong>10%</strong> khi thanh toán VietQR</span>
                      </div>
                      <div className="flex items-center gap-2 p-2 bg-[#FAF8F5] rounded-[2px] border border-[#E8DFD5]">
                        <Check className="w-3.5 h-3.5 text-[#0E7A3D] shrink-0" />
                        <span>Đổi điểm nhận Voucher <strong>50.000đ</strong> (10 điểm = 50.000đ)</span>
                      </div>
                    </div>
                  </div>

                  {/* Nút điều hướng tiếp theo */}
                  <div className="space-y-2.5 pt-2">
                    {hasCartItems ? (
                      <Link
                        to="/checkout"
                        className="w-full py-3 bg-[#631521] hover:bg-[#7D1B2A] text-white rounded-[2px] text-xs sm:text-sm font-bold uppercase tracking-widest transition-colors flex items-center justify-center gap-2 shadow-md cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                        <span>Quay Lại Thanh Toán & Áp Dụng Ưu Đãi Ngay</span>
                      </Link>
                    ) : (
                      <Link
                        to="/"
                        className="w-full py-3 bg-[#631521] hover:bg-[#4A0D17] text-white rounded-[2px] text-xs sm:text-sm font-bold uppercase tracking-widest transition-colors flex items-center justify-center gap-2 shadow-md cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                        <span>Khám Phá BST Pijama & Mua Sắm Ngay</span>
                      </Link>
                    )}

                    <Link
                      to="/hoi-vien"
                      className="w-full py-2.5 bg-[#FAF5F0] hover:bg-[#F5EBE1] text-[#631521] border border-[#D4AF37]/50 rounded-[2px] text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Xem Bảng Quyền Lợi & Hạng Hội Viên</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <Section12Footer />
    </div>
  )
}
