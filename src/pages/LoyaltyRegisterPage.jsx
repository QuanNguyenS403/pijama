import React, { useState, useEffect } from 'react'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import {
  Phone,
  User,
  Sparkles,
  Crown,
  AlertCircle,
  Info,
  Loader2,
  ArrowRight,
  LogIn,
  UserPlus,
} from 'lucide-react'
import Header from '../components/layout/Header'
import Section12Footer from '../components/sections/Section12Footer'
import CartDrawer from '../components/cart/CartDrawer'
import { sanitizePhoneInput } from '../lib/phoneInput'

export default function LoyaltyRegisterPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [cartOpen, setCartOpen] = useState(false)

  const initialModeFromUrl = searchParams.get('mode') === 'login' ? 'login' : 'enroll'
  const initialPhoneFromUrl = sanitizePhoneInput(searchParams.get('phone') || '')

  const [mode, setMode] = useState(initialModeFromUrl) // 'enroll' (chưa đăng ký) | 'login' (đã đăng ký)
  const [phone, setPhone] = useState(initialPhoneFromUrl)
  const [fullName, setFullName] = useState('')
  const [consentTerms, setConsentTerms] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [switchNotice, setSwitchNotice] = useState(null)

  // Đồng bộ tab nếu query param ?mode= hoặc ?phone= thay đổi
  useEffect(() => {
    const urlMode = searchParams.get('mode') === 'login' ? 'login' : 'enroll'
    setMode(urlMode)
    const urlPhone = sanitizePhoneInput(searchParams.get('phone') || '')
    if (urlPhone) {
      setPhone(urlPhone)
    }
  }, [searchParams])

  useEffect(() => {
    document.title =
      mode === 'login'
        ? 'Đăng Nhập Hội Viên (SĐT Đã Đăng Ký) — QuanNguyenS Privileged Club'
        : 'Đăng Ký Ưu Đãi Hội Viên (SĐT Chưa Đăng Ký) — QuanNguyenS Privileged Club'
    window.scrollTo({ top: 0, behavior: 'instant' })

    // Chỉ tự điền thông tin từ checkout khi ở luồng đăng ký mới và chưa có dữ liệu
    try {
      const savedCheckout = JSON.parse(localStorage.getItem('qns_checkout_customer_info') || 'null')
      if (savedCheckout) {
        if (!phone && savedCheckout.phone) setPhone(sanitizePhoneInput(savedCheckout.phone))
        if (mode === 'enroll' && !fullName && savedCheckout.fullName) setFullName(savedCheckout.fullName)
      }
    } catch {}
  }, [mode])

  const handleSelectMode = (nextMode) => {
    setMode(nextMode)
    setError(null)
    setSwitchNotice(null)
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('mode', nextMode)
    setSearchParams(nextParams, { replace: true })
  }

  const handleSubmit = async (e) => {
    e?.preventDefault()
    setError(null)
    setSwitchNotice(null)

    const cleanPhone = phone.trim()
    if (!cleanPhone || cleanPhone.length < 9) {
      setError('Vui lòng nhập số điện thoại di động hợp lệ (10 chữ số).')
      return
    }

    const cleanName = fullName.trim()
    if (mode === 'enroll') {
      if (!cleanName || cleanName.length < 2) {
        setError('Vui lòng nhập họ và tên của Quý khách (tối thiểu 2 ký tự).')
        return
      }
      if (!consentTerms) {
        setError('Vui lòng đồng ý với Điều khoản Hội viên để tiếp tục.')
        return
      }
    }

    const purpose = mode === 'login' ? 'login' : 'enrollment'
    setLoading(true)

    try {
      const requestBody =
        purpose === 'login'
          ? { phone: cleanPhone, purpose: 'login' }
          : { phone: cleanPhone, fullName: cleanName, purpose: 'enrollment' }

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
          const nextParams = new URLSearchParams(searchParams)
          nextParams.set('mode', 'login')
          setSearchParams(nextParams, { replace: true })
          setSwitchNotice(
            'Số điện thoại này đã đăng ký Hội viên. Hệ thống đã chuyển sang mục "Đăng Nhập" — Quý khách bấm nút bên dưới để nhận mã xác nhận qua Telegram.'
          )
          return
        }

        if (data.errorCode === 'MEMBER_NOT_FOUND') {
          setMode('enroll')
          const nextParams = new URLSearchParams(searchParams)
          nextParams.set('mode', 'enroll')
          setSearchParams(nextParams, { replace: true })
          setSwitchNotice(
            'Số điện thoại này chưa đăng ký Hội viên. Hệ thống đã chuyển sang mục "Đăng Ký" — Quý khách vui lòng nhập Họ và tên rồi bấm nhận mã xác nhận.'
          )
          return
        }

        setError(data.error || 'Không thể gửi mã xác nhận lúc này. Vui lòng thử lại sau.')
        return
      }

      const payload = {
        phone: data.phone || cleanPhone,
        fullName: purpose === 'enrollment' ? cleanName : '',
        purpose,
        verificationId: data.verificationId || '',
        telegramUrl: data.telegramUrl || '',
        deliveredDirectly: Boolean(data.deliveredDirectly),
      }

      try {
        sessionStorage.setItem('qns_pending_loyalty_verification', JSON.stringify(payload))
      } catch {}

      const verifyParams = new URLSearchParams({
        phone: payload.phone,
        purpose,
      })
      if (payload.fullName) verifyParams.set('name', payload.fullName)
      if (payload.verificationId) verifyParams.set('v', payload.verificationId)
      if (payload.telegramUrl) verifyParams.set('tg', payload.telegramUrl)
      if (payload.deliveredDirectly) verifyParams.set('delivered', '1')

      navigate(`/xac-minh-hoi-vien?${verifyParams.toString()}`, {
        state: payload,
      })
    } catch {
      setError('Lỗi kết nối máy chủ. Quý khách vui lòng kiểm tra đường truyền và thử lại.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#2C201A] flex flex-col font-sans">
      <Header onCartOpen={() => setCartOpen(true)} />
      <CartDrawer isOpen={cartOpen} onClose={() => setCartOpen(false)} />

      <main className="flex-1 pt-24 pb-12 sm:pt-28 sm:pb-16 px-4 sm:px-6">
        <div className="max-w-xl mx-auto">
          {/* Header Giới Thiệu */}
          <div className="text-center mx-auto mb-8 sm:mb-10 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF5F0] border border-[#D4AF37]/50 text-[#631521] text-[11px] font-bold uppercase tracking-[0.2em]">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>QuanNguyenS Privileged Club</span>
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold text-[#2C201A] leading-tight">
              {mode === 'login' ? 'Đăng Nhập Ưu Đãi Hội Viên' : 'Đăng Ký Nhận Ưu Đãi Hội Viên'}
            </h1>
          </div>

          {/* FORM TÁCH BIỆT SĐT CHƯA ĐĂNG KÝ VS ĐÃ ĐĂNG KÝ */}
          <div className="bg-white border border-[#E8DFD5] rounded-[4px] shadow-xl overflow-hidden relative">
            {/* 2 Tab Tách Biệt Rõ Ràng */}
            <div className="grid grid-cols-2 border-b border-[#E8DFD5] bg-[#FAF5F0]">
              <button
                type="button"
                onClick={() => handleSelectMode('enroll')}
                className={`py-3.5 px-3 text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border-b-2 ${
                  mode === 'enroll'
                    ? 'bg-white text-[#631521] border-[#631521]'
                    : 'text-[#6C5F54] border-transparent hover:text-[#2C201A]'
                }`}
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Đăng Ký</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('login')}
                className={`py-3.5 px-3 text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 cursor-pointer border-b-2 ${
                  mode === 'login'
                    ? 'bg-white text-[#631521] border-[#631521]'
                    : 'text-[#6C5F54] border-transparent hover:text-[#2C201A]'
                }`}
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Đăng Nhập</span>
              </button>
            </div>

            <div className="p-6 sm:p-8">
              {/* Tiêu đề phụ theo Tab */}
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#F0EAE1]">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-full bg-[#631521]/10 text-[#631521] flex items-center justify-center">
                    <Crown className="w-4 h-4" />
                  </div>
                  <span className="font-serif font-bold text-base text-[#2C201A] leading-tight">
                    {mode === 'login' ? 'Xác Thực Hội Viên Đã Đăng Ký' : 'Đăng Ký Hội Viên Mới'}
                  </span>
                </div>
              </div>

              {switchNotice && (
                <div className="mb-5 p-3.5 bg-[#FFFBEB] border border-[#FCD34D] rounded-[2px] text-xs text-[#92400E] flex items-start gap-2 leading-relaxed">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                  <span>{switchNotice}</span>
                </div>
              )}

              {error && (
                <div className="mb-5 p-3.5 bg-[#FDF2F2] border border-[#F8B4B4] rounded-[2px] text-xs text-[#9B1C1C] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Họ và tên: CHỈ hiện khi SĐT chưa đăng ký */}
                {mode === 'enroll' && (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                      Họ và tên của Quý khách <span className="text-[#631521]">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#8C7E74] absolute left-3.5 top-3" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ví dụ: Nguyễn Phương Mai"
                        className="w-full pl-10 pr-3.5 py-2.5 bg-[#FAF8F5] text-[#1A1614] placeholder:text-[#8C7E74] caret-[#631521] border border-[#E8DFD5] text-base sm:text-sm rounded-[2px] focus:bg-white focus:border-[#631521] focus:outline-none transition-all"
                      />
                    </div>
                  </div>
                )}

                {/* Số điện thoại */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#4A3F38] mb-1.5">
                    {mode === 'login' ? 'Số điện thoại đã đăng ký Hội viên' : 'Số điện thoại di động'}{' '}
                    <span className="text-[#631521]">*</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#8C7E74] absolute left-3.5 top-3" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="tel"
                      maxLength={16}
                      required
                      value={phone}
                      onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                      placeholder="0901 234 567"
                      className="w-full pl-10 pr-3.5 py-2.5 bg-[#FAF8F5] text-[#1A1614] placeholder:text-[#8C7E74] caret-[#631521] border border-[#E8DFD5] text-base sm:text-sm rounded-[2px] focus:bg-white focus:border-[#631521] focus:outline-none font-mono transition-all"
                    />
                  </div>
                </div>

                {/* Điều khoản & Cam kết tuổi: CHỈ hiện khi đăng ký mới */}
                {mode === 'enroll' && (
                  <div className="pt-1">
                    <label className="flex items-start gap-2.5 text-xs text-[#4A3F38] cursor-pointer leading-relaxed">
                      <input
                        type="checkbox"
                        checked={consentTerms}
                        onChange={(e) => setConsentTerms(e.target.checked)}
                        className="mt-0.5 rounded-[2px] text-[#631521] focus:ring-[#631521] shrink-0"
                      />
                      <span>
                        Tôi đồng ý với{' '}
                        <Link
                          to="/chinh-sach?tab=loyalty"
                          target="_blank"
                          className="text-[#631521] underline font-semibold"
                        >
                          Điều khoản Hội viên QuanNguyenS
                        </Link>{' '}
                        và xác nhận tôi từ đủ 16 tuổi trở lên.
                      </span>
                    </label>
                  </div>
                )}

                {/* Nút gửi mã xác nhận */}
                <button
                  type="submit"
                  disabled={
                    loading ||
                    !phone ||
                    (mode === 'enroll' && (!fullName || !consentTerms))
                  }
                  className="w-full py-3.5 bg-[#631521] hover:bg-[#4A0D17] text-white rounded-[2px] text-xs sm:text-sm font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang gửi mã xác nhận Telegram...</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {mode === 'login'
                          ? 'Nhận Mã Xác Nhận Đăng Nhập'
                          : 'Nhận Mã Xác Nhận Đăng Ký'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-[#F0EAE1] text-center text-xs text-[#8C7E74]">
                <Link
                  to="/hoi-vien"
                  className="text-[#631521] font-semibold hover:underline"
                >
                  ← Xem bảng quyền lợi các hạng Hội viên
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Section12Footer />
    </div>
  )
}
