/**
 * [SEASONAL MINI-PROJECT: TET-LUCKY] — Entry Point Backend Độc Lập 100%
 *
 * Cách gắn vào Express server chính:
 *   import { mountTetLuckyCampaign } from '../src/campaigns/tet-lucky/server/index.js'
 *   mountTetLuckyCampaign(app)
 *
 * Đặc điểm cô lập hoàn toàn để gỡ bỏ sạch sau mùa Tết:
 * - Tự dùng Express Router riêng gắn tại `/api/tet-lucky`.
 * - KHÔNG import bất kỳ file nào từ `server/lib/*` (0 phụ thuộc DB, Auth, RateLimiter, Email, Sheets của web chính).
 * - Tự tạo khóa ký HMAC riêng (không dùng chung secret xác thực tài khoản/Admin của website chính).
 * - Hỗ trợ công tắc tắt nhanh tức thì qua biến môi trường `TET_CAMPAIGN_ENABLED=false`.
 */

import crypto from 'node:crypto'
import express from 'express'
import { z } from 'zod'
import { findTetPasscode } from './tetPasscodes.js'
import {
  isTetTestEnvironment,
  restoreTetStateFromCloud,
  isPasscodeUsed,
  acquireSoftDrawLease,
  consumePasscodeAtomically,
  isClaimCompleted,
  tryBeginClaim,
  finalizeClaim,
  releaseFailedClaim,
  generateTet10VoucherDisplayCode,
} from './tetPasscodeStore.js'
import { sendTetWinnerEmails } from './tetGmailSender.js'

const DEFAULT_DRAW_COUNTDOWN_MS = 10_000
const PLAY_TOKEN_TTL_MS = 30 * 60 * 1000
const CLAIM_TOKEN_TTL_MS = 60 * 60 * 1000
const PENDING_DRAW_MAX_AGE_MS = 10 * 60 * 1000
const ALLOWED_WIN2_PRODUCTS = ['Galaxia Set', 'Feliz Set']

// Khóa ký độc lập hoàn toàn khỏi hệ thống Auth của website chính
const EPHEMERAL_CAMPAIGN_SECRET = crypto.randomBytes(32).toString('hex')

const pendingDraws = new Map()
const rateLimitBuckets = new Map()

let testCountdownOverrideMs = null
let customTestDrawRng = null

// Dọn dẹp định kỳ cache rate-limit nội bộ
const limiterCleanup = setInterval(() => {
  const now = Date.now()
  for (const [k, list] of rateLimitBuckets.entries()) {
    const kept = list.filter((ts) => now - ts < 15 * 60 * 1000)
    if (kept.length === 0) rateLimitBuckets.delete(k)
    else rateLimitBuckets.set(k, kept)
  }
}, 5 * 60 * 1000)
if (limiterCleanup.unref) limiterCleanup.unref()

function createStandaloneRateLimiter({ windowMs, max, message }) {
  return (req, res, next) => {
    const cfIp = String(req.headers['cf-connecting-ip'] || '').trim()
    const ip = cfIp || req.ip || req.socket?.remoteAddress || 'unknown'
    const key = `${req.path}:${ip}`
    const now = Date.now()

    const list = (rateLimitBuckets.get(key) || []).filter((ts) => now - ts < windowMs)
    if (list.length >= max) {
      const retryAfterSec = Math.ceil((list[0] + windowMs - now) / 1000)
      res.setHeader('Retry-After', retryAfterSec)
      return res.status(429).json({
        success: false,
        code: 'RATE_LIMITED',
        error: message,
        retryAfter: retryAfterSec,
      })
    }

    list.push(now)
    if (!rateLimitBuckets.has(key) && rateLimitBuckets.size >= 5000) {
      const oldestKey = rateLimitBuckets.keys().next().value
      if (oldestKey !== undefined) rateLimitBuckets.delete(oldestKey)
    }
    rateLimitBuckets.set(key, list)
    next()
  }
}

function getActiveCountdownMs() {
  if (isTetTestEnvironment() && Number.isFinite(testCountdownOverrideMs) && testCountdownOverrideMs >= 0) {
    return testCountdownOverrideMs
  }
  return DEFAULT_DRAW_COUNTDOWN_MS
}

export function setTetCountdownMsForTests(ms) {
  if (!isTetTestEnvironment()) {
    throw new Error('setTetCountdownMsForTests chỉ khả dụng trong môi trường test.')
  }
  testCountdownOverrideMs = ms === null || ms === undefined ? null : Number(ms)
}

export function setTetDrawRngForTests(fn) {
  if (!isTetTestEnvironment()) {
    throw new Error('setTetDrawRngForTests chỉ khả dụng trong môi trường test.')
  }
  customTestDrawRng = typeof fn === 'function' ? fn : null
}

export function __resetTetCampaignForTests() {
  if (!isTetTestEnvironment()) {
    throw new Error('__resetTetCampaignForTests chỉ khả dụng trong môi trường test.')
  }
  pendingDraws.clear()
  rateLimitBuckets.clear()
  testCountdownOverrideMs = null
  customTestDrawRng = null
}

function getTetSigningSecret() {
  return String(process.env.TET_CAMPAIGN_SECRET || '').trim() || EPHEMERAL_CAMPAIGN_SECRET
}

export function signTetToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto
    .createHmac('sha256', getTetSigningSecret())
    .update(encoded)
    .digest('base64url')
  return `${encoded}.${sig}`
}

export function verifyTetToken(token, expectedPurpose) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2) return null

  const [encoded, sig] = parts
  if (!encoded || !sig) return null

  const expectedSig = crypto
    .createHmac('sha256', getTetSigningSecret())
    .update(encoded)
    .digest('base64url')

  const sigBuf = Buffer.from(sig, 'utf8')
  const expectedBuf = Buffer.from(expectedSig, 'utf8')
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    if (!parsed || typeof parsed !== 'object') return null
    if (expectedPurpose && parsed.purpose !== expectedPurpose) return null
    if (!Number.isFinite(parsed.exp) || Date.now() > parsed.exp) return null
    return parsed
  } catch (_) {
    return null
  }
}

function pruneStalePendingDraws(now = Date.now()) {
  for (const [id, entry] of pendingDraws.entries()) {
    if (now - entry.startedAt > PENDING_DRAW_MAX_AGE_MS) {
      pendingDraws.delete(id)
    }
  }
}

/**
 * Quay 2 số may mắn với cấu hình xác suất trúng 1 số = 0% và trúng 2 số = 0%
 * (rút ngẫu nhiên 2 số phân biệt trong 8 số còn lại không trùng với 2 số khách chọn).
 */
export function drawZeroWinRateNumbers(pickedNumbers) {
  if (isTetTestEnvironment() && customTestDrawRng) {
    const mocked = customTestDrawRng(pickedNumbers)
    if (
      Array.isArray(mocked) &&
      mocked.length === 2 &&
      Number.isInteger(mocked[0]) &&
      Number.isInteger(mocked[1]) &&
      mocked[0] >= 1 &&
      mocked[0] <= 10 &&
      mocked[1] >= 1 &&
      mocked[1] <= 10 &&
      mocked[0] !== mocked[1]
    ) {
      return [...mocked].sort((a, b) => a - b)
    }
    throw new Error('customTestDrawRng trả về cặp số không hợp lệ')
  }

  const excluded = new Set(Array.isArray(pickedNumbers) ? pickedNumbers : [])
  const pool = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((n) => !excluded.has(n))
  const firstIdx = crypto.randomInt(0, pool.length)
  const first = pool[firstIdx]
  pool.splice(firstIdx, 1)
  const secondIdx = crypto.randomInt(0, pool.length)
  const second = pool[secondIdx]
  return [first, second].sort((a, b) => a - b)
}

function normalizeAndValidateVnPhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/[^\d+]/g, '')
  if (digits.startsWith('+84')) digits = `0${digits.slice(3)}`
  else if (digits.startsWith('84') && digits.length === 11) digits = `0${digits.slice(2)}`
  digits = digits.replace(/\D/g, '')
  if (digits.length === 9 && !digits.startsWith('0')) digits = `0${digits}`
  return /^0[35789]\d{8}$/.test(digits) ? digits : null
}

// ── Zod Validation Schemas ──────────────────────────────────────

const verifyCodeSchema = z.object({
  customerName: z
    .string({ error: 'Vui lòng nhập họ và tên' })
    .trim()
    .min(2, 'Họ và tên cần tối thiểu 2 ký tự')
    .max(120, 'Họ và tên quá dài'),
  passcode: z
    .string({ error: 'Vui lòng nhập mật mã truy cập' })
    .trim()
    .min(1, 'Vui lòng nhập mật mã truy cập')
    .max(60, 'Mật mã không hợp lệ'),
})

const startDrawSchema = z.object({
  playToken: z.string().min(10, 'Phiên chơi không hợp lệ'),
  pickedNumbers: z
    .array(z.number().int().min(1).max(10))
    .length(2, 'Vui lòng chọn đúng 2 con số từ 1 đến 10')
    .refine((arr) => arr[0] !== arr[1], { message: 'Vui lòng chọn 2 con số khác nhau' }),
})

const revealResultSchema = z.object({
  playToken: z.string().min(10, 'Phiên chơi không hợp lệ'),
  drawId: z.string().min(8, 'Mã phiên quay thưởng không hợp lệ'),
})

const claimStatusSchema = z.object({
  claimToken: z.string().min(10, 'Mã xác nhận không hợp lệ'),
})

const baseClaimSchema = z.object({
  claimToken: z.string().min(10, 'Mã xác nhận nhận thưởng không hợp lệ'),
  customerName: z
    .string({ error: 'Vui lòng nhập họ và tên' })
    .trim()
    .min(2, 'Họ và tên cần tối thiểu 2 ký tự')
    .max(120, 'Họ và tên quá dài'),
  customerPhone: z
    .string({ error: 'Vui lòng nhập số điện thoại' })
    .trim()
    .min(9, 'Số điện thoại chưa hợp lệ')
    .max(20, 'Số điện thoại chưa hợp lệ'),
  customerEmail: z
    .string({ error: 'Vui lòng nhập địa chỉ Email' })
    .trim()
    .toLowerCase()
    .max(254, 'Địa chỉ Email quá dài')
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Địa chỉ Email chưa đúng định dạng'),
})

const win2ClaimSchema = baseClaimSchema.extend({
  shippingAddress: z
    .string({ error: 'Vui lòng nhập địa chỉ nhận hàng' })
    .trim()
    .min(10, 'Vui lòng nhập đầy đủ địa chỉ nhận hàng (tối thiểu 10 ký tự)')
    .max(500, 'Địa chỉ nhận hàng quá dài'),
  selectedProduct: z.enum(ALLOWED_WIN2_PRODUCTS, {
    error: 'Vui lòng chọn đúng 1 trong 2 mẫu: Galaxia Set hoặc Feliz Set',
  }),
})

export function createTetLuckyRouter() {
  const router = express.Router()

  // Công tắc tắt chiến dịch theo thời vụ tức thì (TET_CAMPAIGN_ENABLED=false)
  router.use((_req, res, next) => {
    if (String(process.env.TET_CAMPAIGN_ENABLED || 'true').trim().toLowerCase() === 'false') {
      return res.status(410).json({
        success: false,
        code: 'CAMPAIGN_ENDED',
        error: 'Chương trình Thử Vận May Đầu Xuân đã kết thúc. Hẹn gặp lại cậu trong dịp tiếp theo tại QuanNguyenS nha!',
      })
    }
    next()
  })

  const verifyLimiter = createStandaloneRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: isTetTestEnvironment() ? 500 : 12,
    message: 'Cậu đã thử nhập mật mã quá nhiều lần. Vui lòng chờ vài phút rồi thử lại nha!',
  })

  const claimLimiter = createStandaloneRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: isTetTestEnvironment() ? 500 : 20,
    message: 'Hệ thống nhận quá nhiều yêu cầu. Vui lòng thử lại sau giây lát nha!',
  })

  // 1. Access Gate — CHƯA vô hiệu hóa mã lúc đăng nhập
  router.post('/verify-code', verifyLimiter, (req, res) => {
    const parsed = verifyCodeSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_INPUT',
        error: parsed.error.issues?.[0]?.message || 'Vui lòng nhập đầy đủ Họ và tên cùng Mật mã truy cập.',
      })
    }

    const matched = findTetPasscode(parsed.data.passcode)
    if (!matched) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_PASSCODE',
        error:
          'Mật mã chưa chính xác hoặc sai định dạng. Cậu vui lòng nhập đúng chữ in hoa đầu từ và đầy đủ dấu tiếng Việt như trên Card Thank You (ví dụ: Khai Xuân) nha!',
      })
    }

    if (isPasscodeUsed(matched.key)) {
      return res.status(409).json({
        success: false,
        code: 'PASSCODE_ALREADY_USED',
        error: 'Mật mã này đã hoàn tất lượt thử vận may trước đó rồi nha!',
      })
    }

    const playToken = signTetToken({
      purpose: 'tet_play',
      codeKey: matched.key,
      codeDisplay: matched.display,
      exp: Date.now() + PLAY_TOKEN_TTL_MS,
    })

    return res.status(200).json({
      success: true,
      playToken,
      passcodeDisplay: matched.display,
    })
  })

  // 2. Pha 1 quay thưởng: Bấm "Hồi hộp" -> đếm ngược 10 giây (CHƯA khóa mã, CHƯA trả kết quả)
  router.post('/start-draw', (req, res) => {
    const parsed = startDrawSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_NUMBERS',
        error: parsed.error.issues?.[0]?.message || 'Vui lòng chọn đúng 2 con số khác nhau từ 1 đến 10.',
      })
    }

    const { playToken, pickedNumbers } = parsed.data
    const tokenData = verifyTetToken(playToken, 'tet_play')
    if (!tokenData) {
      return res.status(403).json({
        success: false,
        code: 'INVALID_PLAY_TOKEN',
        error: 'Phiên thử vận may đã hết hạn. Cậu vui lòng nhập lại mật mã trên Card Thank You nha!',
      })
    }

    if (isPasscodeUsed(tokenData.codeKey)) {
      return res.status(409).json({
        success: false,
        code: 'PASSCODE_ALREADY_USED',
        error: 'Mật mã này đã hoàn tất lượt thử vận may trước đó rồi nha!',
      })
    }

    const now = Date.now()
    pruneStalePendingDraws(now)

    const countdownMs = getActiveCountdownMs()
    const drawId = crypto.randomUUID()
    const lease = acquireSoftDrawLease(tokenData.codeKey, drawId, now, countdownMs + 3000)

    if (!lease.ok) {
      if (lease.reason === 'ALREADY_USED') {
        return res.status(409).json({
          success: false,
          code: 'PASSCODE_ALREADY_USED',
          error: 'Mật mã này đã hoàn tất lượt thử vận may trước đó rồi nha!',
        })
      }
      return res.status(409).json({
        success: false,
        code: 'DRAW_IN_PROGRESS',
        retryAfterMs: lease.retryAfterMs || 5000,
        error: 'Mật mã này đang chạy lượt quay 10 giây ở một cửa sổ khác. Cậu vui lòng chờ giây lát nha!',
      })
    }

    const unlockAt = now + countdownMs
    pendingDraws.set(drawId, {
      drawId,
      codeKey: tokenData.codeKey,
      codeDisplay: tokenData.codeDisplay,
      pickedNumbers: [...pickedNumbers].sort((a, b) => a - b),
      rawPickedNumbers: [...pickedNumbers],
      startedAt: now,
      unlockAt,
    })

    return res.status(200).json({
      success: true,
      drawId,
      countdownMs,
      serverStartedAt: now,
      unlockAt,
    })
  })

  // 3. Pha 2 quay thưởng: Hết đúng 10s -> Vô hiệu hóa mã nguyên tử & Trả kết quả tự nhiên
  router.post('/reveal-result', (req, res) => {
    const parsed = revealResultSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_INPUT',
        error: 'Dữ liệu mở kết quả không hợp lệ.',
      })
    }

    const { playToken, drawId } = parsed.data
    const tokenData = verifyTetToken(playToken, 'tet_play')
    if (!tokenData) {
      return res.status(403).json({
        success: false,
        code: 'INVALID_PLAY_TOKEN',
        error: 'Phiên thử vận may đã hết hạn. Cậu vui lòng nhập lại mật mã nha!',
      })
    }

    const draw = pendingDraws.get(drawId)
    if (!draw || draw.codeKey !== tokenData.codeKey) {
      if (isPasscodeUsed(tokenData.codeKey)) {
        return res.status(409).json({
          success: false,
          code: 'PASSCODE_ALREADY_USED',
          error: 'Mật mã này đã hoàn tất lượt thử vận may trước đó rồi nha!',
        })
      }
      return res.status(404).json({
        success: false,
        code: 'DRAW_NOT_FOUND',
        error: 'Phiên quay thưởng không tồn tại hoặc đã hết hạn. Cậu vui lòng chọn lại 2 số nhé!',
      })
    }

    const now = Date.now()
    const totalDuration = Math.max(0, draw.unlockAt - draw.startedAt)
    const jitterToleranceMs = Math.min(300, Math.floor(totalDuration * 0.1))

    if (now < draw.unlockAt - jitterToleranceMs) {
      return res.status(425).json({
        success: false,
        code: 'COUNTDOWN_NOT_FINISHED',
        remainingMs: Math.max(1, draw.unlockAt - now),
        error: 'Vòng quay đang chạy, cậu vui lòng chờ hết đủ 10 giây hồi hộp nha!',
      })
    }

    const consumed = consumePasscodeAtomically(draw.codeKey)
    pendingDraws.delete(drawId)

    if (!consumed.ok) {
      return res.status(409).json({
        success: false,
        code: 'PASSCODE_ALREADY_USED',
        error: 'Mật mã này vừa được hoàn tất ở một phiên khác rồi nha!',
      })
    }

    const winningNumbers = drawZeroWinRateNumbers(draw.rawPickedNumbers)
    const matchedNumbers = draw.rawPickedNumbers.filter((num) => winningNumbers.includes(num))
    const matchCount = matchedNumbers.length
    const tier = matchCount === 2 ? 'WIN_2' : matchCount === 1 ? 'WIN_1' : 'WIN_0'

    if (tier === 'WIN_0') {
      return res.status(200).json({
        success: true,
        tier: 'WIN_0',
        matchCount: 0,
        pickedNumbers: draw.rawPickedNumbers,
        winningNumbers,
        matchedNumbers: [],
        message: 'Chúc cậu may mắn trong lần tiếp theo nha!',
      })
    }

    const voucherCode = tier === 'WIN_1' ? generateTet10VoucherDisplayCode() : null
    const claimId = crypto.randomUUID()
    const claimToken = signTetToken({
      purpose: 'tet_claim',
      claimId,
      tier,
      matchCount,
      codeKey: draw.codeKey,
      codeDisplay: draw.codeDisplay,
      pickedNumbers: draw.rawPickedNumbers,
      winningNumbers,
      matchedNumbers,
      voucherCode,
      remainingCodes: consumed.remainingCodes,
      exp: Date.now() + CLAIM_TOKEN_TTL_MS,
    })

    return res.status(200).json({
      success: true,
      tier,
      matchCount,
      pickedNumbers: draw.rawPickedNumbers,
      winningNumbers,
      matchedNumbers,
      voucherCode,
      claimToken,
    })
  })

  // 4. Khôi phục form nếu khách lỡ reload ngay sau khi thấy kết quả trúng thưởng
  router.post('/claim-status', (req, res) => {
    const parsed = claimStatusSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(200).json({ success: true, active: false })
    }

    const data = verifyTetToken(parsed.data.claimToken, 'tet_claim')
    if (!data || isClaimCompleted(data.claimId)) {
      return res.status(200).json({ success: true, active: false })
    }

    return res.status(200).json({
      success: true,
      active: true,
      tier: data.tier,
      matchCount: data.matchCount,
      pickedNumbers: data.pickedNumbers,
      winningNumbers: data.winningNumbers,
      matchedNumbers: data.matchedNumbers,
      voucherCode: data.voucherCode || null,
    })
  })

  // 5. Gửi Gmail 2 chiều (Khách hàng + Admin) — Zero-DB, Zero-Sheet, Idempotent
  router.post('/claim', claimLimiter, async (req, res) => {
    const rawToken = typeof req.body?.claimToken === 'string' ? req.body.claimToken : ''
    const tokenData = verifyTetToken(rawToken, 'tet_claim')
    if (!tokenData) {
      return res.status(403).json({
        success: false,
        code: 'INVALID_CLAIM_TOKEN',
        error: 'Phiên xác nhận nhận thưởng không hợp lệ hoặc đã hết hạn. Cậu vui lòng liên hệ Zalo 0973 486 218 để được hỗ trợ!',
      })
    }

    const schema = tokenData.tier === 'WIN_2' ? win2ClaimSchema : baseClaimSchema
    const parsed = schema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_CLAIM_FORM',
        error: parsed.error.issues?.[0]?.message || 'Vui lòng điền đầy đủ và chính xác các thông tin bắt buộc.',
      })
    }

    const normalizedPhone = normalizeAndValidateVnPhone(parsed.data.customerPhone)
    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_PHONE',
        error: 'Số điện thoại Việt Nam chưa hợp lệ (gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09).',
      })
    }

    if (!tryBeginClaim(tokenData.claimId)) {
      if (isClaimCompleted(tokenData.claimId)) {
        return res.status(409).json({
          success: false,
          code: 'ALREADY_CLAIMED',
          error: 'Thông tin nhận thưởng của lượt chơi này đã được xác nhận và gửi Gmail thành công trước đó rồi nha!',
        })
      }
      return res.status(409).json({
        success: false,
        code: 'CLAIM_IN_PROGRESS',
        error: 'Hệ thống đang gửi email xác nhận, cậu vui lòng chờ trong giây lát nha!',
      })
    }

    try {
      await sendTetWinnerEmails({
        tier: tokenData.tier,
        customerName: parsed.data.customerName,
        customerPhone: normalizedPhone,
        customerEmail: parsed.data.customerEmail,
        shippingAddress: tokenData.tier === 'WIN_2' ? parsed.data.shippingAddress : '',
        selectedProduct: tokenData.tier === 'WIN_2' ? parsed.data.selectedProduct : '',
        voucherCode: tokenData.voucherCode || '',
        passcodeDisplay: tokenData.codeDisplay,
        pickedNumbers: tokenData.pickedNumbers,
        winningNumbers: tokenData.winningNumbers,
        matchedNumbers: tokenData.matchedNumbers,
        remainingCodes: tokenData.remainingCodes,
        claimId: tokenData.claimId,
      })

      finalizeClaim(tokenData.claimId)

      return res.status(200).json({
        success: true,
        redirectTo: '/',
        message: 'Đã gửi email xác nhận thành công! Đang đưa cậu về trang chủ QuanNguyenS...',
      })
    } catch (err) {
      releaseFailedClaim(tokenData.claimId)
      const status = err?.status && Number.isInteger(err.status) ? err.status : 502
      return res.status(status).json({
        success: false,
        code: err?.code || 'EMAIL_DELIVERY_FAILED',
        error: err?.message || 'Không thể gửi email xác nhận lúc này. Cậu vui lòng kiểm tra lại Email và thử lại nha!',
      })
    }
  })

  return router
}

/**
 * Điểm gắn duy nhất của dự án nhỏ thời vụ vào Express server chính.
 */
export function mountTetLuckyCampaign(app, options = {}) {
  app.use('/api/tet-lucky', createTetLuckyRouter())

  // Tự khôi phục trạng thái 50 mật mã bất đồng bộ khi khởi động (không chặn boot, không phụ thuộc server/index.js)
  if (!options.skipCloudRestore && !isTetTestEnvironment()) {
    const bootRestoreTimer = setTimeout(() => {
      restoreTetStateFromCloud().catch(() => {})
    }, 500)
    if (bootRestoreTimer.unref) bootRestoreTimer.unref()
  }
}

export default {
  mountTetLuckyCampaign,
  createTetLuckyRouter,
  drawZeroWinRateNumbers,
  signTetToken,
  verifyTetToken,
  setTetCountdownMsForTests,
  setTetDrawRngForTests,
  __resetTetCampaignForTests,
}
