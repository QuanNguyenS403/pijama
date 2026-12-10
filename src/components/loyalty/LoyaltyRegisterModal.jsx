import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Phone, User, AlertCircle, Info, Loader2, UserPlus, LogIn } from 'lucide-react'
import { TierBadge } from './LoyaltyBadges'
import { sanitizePhoneInput } from '../../lib/phoneInput'

export default function LoyaltyRegisterModal({
  isOpen,
  onClose,
  onSuccess,
  initialMode = 'enroll',
  initialPhone = '',
  initialName = '',
  initialEmail = '',
}) {
  const [mode, setMode] = useState(initialMode === 'login' ? 'login' : 'enroll') // 'enroll' | 'login'
  const [fullName, setFullName] = useState(initialName)
  const [phone, setPhone] = useState(() => sanitizePhoneInput(initialPhone))
  const [email, setEmail] = useState(initialEmail)
  const [combinedConsent, setCombinedConsent] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [switchNotice, setSwitchNotice] = useState(null)

  useEffect(() => {
    if (!isOpen) return
    const nextMode = initialMode === 'login' ? 'login' : 'enroll'
    setMode(nextMode)
    setError(null)
    setSwitchNotice(null)

    if (initialName && !fullName) setFullName(initialName)
    if (initialPhone && !phone) setPhone(sanitizePhoneInput(initialPhone))
    if (initialEmail && !email) setEmail(initialEmail)

    try {
      const savedCheckout = JSON.parse(localStorage.getItem('qns_checkout_customer_info') || 'null')
      if (savedCheckout) {
        if (savedCheckout.phone && !phone && !initialPhone) setPhone(sanitizePhoneInput(savedCheckout.phone))
        if (nextMode === 'enroll' && savedCheckout.fullName && !fullName && !initialName) {
          setFullName(savedCheckout.fullName)
        }
        if (nextMode === 'enroll' && savedCheckout.email && !email && !initialEmail) {
          setEmail(savedCheckout.email)
        }
      }
    } catch {}

    if ((!initialName || !initialPhone || !initialEmail) && typeof fetch === 'function') {
      fetch('/api/auth/me', { credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const u = d?.user || d?.account
          if (u) {
            if (u.phone && !phone) setPhone(sanitizePhoneInput(u.phone))
            if (nextMode === 'enroll' && u.fullName && !fullName) setFullName(u.fullName)
            if (nextMode === 'enroll' && u.email && !email) setEmail(u.email)
          }
        })
        .catch(() => {})
    }
  }, [isOpen, initialMode, initialName, initialPhone, initialEmail])

  useEffect(() => {
    if (initialPhone) setPhone(sanitizePhoneInput(initialPhone))
  }, [initialPhone])

  if (!isOpen) return null

  const resetForm = () => {
    setError(null)
    setSwitchNotice(null)
    setLoading(false)
  }

  const handleClose = () => {
    resetForm()
    onClose()
  }

  const handleSwitchTab = (nextMode) => {
    setMode(nextMode)
    setError(null)
    setSwitchNotice(null)
  }

  const handleSendOtp = async (e) => {
    e?.preventDefault()
    setError(null)
    setSwitchNotice(null)

    const cleanPhone = phone.trim()
    if (!cleanPhone || cleanPhone.length < 9) {
      setError('Vui lòng nhập số điện thoại di động hợp lệ (10 chữ số).')
      return
    }

    const cleanName = fullName.trim()
    const cleanEmail = email.trim()

    if (mode === 'enroll') {
      if (!cleanName || cleanName.length < 2) {
        setError('Vui lòng nhập họ và tên của quý khách.')
        return
      }
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Địa chỉ Email không đúng định dạng.')
        return
      }
      if (!combinedConsent) {
        setError('Vui lòng xác nhận đồng ý với Điều khoản Hội viên và độ tuổi từ 16 trở lên.')
        return
      }
    }

    setLoading(true)
    try {
      const purpose = mode === 'login' ? 'login' : 'enrollment'
      const requestBody =
        purpose === 'login'
          ? { phone: cleanPhone, purpose: 'login' }
          : {
              phone: cleanPhone,
              email: cleanEmail || undefined,
              fullName: cleanName,
              purpose: 'enrollment',
            }

      const res = await fetch('/api/loyalty/phone/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(requestBody),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        if (data.errorCode === 'ALREADY_MEMBER') {
          setMode('login')
          setSwitchNotice(
            'Số điện thoại này đã đăng ký Hội viên. Hệ thống đã chuyển sang mục "Đăng Nhập" — Quý khách bấm nút bên dưới để nhận mã xác nhận.'
          )
          setLoading(false)
          return
        }
        if (data.errorCode === 'MEMBER_NOT_FOUND') {
          setMode('enroll')
          setSwitchNotice(
            'Số điện thoại này chưa đăng ký Hội viên. Hệ thống đã chuyển sang mục "Đăng Ký" — Quý khách vui lòng nhập Họ và tên rồi bấm nhận mã xác nhận.'
          )
          setLoading(false)
          return
        }

        setError(data.error || 'Không thể gửi mã xác nhận. Vui lòng thử lại sau.')
        setLoading(false)
        return
      }

      const payload = {
        phone: data.phone || cleanPhone,
        fullName: purpose === 'enrollment' ? cleanName : '',
        verificationId: data.verificationId || '',
        telegramUrl: data.telegramUrl || '',
        deliveredDirectly: Boolean(data.deliveredDirectly),
        purpose,
      }
      try {
        sessionStorage.setItem('qns_pending_loyalty_verification', JSON.stringify(payload))
      } catch {}

      const searchParams = new URLSearchParams({
        phone: payload.phone,
        purpose,
      })
      if (payload.fullName) searchParams.set('name', payload.fullName)
      if (payload.verificationId) searchParams.set('v', payload.verificationId)
      if (payload.telegramUrl) searchParams.set('tg', payload.telegramUrl)
      if (payload.deliveredDirectly) searchParams.set('delivered', '1')

      window.location.href = `/xac-minh-hoi-vien?${searchParams.toString()}`
      return
    } catch {
      setError('Lỗi kết nối máy chủ. Vui lòng kiểm tra lại đường truyền internet.')
    } finally {
      setLoading(false)
    }
  }

  const modalContent = (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className="bg-white text-[#2C201A] w-full max-w-[420px] rounded-[4px] border border-[#D4AF37]/50 shadow-2xl overflow-hidden relative my-auto flex flex-col"
        >
          {/* Header */}
          <div className="bg-[#2C201A] text-white px-5 py-4 relative shrink-0">
            <button
              onClick={handleClose}
              className="absolute top-3.5 right-3.5 text-white/60 hover:text-white transition-colors cursor-pointer"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2.5">
              <TierBadge tier="MEMBER" size="sm" />
              <div>
                <span className="text-[9.5px] uppercase font-bold tracking-[0.2em] text-[#D4AF37] block">
                  QuanNguyenS Privileged
                </span>
                <h3 className="font-serif text-base font-bold text-white leading-tight">
                  {mode === 'login' ? 'Đăng Nhập Hội Viên' : 'Đăng Ký Hội Viên Mới'}
                </h3>
              </div>
            </div>
          </div>

          {/* 2 Tab phân tách rõ ràng */}
          <div className="grid grid-cols-2 border-b border-[#E8DFD5] bg-[#FAF5F0]">
            <button
              type="button"
              onClick={() => handleSwitchTab('enroll')}
              className={`py-2.5 px-2 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer border-b-2 ${
                mode === 'enroll'
                  ? 'bg-white text-[#631521] border-[#631521]'
                  : 'text-[#6C5F54] border-transparent hover:text-[#2C201A]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Đăng Ký</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('login')}
              className={`py-2.5 px-2 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer border-b-2 ${
                mode === 'login'
                  ? 'bg-white text-[#631521] border-[#631521]'
                  : 'text-[#6C5F54] border-transparent hover:text-[#2C201A]'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Đăng Nhập</span>
            </button>
          </div>

          {/* Form Content */}
          <div className="p-5">
            {switchNotice && (
              <div className="mb-4 p-3 bg-[#FFFBEB] border border-[#FCD34D] rounded-[2px] text-xs text-[#92400E] flex items-start gap-2 leading-relaxed">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                <span>{switchNotice}</span>
              </div>
            )}

            {error && (
              <div className="mb-4 p-3 bg-[#FDF2F2] border border-[#F8B4B4] rounded-[2px] text-xs text-[#9B1C1C] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSendOtp} className="space-y-3.5">
              {mode === 'enroll' && (
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A3F38] mb-1">
                    Họ và tên <span className="text-[#631521]">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-[#8C7E74] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      autoFocus
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ví dụ: Nguyễn Phương Mai"
                      className="w-full pl-8 pr-3 py-2 bg-[#FAF8F5] text-[#1A1614] placeholder:text-[#8C7E74] caret-[#631521] border border-[#E8DFD5] text-base sm:text-sm rounded-[2px] focus:bg-white focus:border-[#631521] outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#4A3F38] mb-1">
                  {mode === 'login' ? 'Số điện thoại đã đăng ký' : 'Số điện thoại'}{' '}
                  <span className="text-[#631521]">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-[#8C7E74] absolute left-3 top-2.5" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="tel"
                    maxLength={16}
                    required
                    autoFocus={mode === 'login'}
                    value={phone}
                    onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                    placeholder="0901 234 567"
                    className="w-full pl-8 pr-3 py-2 bg-[#FAF8F5] text-[#1A1614] placeholder:text-[#8C7E74] caret-[#631521] border border-[#E8DFD5] text-base sm:text-sm rounded-[2px] focus:bg-white focus:border-[#631521] outline-none font-mono"
                  />
                </div>
              </div>

              {mode === 'enroll' && (
                <div className="pt-0.5">
                  <label className="flex items-start gap-2 text-[11px] text-[#4A3F38] cursor-pointer leading-relaxed">
                    <input
                      type="checkbox"
                      checked={combinedConsent}
                      onChange={(e) => setCombinedConsent(e.target.checked)}
                      className="mt-0.5 rounded-[2px] text-[#631521] focus:ring-[#631521] shrink-0"
                    />
                    <span>
                      Tôi đồng ý với{' '}
                      <a
                        href="/chinh-sach?tab=loyalty"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#631521] underline font-semibold"
                      >
                        Điều khoản Hội viên
                      </a>{' '}
                      và xác nhận từ đủ 16 tuổi trở lên. <span className="text-[#631521]">*</span>
                    </span>
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !phone || (mode === 'enroll' && (!fullName || !combinedConsent))}
                className="w-full py-2.5 mt-2 bg-[#631521] hover:bg-[#4A0D17] text-white rounded-[2px] text-xs font-bold uppercase tracking-widest transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>
                    {mode === 'login' ? 'Gửi Mã Xác Nhận Đăng Nhập' : 'Gửi Mã Xác Nhận Đăng Ký'}
                  </span>
                )}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  )
  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent
}
