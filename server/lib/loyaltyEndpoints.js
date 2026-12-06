// server/lib/loyaltyEndpoints.js
import crypto from 'crypto'
import { requireAdminAuth } from './adminAuth.js'
import { logSecurityAudit } from './auditLogger.js'
import {
  parseCookies,
  setLoyaltySessionCookie,
  clearLoyaltySessionCookie,
  verifyCsrfOrigin,
} from './customerSessionMiddleware.js'
import { createRateLimiter } from './rateLimiter.js'
import { verifyTurnstileToken } from './turnstileService.js'
import { hashClientMetadata } from './authCrypto.js'
import { isLoyaltyEnabled, LOYALTY_RULES, LOYALTY_TIERS } from './loyalty/loyaltyConfig.js'
import {
  getMemberById,
  getMemberByAccountId,
  updateMember,
  anonymizeAndCloseMember,
  listMembers,
  countMembers,
  listAlerts,
  resolveAlert,
  createAlert,
  maskPhone,
  findLoyaltySessionByToken,
  getLoyaltyDb,
} from './loyalty/loyaltyDb.js'
import { sendLoyaltyOtp, verifyLoyaltyOtp } from './loyalty/phoneVerifier.js'
import { enrollLoyaltyMember, authenticateMemberByOtp } from './loyalty/enrollment.js'
import { STANDARD_SHIPPING_FEE } from '../../src/lib/pricingCalculator.js'
import {
  recordLedgerEntry,
  getMemberPointsBalance,
  getMemberRollingSpend,
  getMemberLedgerHistory,
  recordAdminPointsAdjustment,
  reconcileMemberBalance,
} from './loyalty/ledger.js'
import { redeemPointsForVoucher } from './loyalty/redemption.js'
import { getMemberBenefitsOverview, previewCheckoutBenefits } from './loyalty/benefits.js'
import { claimOrderPointsWithOtp } from './loyalty/orderHook.js'
import { runAllDailyLoyaltyJobs } from './loyalty/jobs.js'
import { normalizeVietnamesePhone, isValidVietnamesePhone } from './smsService.js'
import {
  handleTelegramWebhookUpdate,
  startTelegramPolling,
  syncTelegramWebhook,
  getTelegramConfigDiagnostics,
  validateTelegramWebhookSecret,
} from './loyalty/otpProviders/index.js'
import { isProductionEnv } from './shopConfig.js'
import { getClientIp } from './clientIp.js'
import { redactSecretsInText } from './httpClient.js'
import { isNodeTestRunner, isAutomatedTestEnvironment } from './emailRecipientGuard.js'

/**
 * Middleware phân giải phiên Hội viên từ Cookie hoặc Bearer Token
 */
export function resolveLoyaltyMember(req, res, next) {
  let token = null

  const authHeader = req.headers.authorization
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim()
  } else {
    const cookies = parseCookies(req.headers.cookie)
    token =
      cookies.qns_loyalty_session ||
      cookies['__Host-qns_loyalty_session'] ||
      cookies.qns_session ||
      cookies['__Host-qns_session'] ||
      null
  }

  if (token) {
    const session = findLoyaltySessionByToken(token)
    if (session && (session.member_status ?? session.status) === 'active') {
      const resolvedMemberId = session.member_id || session.id
      req.loyaltyMember = {
        ...session,
        session_id: session.id,
        id: resolvedMemberId,
        member_id: resolvedMemberId,
        status: session.member_status || session.status || 'active',
      }
      return next()
    }
  }

  // Fallback: nếu đã có customerAccount từ session trước đó
  if (req.customerAccount) {
    // Chỉ tin account_id đã liên kết; KHÔNG fallback theo SĐT chưa xác minh (chống chiếm quyền hội viên)
    const member = req.customerAccount.id ? getLoyaltyDb().prepare('SELECT * FROM loyalty_members WHERE account_id = ?').get(req.customerAccount.id) : null
    if (member && member.status === 'active') {
      req.loyaltyMember = member
      return next()
    }
  }

  req.loyaltyMember = null
  next()
}

/**
 * Middleware yêu cầu bắt buộc phải có phiên Hội viên
 */
function requireLoyaltyAuth(req, res, next) {
  if (!req.loyaltyMember) {
    return res.status(401).json({
      success: false,
      code: 'LOYALTY_AUTH_REQUIRED',
      error: 'Vui lòng đăng nhập hoặc xác thực số điện thoại để tiếp tục',
    })
  }
  next()
}


/**
 * Chống chèn công thức Excel (CSV Formula Injection)
 */
function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '""'
  let str = String(value).trim()
  // Nếu bắt đầu bằng các ký tự nguy hiểm: =, +, -, @, tab, cr
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  // Escape dấu ngoặc kép
  return `"${str.replace(/"/g, '""')}"`
}

/**
 * Đăng ký toàn bộ API endpoints cho hệ thống Loyalty
 */
const loyaltyOtpIpLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 5,
  message: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau 1 phút.',
})

const loyaltyVerifyIpLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  message: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau giây lát.',
})

export function startLoyaltyBackgroundServices() {
  try {
    syncTelegramWebhook()
      .then((res) => {
        if (
          !res?.ok &&
          res?.action === 'failed' &&
          res?.reason !== 'INVALID_WEBHOOK_SECRET' &&
          !isNodeTestRunner() &&
          !isAutomatedTestEnvironment()
        ) {
          const retryTimer = setTimeout(() => {
            syncTelegramWebhook().catch(() => {})
          }, 15000)
          retryTimer.unref?.()
        }
      })
      .catch(() => {})
    startTelegramPolling()
  } catch (pollErr) {
    console.warn('⚠️ [TELEGRAM BOT START WARNING]:', pollErr?.message || pollErr)
  }
}

export function registerLoyaltyEndpoints(app, options = {}) {
  // ── 1. GỬI MÃ OTP XÁC THỰC SĐT (PUBLIC) ─────────────────────
  app.post('/api/loyalty/phone/send-otp', loyaltyOtpIpLimiter, async (req, res) => {
    try {
      const { phone, email, fullName, purpose: rawPurpose = 'enrollment', turnstileToken } = req.body || {}
      const purpose = rawPurpose === 'enroll' ? 'enrollment' : rawPurpose
      const clientIp = getClientIp(req)
      const userAgent = req.headers['user-agent'] || ''

      // Xác minh Cloudflare Turnstile Captcha
      const captchaToken = turnstileToken || req.headers['cf-turnstile-response'] || null
      const turnstileResult = await verifyTurnstileToken(captchaToken, clientIp)
      if (!turnstileResult.success) {
        return res.status(400).json({
          success: false,
          error: turnstileResult.error || 'Xác minh an toàn Captcha không thành công',
        })
      }

      const db = getLoyaltyDb()
      const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000
      const { ipHash } = hashClientMetadata(clientIp, userAgent)

      // Kiểm tra hạn mức IP trong 24h
      const maxIpDaily = Number(process.env.LOYALTY_OTP_DAILY_LIMIT_PER_IP) || 20
      const ipDailyCount = db.prepare('SELECT COUNT(*) as count FROM loyalty_phone_verifications WHERE ip_hash = ? AND created_at > ?').get(ipHash, oneDayAgo)?.count || 0
      if (ipDailyCount >= maxIpDaily) {
        return res.status(429).json({
          success: false,
          errorCode: 'IP_DAILY_LIMIT_EXCEEDED',
          error: 'Địa chỉ mạng của bạn đã vượt quá giới hạn gửi mã trong ngày. Vui lòng thử lại vào ngày mai.',
        })
      }

      // Kiểm tra trần ngân sách hệ thống trong 24h
      const dailyBudget = Number(process.env.LOYALTY_OTP_DAILY_BUDGET_COUNT) || 200
      const totalDailyCount = db.prepare('SELECT COUNT(*) as count FROM loyalty_phone_verifications WHERE created_at > ?').get(oneDayAgo)?.count || 0
      if (totalDailyCount >= dailyBudget) {
        createAlert({
          type: 'SYSTEM_ERROR',
          severity: 'critical',
          title: 'Hệ thống chạm trần ngân sách gửi OTP trong ngày (Daily Budget)',
          details: { totalDailyCount, dailyBudget },
        })
        return res.status(429).json({
          success: false,
          errorCode: 'DAILY_BUDGET_EXCEEDED',
          error: 'Hệ thống gửi mã tạm thời bảo trì hạn mức. Quý khách vui lòng liên hệ hotline.',
        })
      }

      const result = await sendLoyaltyOtp({
        phone,
        email: email || req.customerAccount?.email || req.loyaltyMember?.email || '',
        fullName: fullName || req.customerAccount?.fullName || req.loyaltyMember?.full_name || '',
        purpose,
        ip: clientIp,
        userAgent,
      })

      if (!result.success) {
        return res.status(400).json(result)
      }

      return res.status(200).json(result)
    } catch (err) {
      console.error('❌ [SEND OTP ENDPOINT ERROR]', err)
      return res.status(500).json({ success: false, error: 'Có lỗi xảy ra khi gửi mã xác thực' })
    }
  })

  // ── 2. XÁC THỰC MÃ OTP (PUBLIC) ─────────────────────────────
  app.post('/api/loyalty/phone/verify-otp', loyaltyVerifyIpLimiter, (req, res) => {
    try {
      const { phone, code, purpose = 'enrollment' } = req.body || {}
      const result = verifyLoyaltyOtp({ phone, code, purpose })

      if (!result.success) {
        return res.status(400).json(result)
      }

      return res.status(200).json(result)
    } catch (err) {
      console.error('❌ [VERIFY OTP ENDPOINT ERROR]', err)
      return res.status(500).json({ success: false, error: 'Có lỗi xảy ra khi xác thực mã' })
    }
  })

  // ── 3. ĐĂNG KÝ HỘI VIÊN MỚI (PUBLIC / VOLUNTARY) ───────────
  app.post('/api/loyalty/enroll', verifyCsrfOrigin, async (req, res) => {
    try {
      const {
        fullName,
        phone,
        email,
        birthDay,
        birthMonth,
        marketingOptIn,
      } = req.body || {}

      const otpCode = req.body?.otpCode || req.body?.otp
      const consentToTerms = req.body?.consentToTerms ?? req.body?.consentTerms
      const ageConsent = req.body?.ageConsent ?? req.body?.consentAge

      const clientIp = getClientIp(req)
      const userAgent = req.headers['user-agent'] || ''
      const accountId = req.customerAccount?.id || null

      const result = await enrollLoyaltyMember({
        fullName,
        phone,
        otpCode,
        email,
        birthDay,
        birthMonth,
        consentToTerms,
        ageConsent,
        marketingOptIn,
        accountId,
        ip: clientIp,
        userAgent,
        allowLoginIfExisting: req.body?.allowLoginIfExisting ?? true,
      })

      if (!result.success) {
        return res.status(400).json(result)
      }

      if (result.sessionToken) {
        setLoyaltySessionCookie(res, result.sessionToken)
      }

      logSecurityAudit({
        userId: result.member?.id,
        action: 'LOYALTY_ENROLL',
        status: 'SUCCESS',
        ip: clientIp,
        userAgent,
        details: { phone: maskPhone(result.member?.phone), tier: result.member?.tier },
      })

      return res.status(201).json(result)
    } catch (err) {
      console.error('❌ [ENROLL ENDPOINT ERROR]', err)
      return res.status(500).json({ success: false, error: 'Không thể xử lý yêu cầu đăng ký' })
    }
  })

  // ── 4. ĐĂNG NHẬP HỘI VIÊN BẰNG SĐT + OTP ────────────────────
  app.post('/api/loyalty/login', verifyCsrfOrigin, async (req, res) => {
    try {
      const { phone } = req.body || {}
      const otpCode = req.body?.otpCode || req.body?.otp
      const clientIp = getClientIp(req)
      const userAgent = req.headers['user-agent'] || ''

      const result = await authenticateMemberByOtp({
        phone,
        otpCode,
        ip: clientIp,
        userAgent,
      })

      if (!result.success) {
        return res.status(401).json(result)
      }

      if (result.sessionToken) {
        setLoyaltySessionCookie(res, result.sessionToken)
      }

      logSecurityAudit({
        userId: result.member?.id,
        action: 'LOYALTY_LOGIN',
        status: 'SUCCESS',
        ip: clientIp,
        userAgent,
        details: { phone: maskPhone(result.member?.phone) },
      })

      return res.status(200).json(result)
    } catch (err) {
      console.error('❌ [LOGIN ENDPOINT ERROR]', err)
      return res.status(500).json({ success: false, error: 'Không thể xử lý đăng nhập' })
    }
  })

  // ── 5. LẤY THÔNG TIN HỘI VIÊN (/api/loyalty/me) ─────────────
  app.get('/api/loyalty/me', resolveLoyaltyMember, requireLoyaltyAuth, (req, res) => {
    try {
      const overview = getMemberBenefitsOverview(req.loyaltyMember.id || req.loyaltyMember.member_id)
      if (!overview) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy thông tin hội viên' })
      }
      return res.status(200).json({ success: true, ...overview })
    } catch (err) {
      console.error('❌ [LOYALTY ME ERROR]', err)
      return res.status(500).json({ success: false, error: 'Có lỗi xảy ra khi tải hồ sơ hội viên' })
    }
  })

  // ── 5.1 CẬP NHẬT NGÀY SINH HỘI VIÊN (1 LẦN DUY NHẤT) ────────
  app.patch('/api/loyalty/birthday', verifyCsrfOrigin, resolveLoyaltyMember, requireLoyaltyAuth, (req, res) => {
    try {
      const memberId = req.loyaltyMember.id || req.loyaltyMember.member_id
      const current = getMemberById(memberId)
      if (!current) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy hồ sơ hội viên' })
      }

      if (current.birth_day && current.birth_month) {
        return res.status(400).json({
          success: false,
          error: 'Ngày sinh đã được cập nhật trước đó và được khóa cố định theo chính sách bảo mật.',
        })
      }

      const { birthDay, birthMonth } = req.body || {}
      const d = Number(birthDay)
      const m = Number(birthMonth)

      if (!Number.isInteger(d) || d < 1 || d > 31) {
        return res.status(400).json({ success: false, error: 'Ngày sinh không hợp lệ (từ 1 đến 31)' })
      }
      if (!Number.isInteger(m) || m < 1 || m > 12) {
        return res.status(400).json({ success: false, error: 'Tháng sinh không hợp lệ (từ 1 đến 12)' })
      }

      const updated = updateMember(memberId, {
        birth_day: d,
        birth_month: m,
      })

      logSecurityAudit({
        userId: memberId,
        action: 'LOYALTY_SET_BIRTHDAY',
        status: 'SUCCESS',
        ip: getClientIp(req),
        details: { birthDay: d, birthMonth: m },
      })

      return res.status(200).json({
        success: true,
        message: 'Đã cập nhật ngày sinh thành công! Bạn sẽ nhận voucher sinh nhật vào tháng sinh.',
        member: updated,
      })
    } catch (err) {
      console.error('❌ [SET BIRTHDAY ERROR]', err)
      return res.status(500).json({ success: false, error: 'Không thể cập nhật ngày sinh lúc này' })
    }
  })

  // ── 6. ĐỔI ĐIỂM THƯỞNG LẤY VOUCHER ─────────────────────────
  app.post('/api/loyalty/redeem-points', verifyCsrfOrigin, resolveLoyaltyMember, requireLoyaltyAuth, (req, res) => {
    try {
      const memberId = req.loyaltyMember.id || req.loyaltyMember.member_id
      const { points = 10, orderId = null } = req.body || {}
      const otpCode = req.body?.otpCode || req.body?.otp || null

      const result = redeemPointsForVoucher({
        memberId,
        pointsToRedeem: Number(points) || 10,
        orderId,
        phone: req.loyaltyMember.phone,
        otpCode,
        stepUpVerified: false, // KHÔNG bao giờ tin cờ do client gửi lên
      })

      if (!result.success) {
        return res.status(400).json(result)
      }

      logSecurityAudit({
        userId: memberId,
        action: 'LOYALTY_REDEEM',
        status: 'SUCCESS',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: { points, voucherCode: result.voucher?.code },
      })

      return res.status(200).json(result)
    } catch (err) {
      console.error('❌ [REDEEM ENDPOINT ERROR]', err)
      return res.status(500).json({ success: false, error: 'Có lỗi xảy ra khi đổi điểm' })
    }
  })

  // ── 7. XEM TRƯỚC ƯU ĐÃI KHI THANH TOÁN (CHECKOUT PREVIEW) ───
  app.post('/api/loyalty/checkout-preview', resolveLoyaltyMember, (req, res) => {
    try {
      const { subtotal, paymentMethod, voucherCode, isMixedPreOrder = false, deliveryOption = 'COMBINED' } = req.body || {}
      const memberId = req.loyaltyMember ? (req.loyaltyMember.member_id || req.loyaltyMember.id) : null

      const preview = previewCheckoutBenefits({
        memberId,
        phone: null, // Chỉ áp dụng quyền lợi theo phiên hội viên đã xác thực, tránh dò SĐT hoặc lệch giá checkout
        subtotal: Number(subtotal) || 0,
        paymentMethod: paymentMethod || 'COD',
        voucherCode: voucherCode ? String(voucherCode).trim() : null,
        originalShippingFee: STANDARD_SHIPPING_FEE,
        isMixedPreOrder: Boolean(isMixedPreOrder),
        deliveryOption: deliveryOption === 'SPLIT_SHIPPING' ? 'SPLIT_SHIPPING' : 'COMBINED',
      })

      return res.status(200).json({ success: true, ...preview })
    } catch (err) {
      console.error('❌ [CHECKOUT PREVIEW ERROR]', err)
      return res.status(500).json({ success: false, error: 'Không thể tính toán ưu đãi' })
    }
  })

  // ── 8. NHẬN ĐIỂM CHO ĐƠN HÀNG TRONG VÒNG 7 NGÀY (CLAIM) ────
  app.post('/api/loyalty/claim-order', verifyCsrfOrigin, async (req, res) => {
    try {
      const { orderId, phone, otpCode } = req.body || {}
      if (!orderId || !phone || !otpCode) {
        return res.status(400).json({ success: false, error: 'Vui lòng cung cấp mã đơn hàng, số điện thoại và mã OTP' })
      }

      const db = getLoyaltyDb()
      const orderRow = db.prepare('SELECT * FROM orders WHERE order_id = ?').get(orderId)
      if (!orderRow) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy đơn hàng' })
      }

      const order = {
        orderId: orderRow.order_id,
        status: orderRow.status,
        subtotal: orderRow.subtotal,
        discount: orderRow.discount,
        customerPhone: orderRow.customer_phone,
        created_at: orderRow.created_at,
      }

      const claimResult = await claimOrderPointsWithOtp({
        order,
        phone,
        otpCode,
      })

      if (!claimResult.success) {
        return res.status(400).json(claimResult)
      }

      return res.status(200).json({
        success: true,
        message: `Đã nhận thành công ${claimResult.pointsEarned} điểm cho đơn hàng #${orderId}`,
        pointsEarned: claimResult.pointsEarned,
      })
    } catch (err) {
      console.error('❌ [CLAIM ORDER ERROR]', err)
      return res.status(500).json({ success: false, error: 'Không thể nhận điểm cho đơn hàng' })
    }
  })

  // ── 9. ĐÓNG TÀI KHOẢN VÀ ẨN DANH HÓA DỮ LIỆU CÁ NHÂN ───────
  app.post('/api/loyalty/close', verifyCsrfOrigin, resolveLoyaltyMember, requireLoyaltyAuth, (req, res) => {
    try {
      const memberId = req.loyaltyMember.id || req.loyaltyMember.member_id
      const { reason = 'Khách hàng yêu cầu đóng tài khoản' } = req.body || {}

      const success = anonymizeAndCloseMember(memberId, reason)
      if (!success) {
        return res.status(400).json({ success: false, error: 'Không thể đóng tài khoản' })
      }

      clearLoyaltySessionCookie(res)

      logSecurityAudit({
        userId: memberId,
        action: 'LOYALTY_CLOSE_ACCOUNT',
        status: 'SUCCESS',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: { reason },
      })

      return res.status(200).json({
        success: true,
        message: 'Tài khoản Hội viên của bạn đã được đóng và dữ liệu cá nhân đã được ẩn danh hóa an toàn.',
      })
    } catch (err) {
      console.error('❌ [CLOSE LOYALTY ERROR]', err)
      return res.status(500).json({ success: false, error: 'Có lỗi xảy ra khi đóng tài khoản' })
    }
  })

  // ═════════════════════════════════════════════════════════════
  // ── ADMIN ENDPOINTS (BẢO VỆ CHẶT CHẼ BỞI requireAdminAuth) ──
  // ═════════════════════════════════════════════════════════════

  // ── A. TỔNG QUAN HỘI VIÊN (/api/admin/loyalty/summary) ──────
  app.get('/api/admin/loyalty/summary', requireAdminAuth, (req, res) => {
    try {
      const db = getLoyaltyDb()
      const now = new Date()
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString()

      // Phân bổ theo hạng
      const tierCounts = { MEMBER: 0, SILVER: 0, GOLD: 0, DIAMOND: 0 }
      const tierRows = db.prepare('SELECT tier, COUNT(*) as count FROM loyalty_members WHERE status != ? GROUP BY tier').all('closed')
      for (const r of tierRows) {
        if (tierCounts[r.tier] !== undefined) tierCounts[r.tier] = r.count
      }

      const totalMembers = Object.values(tierCounts).reduce((a, b) => a + b, 0)
      const new7d = db.prepare('SELECT COUNT(*) as count FROM loyalty_members WHERE created_at >= ?').get(sevenDaysAgo)?.count || 0
      const new30d = db.prepare('SELECT COUNT(*) as count FROM loyalty_members WHERE created_at >= ?').get(thirtyDaysAgo)?.count || 0

      // Tổng điểm đang lưu hành & giá trị nợ điểm (điểm × 5.000đ)
      const pointsRow = db.prepare('SELECT COALESCE(SUM(points_delta), 0) as total FROM loyalty_ledger').get()
      const totalPointsInCirculation = Math.max(0, Number(pointsRow?.total || 0))
      const pointsLiabilityVnd = totalPointsInCirculation * 5000

      // Thống kê voucher
      const voucherStats = db.prepare(`
        SELECT 
          COUNT(*) as totalIssued,
          SUM(CASE WHEN used = 1 THEN 1 ELSE 0 END) as totalUsed,
          SUM(CASE WHEN used = 0 AND (expires_at IS NULL OR expires_at > ?) THEN 1 ELSE 0 END) as totalActive
        FROM vouchers
      `).get(now.toISOString())

      // Cảnh báo mở
      const openAlertsCount = db.prepare("SELECT COUNT(*) as count FROM loyalty_alerts WHERE status = 'open'").get()?.count || 0

      return res.status(200).json({
        success: true,
        summary: {
          totalMembers,
          tierCounts,
          new7d,
          new30d,
          totalPointsInCirculation,
          pointsLiabilityVnd,
          vouchers: {
            issued: voucherStats?.totalIssued || 0,
            used: voucherStats?.totalUsed || 0,
            active: voucherStats?.totalActive || 0,
          },
          openAlertsCount,
        },
      })
    } catch (err) {
      console.error('❌ [ADMIN LOYALTY SUMMARY ERROR]', err)
      return res.status(500).json({ success: false, error: 'Không thể tải số liệu tổng quan hội viên' })
    }
  })

  // ── B. DANH SÁCH HỘI VIÊN + TÌM KIẾM + PHÂN TRANG ───────────
  app.get('/api/admin/loyalty/members', requireAdminAuth, (req, res) => {
    try {
      const { tier, status, search, limit = 50, offset = 0 } = req.query
      const members = listMembers({
        tier,
        status,
        search,
        limit: Math.min(100, Math.max(1, Number(limit) || 50)),
        offset: Math.max(0, Number(offset) || 0),
      })
      const total = countMembers({ tier, status, search })

      // MẶC ĐỊNH MASK SỐ ĐIỆN THOẠI TRÊN DANH SÁCH ĐỂ BẢO VỆ DỮ LIỆU CÁ NHÂN
      const sanitized = members.map((m) => {
        const balance = getMemberPointsBalance(m.id)
        return {
          id: m.id,
          maskedPhone: maskPhone(m.phone),
          fullName: m.full_name,
          email: m.email,
          tier: m.tier,
          tierChangedAt: m.tier_changed_at,
          status: m.status,
          pointsBalance: balance,
          createdAt: m.created_at,
        }
      })

      return res.status(200).json({
        success: true,
        members: sanitized,
        total,
        limit: Number(limit) || 50,
        offset: Number(offset) || 0,
      })
    } catch (err) {
      console.error('❌ [ADMIN LOYALTY MEMBERS LIST ERROR]', err)
      return res.status(500).json({ success: false, error: 'Không thể tải danh sách hội viên' })
    }
  })

  // ── C. HIỆN SỐ ĐIỆN THOẠI ĐẦY ĐỦ (CÓ NHẬT KÝ KIỂM TOÁN) ──────
  app.post('/api/admin/loyalty/members/:id/unmask-phone', requireAdminAuth, (req, res) => {
    try {
      const member = getMemberById(req.params.id)
      if (!member) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy hội viên' })
      }

      logSecurityAudit({
        userId: req.params.id,
        action: 'ADMIN_UNMASK_PHONE',
        status: 'SUCCESS',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: { memberId: member.id, adminSession: req.adminSession?.token?.slice(0, 8) },
      })

      return res.status(200).json({
        success: true,
        phone: member.phone,
      })
    } catch (err) {
      return res.status(500).json({ success: false, error: 'Không thể mở che số điện thoại' })
    }
  })

  // ── D. CHI TIẾT HỘI VIÊN + SỔ CÁI + ĐỐI SOÁT ────────────────
  app.get('/api/admin/loyalty/members/:id', requireAdminAuth, (req, res) => {
    try {
      const member = getMemberById(req.params.id)
      if (!member) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy hội viên' })
      }

      const db = getLoyaltyDb()
      const balance = getMemberPointsBalance(member.id)
      const rollingSpend = getMemberRollingSpend(member.id)
      const ledgerHistory = getMemberLedgerHistory(member.id, { limit: 100 })
      const tierHistory = db.prepare('SELECT * FROM loyalty_tier_history WHERE member_id = ? ORDER BY created_at DESC').all(member.id)
      const vouchers = db.prepare('SELECT * FROM vouchers WHERE member_id = ? ORDER BY created_at DESC').all(member.id)
      const alerts = db.prepare('SELECT * FROM loyalty_alerts WHERE member_id = ? ORDER BY created_at DESC').all(member.id)

      return res.status(200).json({
        success: true,
        member: {
          ...member,
          maskedPhone: maskPhone(member.phone),
          pointsBalance: balance,
          rollingSpend,
        },
        ledgerHistory,
        tierHistory,
        vouchers,
        alerts,
      })
    } catch (err) {
      console.error('❌ [ADMIN MEMBER DETAIL ERROR]', err)
      return res.status(500).json({ success: false, error: 'Không thể tải chi tiết hội viên' })
    }
  })

  // ── E. ĐIỀU CHỈNH ĐIỂM THỦ CÔNG (ADMIN ADJUST) ───────────────
  app.post('/api/admin/loyalty/members/:id/adjust-points', requireAdminAuth, (req, res) => {
    try {
      const { pointsDelta, reason, overrideMaxLimit = false } = req.body || {}
      const memberId = req.params.id

      const result = recordAdminPointsAdjustment({
        memberId,
        pointsDelta,
        reason,
        adminId: req.adminSession?.token ? 'admin_session' : 'admin_root',
        overrideMaxLimit: Boolean(overrideMaxLimit),
      })

      logSecurityAudit({
        userId: memberId,
        action: 'ADMIN_POINTS_ADJUST',
        status: 'SUCCESS',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: { pointsDelta, reason },
      })

      return res.status(200).json({
        success: true,
        message: `Đã điều chỉnh ${pointsDelta > 0 ? '+' : ''}${pointsDelta} điểm thành công`,
        entry: result.entry,
      })
    } catch (err) {
      console.error('❌ [ADJUST POINTS ERROR]', err)
      const isProd = process.env.NODE_ENV === 'production'
      const isExpectedValidation =
        err?.message &&
        (err.message.includes('Số điểm điều chỉnh') ||
          err.message.includes('lý do điều chỉnh') ||
          err.message.includes('tối đa ±') ||
          err.message.includes('số dư hiện tại'))
      if (!isExpectedValidation) {
        return res.status(500).json({
          success: false,
          error: isProd ? 'Không thể điều chỉnh điểm lúc này' : err.message,
        })
      }
      return res.status(400).json({ success: false, error: err.message })
    }
  })

  // ── F. KHÓA / MỞ KHÓA TRẠNG THÁI HỘI VIÊN ──────────────────
  app.post('/api/admin/loyalty/members/:id/status', requireAdminAuth, (req, res) => {
    try {
      const { status, reason } = req.body || {}
      if (!['active', 'frozen', 'closed'].includes(status)) {
        return res.status(400).json({ success: false, error: 'Trạng thái không hợp lệ (active, frozen, closed)' })
      }
      if (!reason || !reason.trim()) {
        return res.status(400).json({ success: false, error: 'Bắt buộc nhập lý do thay đổi trạng thái' })
      }

      const updated = updateMember(req.params.id, { status })
      if (!updated) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy hội viên' })
      }

      logSecurityAudit({
        userId: req.params.id,
        action: 'ADMIN_MEMBER_STATUS_CHANGE',
        status: 'SUCCESS',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: { newStatus: status, reason },
      })

      return res.status(200).json({ success: true, member: updated })
    } catch (err) {
      return res.status(500).json({ success: false, error: 'Không thể cập nhật trạng thái hội viên' })
    }
  })

  // ── G. HÀNG ĐỢI CẢNH BÁO BẤT THƯỜNG (ALERTS) ────────────────
  app.get('/api/admin/loyalty/alerts', requireAdminAuth, (req, res) => {
    try {
      const { status = 'open', limit = 50, offset = 0 } = req.query
      const alerts = listAlerts({ status, limit: Number(limit) || 50, offset: Number(offset) || 0 })
      return res.status(200).json({ success: true, alerts })
    } catch (err) {
      return res.status(500).json({ success: false, error: 'Không thể tải danh sách cảnh báo' })
    }
  })

  app.post('/api/admin/loyalty/alerts/:id/resolve', requireAdminAuth, (req, res) => {
    try {
      const { notes = '' } = req.body || {}
      const success = resolveAlert(req.params.id, 'admin', notes)
      return res.status(200).json({ success })
    } catch (err) {
      return res.status(500).json({ success: false, error: 'Không thể xử lý cảnh báo' })
    }
  })

  // ── H. XUẤT CSV HỘI VIÊN (CHỐNG CSV INJECTION) ───────────────
  app.get('/api/admin/loyalty/export-csv', requireAdminAuth, (req, res) => {
    try {
      const db = getLoyaltyDb()
      const members = db.prepare('SELECT * FROM loyalty_members ORDER BY created_at DESC').all()

      const headers = ['ID', 'Họ Và Tên', 'Số Điện Thoại', 'Hạng', 'Điểm Thưởng', 'Trạng Thái', 'Ngày Đăng Ký']
      const rows = [headers.map(sanitizeCsvCell).join(',')]

      for (const m of members) {
        const balance = getMemberPointsBalance(m.id)
        const row = [
          m.id,
          m.full_name,
          m.phone,
          m.tier,
          balance,
          m.status,
          m.created_at,
        ]
        rows.push(row.map(sanitizeCsvCell).join(','))
      }

      logSecurityAudit({
        action: 'ADMIN_EXPORT_LOYALTY_CSV',
        status: 'SUCCESS',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: { count: members.length },
      })

      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', 'attachment; filename="hoi-vien-quannguyens.csv"')
      return res.send('\uFEFF' + rows.join('\r\n')) // UTF-8 BOM để Excel hiển thị đúng tiếng Việt có dấu
    } catch (err) {
      console.error('❌ [EXPORT CSV ERROR]', err)
      return res.status(500).json({ success: false, error: 'Không thể xuất file CSV' })
    }
  })

  // ── I. KÍCH HOẠT CHẠY CRON JOBS THỦ CÔNG ─────────────────────
  app.post('/api/admin/loyalty/jobs/run', requireAdminAuth, (req, res) => {
    try {
      const result = runAllDailyLoyaltyJobs(new Date())
      return res.status(200).json({ success: true, result })
    } catch (err) {
      console.error('❌ [LOYALTY JOBS ERROR]', err)
      const isProd = process.env.NODE_ENV === 'production'
      return res.status(500).json({
        success: false,
        error: isProd ? 'Không thể chạy tiến trình Loyalty lúc này' : err.message,
      })
    }
  })

  // ── J. TELEGRAM WEBHOOK & CHẨN ĐOÁN TRẠNG THÁI BOT ──────────────
  app.get('/api/admin/telegram/status', requireAdminAuth, async (req, res) => {
    try {
      const diagnostics = getTelegramConfigDiagnostics(process.env)
      let liveTelegram = { checked: false, ok: false, bot: null, webhook: null, error: null }

      if (diagnostics.botToken.valid) {
        const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim()
        liveTelegram.checked = true
        try {
          const [meRes, whRes] = await Promise.all([
            fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(6000) }),
            fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`, { signal: AbortSignal.timeout(6000) }),
          ])
          const [meData, whData] = await Promise.all([meRes.json(), whRes.json()])
          liveTelegram.ok = Boolean(meData?.ok && whData?.ok)
          if (meData?.ok && meData.result) {
            liveTelegram.bot = {
              id: meData.result.id,
              username: meData.result.username,
              firstName: meData.result.first_name,
            }
          }
          if (whData?.ok && whData.result) {
            liveTelegram.webhook = {
              url: whData.result.url || '',
              pendingUpdateCount: whData.result.pending_update_count || 0,
              lastErrorDate: whData.result.last_error_date || null,
              lastErrorMessage: whData.result.last_error_message || null,
              allowedUpdates: whData.result.allowed_updates || [],
            }
          }
          if (!liveTelegram.ok) {
            liveTelegram.error = redactSecretsInText(meData?.description || whData?.description || 'Telegram API trả về lỗi')
          }
        } catch (tgErr) {
          liveTelegram.error = redactSecretsInText(tgErr?.message || 'Không thể kết nối Telegram API')
        }
      }

      return res.status(200).json({
        success: true,
        diagnostics,
        liveTelegram,
      })
    } catch (err) {
      return res.status(500).json({ success: false, error: 'Không thể kiểm tra trạng thái Telegram lúc này' })
    }
  })

  app.post('/api/telegram/webhook', async (req, res) => {
    const webhookSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim()
    const enforceWebhookSecret =
      isProductionEnv() ||
      String(process.env.TELEGRAM_WEBHOOK_ENFORCE_SECRET || '').trim().toLowerCase() === 'true'
    if (!webhookSecret) {
      if (enforceWebhookSecret) {
        console.warn('🛑 [TELEGRAM WEBHOOK] Từ chối request vì TELEGRAM_WEBHOOK_SECRET chưa được cấu hình (fail-closed).')
        return res.status(503).json({ ok: false, error: 'Webhook secret is not configured' })
      }
    } else {
      const secretCheck = validateTelegramWebhookSecret(webhookSecret)
      if (!secretCheck.valid) {
        console.warn('⚠️ [TELEGRAM WEBHOOK SECRET CONFIG WARNING]:', secretCheck.message)
        if (enforceWebhookSecret) {
          return res.status(503).json({ ok: false, error: 'Webhook secret configuration is invalid' })
        }
      }
      const rawHeader = req.headers['x-telegram-bot-api-secret-token']
      const providedSecret = String(Array.isArray(rawHeader) ? rawHeader[0] : (rawHeader || ''))
      const expectedSecret = secretCheck.valid ? secretCheck.secret : webhookSecret
      const bufProvided = Buffer.from(providedSecret, 'utf8')
      const bufExpected = Buffer.from(expectedSecret, 'utf8')
      const isAuthorized =
        bufProvided.length === bufExpected.length &&
        crypto.timingSafeEqual(bufProvided, bufExpected)

      if (!isAuthorized) {
        return res.status(401).json({ ok: false, error: 'Unauthorized' })
      }
    }

    try {
      const update = req.body
      const result = await handleTelegramWebhookUpdate(update)
      return res.status(200).json({ ok: true, result })
    } catch (err) {
      console.warn('⚠️ [TELEGRAM WEBHOOK ERROR]:', redactSecretsInText(err?.message || err))
      return res.status(200).json(
        isProductionEnv() ? { ok: true } : { ok: true, error: redactSecretsInText(err?.message || 'Error') }
      )
    }
  })

  // ── K. KIỂM TRA TRẠNG THÁI XÁC THỰC SĐT (PUBLIC, CÓ RATE LIMIT) ────────────
  app.get('/api/loyalty/phone/status', loyaltyVerifyIpLimiter, (req, res) => {
    try {
      const { v: verificationId, phone } = req.query || {}
      const db = getLoyaltyDb()
      let record = null

      if (verificationId) {
        const cleanVId = String(verificationId).trim()
        if (!/^vcode_[a-zA-Z0-9_-]{4,80}$/.test(cleanVId)) {
          return res.status(400).json({ success: false, error: 'Mã phiên xác thực không hợp lệ' })
        }
        record = db
          .prepare(
            'SELECT id, phone, expires_at, attempts, max_attempts, verified, telegram_chat_id, created_at FROM loyalty_phone_verifications WHERE id = ?'
          )
          .get(cleanVId)
      } else if (phone) {
        const cleanPhone = normalizeVietnamesePhone(phone)
        if (!cleanPhone || !isValidVietnamesePhone(cleanPhone)) {
          return res.status(400).json({ success: false, error: 'Số điện thoại không hợp lệ' })
        }
        record = db
          .prepare(
            'SELECT id, phone, expires_at, attempts, max_attempts, verified, telegram_chat_id, created_at FROM loyalty_phone_verifications WHERE phone = ? ORDER BY created_at DESC LIMIT 1'
          )
          .get(cleanPhone)
      }

      if (!record) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy yêu cầu xác thực' })
      }

      const now = Date.now()
      const payload = {
        success: true,
        phone: maskPhone(record.phone),
        delivered: Boolean(record.telegram_chat_id),
        verified: Boolean(record.verified),
        isExpired: now > record.expires_at,
        expiresInSeconds: Math.max(0, Math.ceil((record.expires_at - now) / 1000)),
      }
      // Chỉ trả id khi truy vấn bằng mã phiên (?v=...); truy vấn theo SĐT không được lộ id phiên
      if (verificationId) payload.id = record.id
      return res.status(200).json(payload)
    } catch (err) {
      console.warn('⚠️ [LOYALTY PHONE STATUS ERROR]:', redactSecretsInText(err?.message || err))
      return res.status(500).json({ success: false, error: 'Không thể kiểm tra trạng thái xác thực lúc này' })
    }
  })

  // Đồng bộ cấu hình Webhook và tiến trình nhận tin nhắn Telegram (có thể trì hoãn sau app.listen)
  if (!options?.deferBackgroundSync) {
    startLoyaltyBackgroundServices()
  }
}
