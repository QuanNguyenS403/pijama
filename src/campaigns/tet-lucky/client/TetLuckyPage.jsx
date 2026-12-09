import { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Sparkles,
  Gift,
  Check,
  Copy,
  AlertCircle,
  Loader2,
  ArrowRight,
  Lock,
  Ticket,
  PartyPopper,
  Home,
} from 'lucide-react'

/**
 * [SEASONAL MINI-PROJECT: TET-LUCKY] — Giao diện Frontend Độc Lập 100%
 * - Không import bất kỳ component, store, hook, auth client hay data nào của website chính.
 * - Mọi gọi API dùng `credentials: 'omit'` để tách rời hoàn toàn khỏi cookie/session đăng nhập của web chính.
 */

const STORAGE_KEY_PENDING_CLAIM = 'qns_tet_pending_claim_v1'
const NUMBERS_1_TO_10 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

const PRIZE_PRODUCTS = [
  {
    value: 'Galaxia Set',
    name: 'Galaxia Set',
    subtitle: 'Caro Navy · Pijama Thiết Kế Cổ V',
    image: '/images/classic-set-navy-main.jpg',
  },
  {
    value: 'Feliz Set',
    name: 'Feliz Set',
    subtitle: 'Sắc Đỏ Quyến Rũ · Phong Cách Châu Âu',
    image: '/images/classic-set-red-main.jpg',
  },
]

function savePendingClaim(payload) {
  try {
    sessionStorage.setItem(STORAGE_KEY_PENDING_CLAIM, JSON.stringify(payload))
  } catch (_) {}
}

function loadPendingClaim() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY_PENDING_CLAIM)
    if (!raw) return null
    return JSON.parse(raw)
  } catch (_) {
    return null
  }
}

function clearPendingClaim() {
  try {
    sessionStorage.removeItem(STORAGE_KEY_PENDING_CLAIM)
  } catch (_) {}
}

function postTetApi(path, body) {
  return fetch(`/api/tet-lucky${path}`, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export default function TetLuckyPage() {
  const navigate = useNavigate()

  // Step state: 'GATE' | 'PICK' | 'COUNTDOWN' | 'RESULT'
  const [step, setStep] = useState('GATE')
  const [isRestoringSession, setIsRestoringSession] = useState(true)

  // Bước 1: Access Gate
  const [gateName, setGateName] = useState('')
  const [gatePasscode, setGatePasscode] = useState('')
  const [gateError, setGateError] = useState('')
  const [isVerifyingCode, setIsVerifyingCode] = useState(false)

  // Phiên chơi chỉ giữ trong React state — mật mã CHƯA vô hiệu hóa cho tới khi hết 10 giây
  const [playToken, setPlayToken] = useState('')
  const [passcodeDisplay, setPasscodeDisplay] = useState('')

  // Bước 2: Chọn 2/10 số & Đếm ngược đúng 10 giây
  const [pickedNumbers, setPickedNumbers] = useState([])
  const [pickHint, setPickHint] = useState('')
  const [pickError, setPickError] = useState('')
  const [isStartingDraw, setIsStartingDraw] = useState(false)

  const [countdownSeconds, setCountdownSeconds] = useState(10)
  const [countdownProgress, setCountdownProgress] = useState(0)
  const [rollingPair, setRollingPair] = useState([3, 8])
  const [isRevealing, setIsRevealing] = useState(false)
  const [countdownError, setCountdownError] = useState('')

  // Bước 3 & 4: Kết quả & Form nhận thưởng
  const [result, setResult] = useState(null)
  const [formName, setFormName] = useState('')
  const [formPhone, setFormPhone] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formAddress, setFormAddress] = useState('')
  const [selectedProduct, setSelectedProduct] = useState('')
  const [claimError, setClaimError] = useState('')
  const [isSubmittingClaim, setIsSubmittingClaim] = useState(false)
  const [claimSuccess, setClaimSuccess] = useState(false)
  const [copiedVoucher, setCopiedVoucher] = useState(false)

  const countdownTimerRef = useRef(null)
  const rollingTimerRef = useRef(null)
  const redirectTimerRef = useRef(null)
  const revealTriggeredRef = useRef(false)

  useEffect(() => {
    document.title = 'Thử Vận May Đầu Xuân | QuanNguyenS'
    return () => {
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current)
      if (rollingTimerRef.current) clearInterval(rollingTimerRef.current)
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current)
    }
  }, [])

  // Khôi phục màn hình điền form nếu khách lỡ reload ngay sau khi thấy kết quả trúng thưởng
  useEffect(() => {
    let cancelled = false
    async function restoreIfPending() {
      const saved = loadPendingClaim()
      if (!saved?.result?.claimToken) {
        if (!cancelled) setIsRestoringSession(false)
        return
      }
      try {
        const res = await postTetApi('/claim-status', { claimToken: saved.result.claimToken })
        const data = await res.json().catch(() => ({}))
        if (!cancelled && res.ok && data?.success && data?.active) {
          setResult({
            ...saved.result,
            tier: data.tier,
            matchCount: data.matchCount,
            pickedNumbers: data.pickedNumbers,
            winningNumbers: data.winningNumbers,
            matchedNumbers: data.matchedNumbers,
            voucherCode: data.voucherCode,
          })
          setGateName(saved.customerName || '')
          setFormName(saved.customerName || '')
          setStep('RESULT')
        } else {
          clearPendingClaim()
        }
      } catch (_) {
        if (!cancelled && saved?.result?.claimToken) {
          setResult(saved.result)
          setGateName(saved.customerName || '')
          setFormName(saved.customerName || '')
          setStep('RESULT')
        }
      } finally {
        if (!cancelled) setIsRestoringSession(false)
      }
    }
    restoreIfPending()
    return () => {
      cancelled = true
    }
  }, [])

  async function handleVerifyGate(e) {
    e.preventDefault()
    setGateError('')

    const cleanName = gateName.trim()
    const cleanCode = gatePasscode.trim()
    if (cleanName.length < 2) {
      setGateError('Cậu vui lòng nhập đầy đủ Họ và tên nhé!')
      return
    }
    if (!cleanCode) {
      setGateError('Cậu vui lòng nhập Mật mã gồm 2 chữ trên Card Thank You nhé!')
      return
    }

    setIsVerifyingCode(true)
    try {
      const res = await postTetApi('/verify-code', {
        customerName: cleanName,
        passcode: cleanCode,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setGateError(data.error || 'Mật mã không hợp lệ. Cậu kiểm tra lại giúp shop nha!')
        return
      }

      setPlayToken(data.playToken)
      setPasscodeDisplay(data.passcodeDisplay || cleanCode)
      setFormName(cleanName)
      setPickedNumbers([])
      setPickHint('')
      setPickError('')
      setStep('PICK')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (_) {
      setGateError('Không thể kết nối máy chủ. Cậu kiểm tra mạng và thử lại nha!')
    } finally {
      setIsVerifyingCode(false)
    }
  }

  function handleToggleNumber(num) {
    setPickError('')
    setPickHint('')

    if (pickedNumbers.includes(num)) {
      setPickedNumbers((prev) => prev.filter((n) => n !== num))
      return
    }

    if (pickedNumbers.length >= 2) {
      setPickHint('Cậu đã chọn đủ 2 con số may mắn. Chạm lại vào một số đã chọn nếu muốn đổi nha!')
      return
    }

    setPickedNumbers((prev) => [...prev, num].sort((a, b) => a - b))
  }

  async function handleClickHoiHop() {
    if (pickedNumbers.length !== 2 || isStartingDraw) return
    setPickError('')
    setCountdownError('')
    setIsStartingDraw(true)

    try {
      const res = await postTetApi('/start-draw', {
        playToken,
        pickedNumbers,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setPickError(data.error || 'Chưa thể bắt đầu lượt quay. Cậu vui lòng thử lại nha!')
        if (data.code === 'PASSCODE_ALREADY_USED' || data.code === 'INVALID_PLAY_TOKEN') {
          setPlayToken('')
        }
        return
      }

      const durationMs = Number(data.countdownMs) > 0 ? Number(data.countdownMs) : 10000
      startCountdownTimer(data.drawId, durationMs)
    } catch (_) {
      setPickError('Kết nối đang gián đoạn. Mật mã của cậu vẫn còn nguyên hiệu lực, hãy thử lại nhé!')
    } finally {
      setIsStartingDraw(false)
    }
  }

  function startCountdownTimer(drawId, durationMs) {
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current)
    if (rollingTimerRef.current) clearInterval(rollingTimerRef.current)
    revealTriggeredRef.current = false

    const startTime = Date.now()
    const targetEndTime = startTime + durationMs

    setCountdownSeconds(Math.ceil(durationMs / 1000))
    setCountdownProgress(0)
    setIsRevealing(false)
    setStep('COUNTDOWN')
    window.scrollTo({ top: 0, behavior: 'smooth' })

    rollingTimerRef.current = setInterval(() => {
      const a = Math.floor(Math.random() * 10) + 1
      let b = Math.floor(Math.random() * 9) + 1
      if (b >= a) b += 1
      setRollingPair([a, b])
    }, 95)

    countdownTimerRef.current = setInterval(() => {
      const now = Date.now()
      const elapsed = now - startTime
      const remaining = Math.max(0, targetEndTime - now)
      const ratio = Math.min(1, elapsed / durationMs)

      setCountdownProgress(ratio)
      setCountdownSeconds(Math.ceil(remaining / 1000))

      if (remaining <= 0 && !revealTriggeredRef.current) {
        revealTriggeredRef.current = true
        clearInterval(countdownTimerRef.current)
        clearInterval(rollingTimerRef.current)
        countdownTimerRef.current = null
        rollingTimerRef.current = null
        revealResultFromServer(drawId)
      }
    }, 50)
  }

  async function revealResultFromServer(drawId, retryCount = 0) {
    setIsRevealing(true)
    setCountdownError('')

    try {
      const res = await postTetApi('/reveal-result', {
        playToken,
        drawId,
      })
      const data = await res.json().catch(() => ({}))

      if (res.status === 425 && retryCount < 3) {
        const waitMs = Math.min(1500, Math.max(200, Number(data.remainingMs) || 350))
        setTimeout(() => revealResultFromServer(drawId, retryCount + 1), waitMs)
        return
      }

      if (!res.ok || !data.success) {
        setCountdownError(data.error || 'Không thể nhận kết quả lúc này. Cậu vui lòng thử lại nha!')
        setIsRevealing(false)
        return
      }

      setResult(data)
      if (data.tier === 'WIN_2' || data.tier === 'WIN_1') {
        savePendingClaim({
          customerName: gateName.trim() || formName.trim(),
          result: data,
        })
      } else {
        clearPendingClaim()
      }

      setStep('RESULT')
      setIsRevealing(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (_) {
      setCountdownError('Mạng đang bị gián đoạn ngay lúc mở kết quả. Cậu vui lòng kiểm tra mạng rồi thử lại nha!')
      setIsRevealing(false)
    }
  }

  async function handleSubmitClaim(e) {
    e.preventDefault()
    if (!result?.claimToken || isSubmittingClaim || claimSuccess) return
    setClaimError('')

    const cleanName = formName.trim()
    const cleanPhone = formPhone.trim()
    const cleanEmail = formEmail.trim()
    const cleanAddress = formAddress.trim()

    if (cleanName.length < 2) {
      setClaimError('Vui lòng nhập đầy đủ Họ và tên.')
      return
    }
    if (!cleanPhone) {
      setClaimError('Vui lòng nhập Số điện thoại.')
      return
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setClaimError('Vui lòng nhập địa chỉ Email hợp lệ.')
      return
    }
    if (result.tier === 'WIN_2') {
      if (cleanAddress.length < 10) {
        setClaimError('Vui lòng nhập đầy đủ Địa chỉ nhận hàng (số nhà, đường, phường/xã, quận/huyện, tỉnh/thành).')
        return
      }
      if (selectedProduct !== 'Galaxia Set' && selectedProduct !== 'Feliz Set') {
        setClaimError('Vui lòng chọn 1 trong 2 mẫu: Galaxia Set hoặc Feliz Set.')
        return
      }
    }

    setIsSubmittingClaim(true)
    try {
      const payload = {
        claimToken: result.claimToken,
        customerName: cleanName,
        customerPhone: cleanPhone,
        customerEmail: cleanEmail,
      }
      if (result.tier === 'WIN_2') {
        payload.shippingAddress = cleanAddress
        payload.selectedProduct = selectedProduct
      }

      const res = await postTetApi('/claim', payload)
      const data = await res.json().catch(() => ({}))

      if (!res.ok || !data.success) {
        setClaimError(data.error || 'Chưa gửi được thông tin xác nhận. Cậu kiểm tra lại Email và thử lại nha!')
        setIsSubmittingClaim(false)
        return
      }

      clearPendingClaim()
      setClaimSuccess(true)
      setIsSubmittingClaim(false)

      redirectTimerRef.current = setTimeout(() => {
        window.scrollTo(0, 0)
        navigate(data.redirectTo || '/', { replace: true })
      }, 1500)
    } catch (_) {
      setClaimError('Kết nối máy chủ bị gián đoạn. Cậu vui lòng bấm Xác nhận lại nha!')
      setIsSubmittingClaim(false)
    }
  }

  async function handleCopyVoucher() {
    if (!result?.voucherCode) return
    try {
      await navigator.clipboard.writeText(result.voucherCode)
      setCopiedVoucher(true)
      setTimeout(() => setCopiedVoucher(false), 2000)
    } catch (_) {}
  }

  const circleRadius = 64
  const circleCircumference = 2 * Math.PI * circleRadius
  const strokeDashoffset = circleCircumference * (1 - countdownProgress)

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#3B0A12] via-[#631521] to-[#2C070D] text-[#FAF8F5] relative overflow-x-hidden">
      <div
        className="pointer-events-none fixed inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 15%, rgba(212,175,55,0.45) 0%, transparent 40%), radial-gradient(circle at 80% 80%, rgba(212,175,55,0.35) 0%, transparent 45%)',
        }}
      />

      <div className="relative z-10 max-w-lg mx-auto px-4 py-7 sm:py-10 flex flex-col min-h-screen justify-between">
        <div>
          <header className="text-center mb-6">
            <Link
              to="/"
              className="inline-block text-xl sm:text-2xl font-bold tracking-[0.24em] text-[#FAF8F5] hover:text-[#D4AF37] transition-colors"
            >
              QUANNGUYENS
            </Link>
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#D4AF37] mt-1">
              Style To Be Lived In
            </p>
            <div className="inline-flex items-center gap-1.5 mt-4 px-3.5 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/50 text-[#F4ECE1] text-xs font-medium">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Thử Vận May Đầu Xuân</span>
            </div>
          </header>

          <main className="bg-[#FAF8F5] text-[#1A1614] rounded-3xl shadow-2xl border border-[#D4AF37]/50 overflow-hidden">
            {isRestoringSession ? (
              <div className="p-10 flex flex-col items-center justify-center text-center gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-[#631521]" />
                <p className="text-sm text-[#4A3F38]">Đang chuẩn bị không gian thử vận may...</p>
              </div>
            ) : (
              <AnimatePresence mode="wait">
                {/* BƯỚC 1: CỔNG XÁC THỰC TRUY CẬP (ACCESS GATE) */}
                {step === 'GATE' && (
                  <motion.section
                    key="step-gate"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.25 }}
                    className="p-6 sm:p-8"
                  >
                    <div className="text-center mb-6">
                      <div className="w-12 h-12 rounded-2xl bg-[#631521]/10 border border-[#631521]/20 flex items-center justify-center mx-auto mb-3">
                        <Lock className="w-6 h-6 text-[#631521]" />
                      </div>
                      <h1 className="text-xl sm:text-2xl font-bold text-[#631521]">
                        Mở Khóa Lượt Thử Vận May
                      </h1>
                      <p className="text-sm text-[#4A3F38] mt-1.5 leading-relaxed">
                        Nhập họ tên và mật mã gồm <strong>2 chữ</strong> in trên <strong>Card Thank You</strong> trong hộp sản phẩm để tham gia nhận quà Tết từ QuanNguyenS.
                      </p>
                    </div>

                    <form onSubmit={handleVerifyGate} className="space-y-4">
                      <div>
                        <label
                          htmlFor="tet-gate-name"
                          className="block text-sm font-semibold text-[#1A1614] mb-1.5"
                        >
                          Họ và tên <span className="text-[#631521]">*</span>
                        </label>
                        <input
                          id="tet-gate-name"
                          type="text"
                          required
                          autoComplete="name"
                          value={gateName}
                          onChange={(e) => setGateName(e.target.value)}
                          placeholder="Ví dụ: Nguyễn Minh Anh"
                          className="w-full px-4 py-3 rounded-xl border border-[#E8DFD5] bg-white text-[#1A1614] placeholder:text-[#8C7E74] focus:outline-none focus:ring-2 focus:ring-[#631521]/30 focus:border-[#631521] transition"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="tet-gate-passcode"
                          className="block text-sm font-semibold text-[#1A1614] mb-1.5"
                        >
                          Mật mã truy cập <span className="text-[#631521]">*</span>
                        </label>
                        <input
                          id="tet-gate-passcode"
                          type="text"
                          required
                          autoComplete="off"
                          autoCapitalize="words"
                          spellCheck={false}
                          value={gatePasscode}
                          onChange={(e) => setGatePasscode(e.target.value)}
                          placeholder="Nhập đúng định dạng trên Card (VD: Khai Xuân)"
                          className="w-full px-4 py-3 rounded-xl border border-[#E8DFD5] bg-white text-[#1A1614] placeholder:text-[#8C7E74] focus:outline-none focus:ring-2 focus:ring-[#631521]/30 focus:border-[#631521] transition"
                        />
                        <p className="text-xs text-[#8C7E74] mt-1.5">
                          Vui lòng nhập đúng định dạng viết hoa chữ cái đầu và đầy đủ dấu tiếng Việt (ví dụ: <strong>Khai Xuân</strong>).
                        </p>
                      </div>

                      {gateError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm"
                        >
                          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                          <span>{gateError}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isVerifyingCode}
                        className="w-full py-3.5 px-5 rounded-xl bg-[#631521] hover:bg-[#4A0D17] disabled:opacity-60 text-[#FAF8F5] font-semibold text-base shadow-lg border border-[#D4AF37]/60 flex items-center justify-center gap-2 transition active:scale-[0.99]"
                      >
                        {isVerifyingCode ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span>Đang kiểm tra mật mã...</span>
                          </>
                        ) : (
                          <>
                            <span>Vào thử vận may</span>
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                    </form>
                  </motion.section>
                )}

                {/* BƯỚC 2: CHỌN ĐÚNG 2 SỐ TRONG DÃY 1..10 & NÚT "HỒI HỘP" */}
                {step === 'PICK' && (
                  <motion.section
                    key="step-pick"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.25 }}
                    className="p-6 sm:p-8"
                  >
                    <div className="text-center mb-5">
                      <span className="inline-block px-3 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#8A6400] text-xs font-semibold mb-2">
                        Mật mã: {passcodeDisplay}
                      </span>
                      <h1 className="text-xl sm:text-2xl font-bold text-[#631521]">
                        Chào {gateName.trim()}, hãy chọn 2 con số may mắn!
                      </h1>
                      <p className="text-sm text-[#4A3F38] mt-1.5">
                        Chọn ngẫu nhiên <strong>đúng 2 số</strong> trong dãy số từ 1 đến 10 dưới đây.
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-3 mb-5">
                      <span className="text-xs font-medium text-[#8C7E74] uppercase tracking-wider">
                        Đã chọn ({pickedNumbers.length}/2):
                      </span>
                      {[0, 1].map((slotIdx) => {
                        const val = pickedNumbers[slotIdx]
                        return (
                          <div
                            key={slotIdx}
                            className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-base border-2 transition-all ${
                              val
                                ? 'bg-[#631521] text-[#FAF8F5] border-[#D4AF37] shadow-md scale-105'
                                : 'bg-white text-[#8C7E74] border-dashed border-[#D6C9BC]'
                            }`}
                          >
                            {val ?? '?'}
                          </div>
                        )
                      })}
                    </div>

                    <div
                      className="grid grid-cols-5 gap-2.5 sm:gap-3 mb-5"
                      role="group"
                      aria-label="Chọn 2 số từ 1 đến 10"
                    >
                      {NUMBERS_1_TO_10.map((num) => {
                        const isSelected = pickedNumbers.includes(num)
                        const isMaxReached = pickedNumbers.length >= 2 && !isSelected
                        return (
                          <button
                            key={num}
                            type="button"
                            onClick={() => handleToggleNumber(num)}
                            aria-pressed={isSelected}
                            className={`h-14 sm:h-16 rounded-2xl font-bold text-lg sm:text-xl border-2 transition-all flex items-center justify-center relative select-none ${
                              isSelected
                                ? 'bg-[#631521] text-[#FAF8F5] border-[#D4AF37] shadow-[0_0_18px_rgba(212,175,55,0.45)] -translate-y-0.5'
                                : isMaxReached
                                  ? 'bg-[#F5F0EB] text-[#8C7E74] border-[#E8DFD5] opacity-65'
                                  : 'bg-white text-[#1A1614] border-[#E8DFD5] hover:border-[#631521] hover:bg-[#FAF3EB]'
                            }`}
                          >
                            {num}
                            {isSelected && (
                              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#D4AF37] text-[#3B0A12] flex items-center justify-center shadow">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>

                    {pickHint && (
                      <p className="text-xs text-center text-[#8A6400] bg-[#FFF8E7] border border-[#D4AF37]/40 rounded-xl px-3 py-2 mb-4">
                        {pickHint}
                      </p>
                    )}

                    {pickError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm mb-4"
                      >
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>{pickError}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleClickHoiHop}
                      disabled={pickedNumbers.length !== 2 || isStartingDraw}
                      className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-[#631521] via-[#7A1D2B] to-[#631521] hover:from-[#4A0D17] hover:to-[#4A0D17] disabled:opacity-45 disabled:cursor-not-allowed text-[#FAF8F5] font-bold text-lg tracking-wide shadow-xl border border-[#D4AF37] flex items-center justify-center gap-2 transition active:scale-[0.99]"
                    >
                      {isStartingDraw ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Đang chuẩn bị...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-5 h-5 text-[#D4AF37]" />
                          <span>Hồi hộp</span>
                        </>
                      )}
                    </button>

                    <div className="mt-5 p-4 rounded-2xl bg-[#F5F0EB] border border-[#E8DFD5] text-xs text-[#4A3F38] space-y-1.5">
                      <p className="font-bold text-[#631521] uppercase tracking-wider text-[11px]">
                        Cơ cấu giải thưởng
                      </p>
                      <p>
                        • <strong>Trúng 2 số:</strong> Nhận miễn phí <strong>Galaxia Set</strong> hoặc <strong>Feliz Set</strong>.
                      </p>
                      <p>
                        • <strong>Trúng 1 số:</strong> Nhận ngay <strong>100k</strong> + <strong>Voucher giảm 10%</strong> áp dụng tại website quannguyens.com.
                      </p>
                    </div>
                  </motion.section>
                )}

                {/* MÀN HÌNH ĐẾM NGƯỢC ĐÚNG 10 GIÂY */}
                {step === 'COUNTDOWN' && (
                  <motion.section
                    key="step-countdown"
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.25 }}
                    className="p-6 sm:p-8 text-center"
                  >
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#B8860B] mb-2">
                      Đang quay thưởng...
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#631521] mb-6">
                      Cùng chờ đợi điều bất ngờ nhé!
                    </h2>

                    <div className="relative w-40 h-40 mx-auto mb-6 flex items-center justify-center">
                      <svg className="w-40 h-40 -rotate-90" viewBox="0 0 148 148">
                        <circle cx="74" cy="74" r={circleRadius} fill="none" stroke="#E8DFD5" strokeWidth="8" />
                        <circle
                          cx="74"
                          cy="74"
                          r={circleRadius}
                          fill="none"
                          stroke="#D4AF37"
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={circleCircumference}
                          strokeDashoffset={strokeDashoffset}
                          style={{ transition: 'stroke-dashoffset 80ms linear' }}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-4xl font-extrabold text-[#631521] tabular-nums">
                          {isRevealing ? '0' : countdownSeconds}
                        </span>
                        <span className="text-[11px] uppercase tracking-wider text-[#8C7E74] mt-0.5">
                          {isRevealing ? 'Đang mở quà' : 'giây'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-center gap-4 mb-6">
                      {rollingPair.map((num, i) => (
                        <div
                          key={i}
                          className="w-16 h-16 rounded-2xl bg-[#631521] text-[#D4AF37] border-2 border-[#D4AF37] shadow-lg flex items-center justify-center text-2xl font-extrabold tabular-nums"
                        >
                          {num}
                        </div>
                      ))}
                    </div>

                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F5F0EB] border border-[#E8DFD5] text-sm text-[#4A3F38]">
                      <span>2 số cậu đã chọn:</span>
                      <strong className="text-[#631521]">{pickedNumbers.join(' & ')}</strong>
                    </div>

                    {countdownError && (
                      <div className="mt-5 space-y-3">
                        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm text-left">
                          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                          <span>{countdownError}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setStep('PICK')}
                          className="px-5 py-2.5 rounded-xl bg-[#631521] text-white text-sm font-semibold"
                        >
                          Quay lại chọn số
                        </button>
                      </div>
                    )}
                  </motion.section>
                )}

                {/* BƯỚC 3 & BƯỚC 4: KẾT QUẢ & FORM NHẬN THƯỞNG */}
                {step === 'RESULT' && result && (
                  <motion.section
                    key="step-result"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.3 }}
                    className="p-6 sm:p-8"
                  >
                    <div className="bg-[#F5F0EB] border border-[#E8DFD5] rounded-2xl p-4 mb-6">
                      <div className="grid grid-cols-2 gap-3 text-center">
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-[#8C7E74] font-semibold mb-2">
                            Kết quả quay thưởng
                          </p>
                          <div className="flex items-center justify-center gap-2">
                            {(result.winningNumbers || []).map((num) => {
                              const isHit = (result.matchedNumbers || []).includes(num)
                              return (
                                <span
                                  key={`win-${num}`}
                                  className={`w-11 h-11 rounded-xl flex items-center justify-center text-lg font-extrabold border-2 ${
                                    isHit
                                      ? 'bg-[#D4AF37] text-[#3B0A12] border-[#631521] shadow'
                                      : 'bg-[#631521] text-[#FAF8F5] border-[#631521]'
                                  }`}
                                >
                                  {num}
                                </span>
                              )
                            })}
                          </div>
                        </div>
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-[#8C7E74] font-semibold mb-2">
                            Số cậu đã chọn
                          </p>
                          <div className="flex items-center justify-center gap-2">
                            {(result.pickedNumbers || []).map((num) => {
                              const isHit = (result.matchedNumbers || []).includes(num)
                              return (
                                <span
                                  key={`pick-${num}`}
                                  className={`w-11 h-11 rounded-xl flex items-center justify-center text-lg font-extrabold border-2 ${
                                    isHit
                                      ? 'bg-[#D4AF37] text-[#3B0A12] border-[#631521] shadow'
                                      : 'bg-white text-[#4A3F38] border-[#E8DFD5]'
                                  }`}
                                >
                                  {num}
                                </span>
                              )
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* KHÔNG TRÚNG SỐ NÀO */}
                    {result.tier === 'WIN_0' && (
                      <div className="text-center py-4">
                        <div className="w-14 h-14 rounded-full bg-[#631521]/10 flex items-center justify-center mx-auto mb-4">
                          <Sparkles className="w-7 h-7 text-[#631521]" />
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-[#631521] leading-snug mb-3">
                          Chúc cậu may mắn trong lần tiếp theo nha!
                        </h2>
                        <p className="text-sm text-[#4A3F38] mb-6 leading-relaxed">
                          Cảm ơn cậu đã đồng hành cùng <strong>QuanNguyenS</strong>. Mời cậu ghé thăm website để khám phá thêm các thiết kế mới nhất nhé!
                        </p>
                        <button
                          type="button"
                          onClick={() => navigate('/', { replace: true })}
                          className="w-full py-3.5 px-6 rounded-xl bg-[#631521] hover:bg-[#4A0D17] text-[#FAF8F5] font-semibold text-base shadow-lg border border-[#D4AF37]/60 flex items-center justify-center gap-2 transition"
                        >
                          <Home className="w-4 h-4" />
                          <span>Về trang chủ quannguyens.com</span>
                        </button>
                      </div>
                    )}

                    {/* GỬI GMAIL THÀNH CÔNG -> REDIRECT */}
                    {claimSuccess && (
                      <div className="text-center py-6 space-y-3">
                        <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                          <Check className="w-7 h-7 stroke-[2.5]" />
                        </div>
                        <h3 className="text-xl font-bold text-[#631521]">
                          Xác nhận thành công!
                        </h3>
                        <p className="text-sm text-[#4A3F38]">
                          QuanNguyenS đã gửi Gmail xác nhận đến hộp thư của cậu. Đang tự động đưa cậu về trang chủ <strong>quannguyens.com</strong>...
                        </p>
                      </div>
                    )}

                    {/* TRÚNG 2 SỐ HOẶC TRÚNG 1 SỐ */}
                    {(result.tier === 'WIN_2' || result.tier === 'WIN_1') && !claimSuccess && (
                      <div>
                        <div className="text-center mb-6">
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/20 text-[#8A6400] text-xs font-bold mb-2">
                            {result.tier === 'WIN_2' ? (
                              <>
                                <PartyPopper className="w-3.5 h-3.5" />
                                <span>TRÚNG 2 SỐ — GIẢI ĐẶC BIỆT</span>
                              </>
                            ) : (
                              <>
                                <Gift className="w-3.5 h-3.5" />
                                <span>TRÚNG 1 SỐ — LỘC XUÂN MAY MẮN</span>
                              </>
                            )}
                          </div>

                          {result.tier === 'WIN_2' ? (
                            <>
                              <h2 className="text-xl sm:text-2xl font-bold text-[#631521]">
                                Chúc mừng cậu nhận miễn phí 1 trong 2 mẫu!
                              </h2>
                              <p className="text-sm text-[#4A3F38] mt-1.5">
                                Chọn ngay <strong>Galaxia Set</strong> hoặc <strong>Feliz Set</strong> và điền đủ thông tin bên dưới để shop gửi quà nhé.
                              </p>
                            </>
                          ) : (
                            <>
                              <h2 className="text-xl sm:text-2xl font-bold text-[#631521]">
                                Chúc mừng cậu nhận ngay 100k &amp; Voucher giảm 10%!
                              </h2>
                              <p className="text-sm text-[#4A3F38] mt-1.5">
                                Voucher giảm 10% khi mua sắm tại cửa hàng (<strong>chỉ áp dụng cho website quannguyens.com</strong>).
                              </p>

                              {result.voucherCode && (
                                <div className="mt-4 p-3.5 rounded-2xl bg-[#631521] text-[#FAF8F5] border border-[#D4AF37] flex items-center justify-between gap-3">
                                  <div className="text-left">
                                    <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#D4AF37]">
                                      <Ticket className="w-3.5 h-3.5" />
                                      <span>Mã Voucher 10% (Chỉ dùng trên web)</span>
                                    </div>
                                    <div className="font-mono text-lg font-bold tracking-wider mt-0.5">
                                      {result.voucherCode}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={handleCopyVoucher}
                                    className="px-3 py-2 rounded-xl bg-[#D4AF37] text-[#3B0A12] text-xs font-bold flex items-center gap-1 shrink-0 hover:bg-[#e5c352] transition"
                                  >
                                    {copiedVoucher ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Đã chép</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3.5 h-3.5" />
                                        <span>Sao chép</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        <form onSubmit={handleSubmitClaim} className="space-y-4">
                          <div>
                            <label
                              htmlFor="tet-claim-name"
                              className="block text-sm font-semibold text-[#1A1614] mb-1.5"
                            >
                              Họ và tên <span className="text-[#631521]">*</span>
                            </label>
                            <input
                              id="tet-claim-name"
                              type="text"
                              required
                              autoComplete="name"
                              value={formName}
                              onChange={(e) => setFormName(e.target.value)}
                              placeholder="Nhập họ và tên người nhận"
                              className="w-full px-4 py-3 rounded-xl border border-[#E8DFD5] bg-white text-[#1A1614] focus:outline-none focus:ring-2 focus:ring-[#631521]/30 focus:border-[#631521]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="tet-claim-phone"
                              className="block text-sm font-semibold text-[#1A1614] mb-1.5"
                            >
                              Số điện thoại <span className="text-[#631521]">*</span>
                            </label>
                            <input
                              id="tet-claim-phone"
                              type="tel"
                              required
                              autoComplete="tel"
                              value={formPhone}
                              onChange={(e) => setFormPhone(e.target.value)}
                              placeholder="Ví dụ: 0973486218"
                              className="w-full px-4 py-3 rounded-xl border border-[#E8DFD5] bg-white text-[#1A1614] focus:outline-none focus:ring-2 focus:ring-[#631521]/30 focus:border-[#631521]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="tet-claim-email"
                              className="block text-sm font-semibold text-[#1A1614] mb-1.5"
                            >
                              Email <span className="text-[#631521]">*</span>
                            </label>
                            <input
                              id="tet-claim-email"
                              type="email"
                              required
                              autoComplete="email"
                              value={formEmail}
                              onChange={(e) => setFormEmail(e.target.value)}
                              placeholder="Ví dụ: tenban@gmail.com"
                              className="w-full px-4 py-3 rounded-xl border border-[#E8DFD5] bg-white text-[#1A1614] focus:outline-none focus:ring-2 focus:ring-[#631521]/30 focus:border-[#631521]"
                            />
                          </div>

                          {result.tier === 'WIN_2' && (
                            <>
                              <div>
                                <label
                                  htmlFor="tet-claim-address"
                                  className="block text-sm font-semibold text-[#1A1614] mb-1.5"
                                >
                                  Địa chỉ nhận hàng <span className="text-[#631521]">*</span>
                                </label>
                                <textarea
                                  id="tet-claim-address"
                                  required
                                  rows={3}
                                  value={formAddress}
                                  onChange={(e) => setFormAddress(e.target.value)}
                                  placeholder="Số nhà, tên đường, phường/xã, quận/huyện, tỉnh/thành phố"
                                  className="w-full px-4 py-3 rounded-xl border border-[#E8DFD5] bg-white text-[#1A1614] focus:outline-none focus:ring-2 focus:ring-[#631521]/30 focus:border-[#631521] resize-none"
                                />
                              </div>

                              <fieldset>
                                <legend className="block text-sm font-semibold text-[#1A1614] mb-2">
                                  Sản phẩm muốn nhận (Chỉ chọn 1 trong 2 mẫu){' '}
                                  <span className="text-[#631521]">*</span>
                                </legend>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  {PRIZE_PRODUCTS.map((prod) => {
                                    const checked = selectedProduct === prod.value
                                    return (
                                      <label
                                        key={prod.value}
                                        className={`cursor-pointer rounded-2xl border-2 p-3 flex items-center gap-3 transition-all ${
                                          checked
                                            ? 'border-[#631521] bg-[#631521]/5 shadow-md'
                                            : 'border-[#E8DFD5] bg-white hover:border-[#D4AF37]'
                                        }`}
                                      >
                                        <input
                                          type="radio"
                                          name="selectedProduct"
                                          value={prod.value}
                                          checked={checked}
                                          onChange={() => setSelectedProduct(prod.value)}
                                          className="sr-only"
                                          required
                                        />
                                        <img
                                          src={prod.image}
                                          alt={prod.name}
                                          className="w-14 h-16 object-cover rounded-xl shrink-0 border border-[#E8DFD5]"
                                        />
                                        <div className="min-w-0 flex-1">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="font-bold text-sm text-[#1A1614]">
                                              {prod.name}
                                            </span>
                                            <span
                                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                                checked
                                                  ? 'border-[#631521] bg-[#631521] text-white'
                                                  : 'border-[#C8BCAE]'
                                              }`}
                                            >
                                              {checked && <Check className="w-3 h-3 stroke-[3]" />}
                                            </span>
                                          </div>
                                          <p className="text-xs text-[#8C7E74] mt-0.5 leading-snug">
                                            {prod.subtitle}
                                          </p>
                                        </div>
                                      </label>
                                    )
                                  })}
                                </div>
                              </fieldset>
                            </>
                          )}

                          {result.tier === 'WIN_1' && (
                            <div className="p-3.5 rounded-xl bg-[#FFF8E7] border border-[#D4AF37]/60 text-[#4A3F38] text-sm font-medium leading-relaxed text-center">
                              Shop sẽ liên hệ trực tiếp với bạn qua zalo, vui lòng kiểm tra tin nhắn giúp shop nha
                            </div>
                          )}

                          {claimError && (
                            <div
                              role="alert"
                              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm"
                            >
                              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                              <span>{claimError}</span>
                            </div>
                          )}

                          <button
                            type="submit"
                            disabled={isSubmittingClaim}
                            className="w-full py-3.5 px-6 rounded-xl bg-[#631521] hover:bg-[#4A0D17] disabled:opacity-60 text-[#FAF8F5] font-bold text-base shadow-lg border border-[#D4AF37]/70 flex items-center justify-center gap-2 transition active:scale-[0.99]"
                          >
                            {isSubmittingClaim ? (
                              <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                <span>Đang gửi email xác nhận...</span>
                              </>
                            ) : (
                              <span>Xác nhận</span>
                            )}
                          </button>
                        </form>
                      </div>
                    )}
                  </motion.section>
                )}
              </AnimatePresence>
            )}
          </main>
        </div>

        <footer className="text-center text-xs text-[#F4ECE1]/70 mt-6">
          © {new Date().getFullYear()} QuanNguyenS ·{' '}
          <Link to="/" className="underline hover:text-[#D4AF37]">
            quannguyens.com
          </Link>
        </footer>
      </div>
    </div>
  )
}
