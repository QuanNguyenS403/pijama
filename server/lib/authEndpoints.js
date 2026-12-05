import crypto from 'crypto'
import { createRateLimiter } from './rateLimiter.js'
import { createSignedProofUrl } from './orderTokenService.js'
import {
  upsertUnifiedOAuthAccount,
  createAccount,
  findAccountById,
  findAccountByGoogleId,
  findAccountByFacebookId,
  findAccountByPhone,
  findAccountByEmail,
  markAccountVerified,
  updateMarketingPreferences,
  unsubscribeAccount,
  getAccountStats,
  getMarketingAudience,
  createChallenge,
  findActiveChallenge,
  verifyChallengeAttempt,
  createWelcomeVoucher,
  getVoucherByCode,
  getVoucherByAccountId,
  createBroadcastLog,
  getBroadcastLogs,
  createCustomerSession,
  revokeCustomerSession,
  generateSessionToken,
  updateAccountEmail,
  updateAccountProfile,
  linkIdentityToAccount,
  findAccountByIdentity,
} from './accountDb.js'
import {
  sendVerificationCodeEmail,
  sendWelcomeVoucherEmail,
  sendBroadcastEmail,
  sendGoogleRegisterSuccessEmail,
  sendGoogleLoginNotificationEmail,
  sendOwnerGoogleAuthNotification,
} from './emailAccount.js'
import { validateVoucher } from './voucherValidator.js'
import { requireAdminAuth } from './adminAuth.js'
import { generateOtpCode, verifyUnsubscribeToken, hashSessionToken } from './authCrypto.js'
import { verifyGoogleIdToken, verifyFacebookAccessToken } from './providerOAuth.js'
import {
  setCustomerSessionCookie,
  clearCustomerSessionCookie,
  requireCustomerAuth,
  verifyCsrfOrigin,
  parseCookies,
  COOKIE_NAME,
  HOST_COOKIE_NAME,
} from './customerSessionMiddleware.js'
import {
  createSessionAndTokens,
  setRefreshTokenCookie,
  verifyAccessToken,
  revokeSessionByToken,
  clearRefreshTokenCookie,
  REFRESH_COOKIE_NAME,
} from './tokenService.js'
import { registerEnterpriseAuthEndpoints } from './enterpriseAuthEndpoints.js'
import { logSecurityAudit } from './auditLogger.js'
import { getDb, getCustomerCart, saveCustomerCart, clearCustomerCart } from './accountDb.js'
import { getMemberByAccountId, getMemberByPhone } from './loyalty/loyaltyDb.js'
import { getClientIp } from './clientIp.js'
import { isSupabaseRestoreDegraded } from './supabaseSync.js'
import { notifyOwnerCriticalIssue } from './ownerAlertService.js'

// Rate limiter cho gửi OTP xác minh (chống spam SMS/Email)
const otpRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 6,
  message: 'Bạn đã yêu cầu gửi mã quá nhiều lần. Vui lòng chờ 10 phút trước khi thử lại.',
})

// Rate limiter cho kiểm tra mã xác minh (chống brute force)
const verifyRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 15,
  message: 'Bạn đã thử xác minh quá nhiều lần. Vui lòng thử lại sau 5 phút.',
})

// Rate limiter cho OAuth đăng nhập trực tiếp
const oauthRateLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng chờ ít phút trước khi thử lại.',
})

// Helper: Mask email (quannguyens403@gmail.com -> qua***@gmail.com)
function maskEmail(email) {
  if (!email || !email.includes('@')) return email || ''
  const [user, domain] = email.split('@')
  if (user.length <= 3) return `${user[0]}***@${domain}`
  return `${user.slice(0, 3)}***@${domain}`
}

// Helper: Mask phone (0973 486 218 -> 097***6218)
function maskPhone(phone) {
  if (!phone || phone.length < 7) return phone || ''
  return `${phone.slice(0, 3)}***${phone.slice(-3)}`
}

function safeAuthError(err, fallback) {
  if (process.env.NODE_ENV === 'production') return fallback
  return err?.message ? `${fallback}: ${err.message}` : fallback
}

function safeRawError(err, fallback) {
  return process.env.NODE_ENV === 'production' ? fallback : (err?.message || fallback)
}

// Helper: Delay giữa các lượt gửi broadcast
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Đăng ký toàn bộ API endpoints cho Auth, Verification, Session, Voucher & Broadcast
 */
export function registerAuthEndpoints(app) {
  // ── Đăng ký các API Core Enterprise (Register, Login, Refresh Token Rotation, OTP) ──
  registerEnterpriseAuthEndpoints(app)

  // ── 1. Kiểm tra trạng thái cấu hình của hệ thống xác thực ────────
  app.get('/api/auth/config', (req, res) => {
    const isProd = process.env.NODE_ENV === 'production'
    const isTestMode = process.env.AUTH_TEST_MODE === 'true' && !isProd
    const googleClientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim()
    const facebookAppId = (process.env.FACEBOOK_APP_ID || '').trim()

    res.json({
      success: true,
      googleEnabled: Boolean(googleClientId) || isTestMode,
      googleClientId: googleClientId || (isTestMode ? 'test-google-client-id.apps.googleusercontent.com' : null),
      facebookEnabled: Boolean(facebookAppId) || isTestMode,
      facebookAppId: facebookAppId || null,
      phoneEnabled: false,
      requireOAuthVerification: isProd && !isTestMode,
    })
  })

  // ── 2. Đăng ký / Đăng nhập qua Số điện thoại (Đã ngừng hỗ trợ) ──
  app.post('/api/auth/phone/send-otp', (req, res) => {
    return res.status(410).json({
      success: false,
      error: 'Phương thức xác thực bằng số điện thoại/Zalo đã ngừng hỗ trợ. Vui lòng sử dụng đăng nhập bảo mật bằng Google hoặc Facebook.',
    })
  })

  // ── 3. Đăng nhập / Đăng ký qua Google (OAuth) ───────────────────
  app.post('/api/auth/google', oauthRateLimiter, async (req, res) => {
    try {
      const credential = req.body.credential
      const marketingOptIn = req.body.marketingOptIn
      const isProd = process.env.NODE_ENV === 'production'
      const isTestMode = process.env.AUTH_TEST_MODE === 'true' && !isProd

      let effectiveCredential = credential
      if (!effectiveCredential && isTestMode && req.body.email) {
        const testSub = req.body.sub || (`mock-sub-` + crypto.createHash('md5').update(req.body.email).digest('hex').slice(0, 12))
        effectiveCredential = `mock-google-token:${testSub}:${req.body.email}:${encodeURIComponent(req.body.fullName || req.body.name || 'Test User')}`
      }

      if (!effectiveCredential || typeof effectiveCredential !== 'string' || !effectiveCredential.trim()) {
        return res.status(400).json({
          success: false,
          error: 'Thiếu Google ID token (credential) hợp lệ',
        })
      }

      let googleUser = null
      try {
        googleUser = await verifyGoogleIdToken(effectiveCredential)
      } catch (tokenErr) {
        console.warn('⛔ [GOOGLE AUTH REJECTED] Xác thực Google token thất bại:', tokenErr.message)
        return res.status(401).json({
          success: false,
          error: safeAuthError(tokenErr, 'Xác thực Google ID token không thành công'),
        })
      }

      const email = googleUser.email?.toLowerCase().trim() || null
      const googleSub = googleUser.sub
      const customerName = googleUser.name?.trim() || 'Quý khách Google'
      const avatarUrl = googleUser.picture || null

      if (!email || !googleSub) {
        return res.status(400).json({
          success: false,
          error: 'Không lấy được thông tin định danh email/sub từ tài khoản Google',
        })
      }

      if (isSupabaseRestoreDegraded() && !findAccountByEmail(email) && !findAccountByGoogleId(googleSub)) {
        return res.status(503).json({
          success: false,
          code: 'STORAGE_RESTORE_DEGRADED',
          error: 'Hệ thống đang đồng bộ lại dữ liệu tài khoản. Vui lòng thử lại sau 15 giây.',
        })
      }

      // HỢP NHẤT TÀI KHOẢN VÀ BẢO ĐẢM TOÀN VẸN TRONG TRANSACTION (đã tự enqueue đồng bộ Supabase)
      const { account, userId, isNewAccount, preHijackMitigated, voucher } = upsertUnifiedOAuthAccount({
        provider: 'google',
        subject: googleSub,
        email,
        fullName: customerName,
        avatarUrl,
        marketingOptIn: Boolean(marketingOptIn),
      })

      const clientIp = getClientIp(req)
      const clientUserAgent = req.headers['user-agent'] || ''
      const timeStr = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })

      // Gửi email thông báo cho khách hàng và chủ shop
      if (isNewAccount) {
        if (account.email) {
          sendGoogleRegisterSuccessEmail({
            to: account.email,
            name: account.full_name || customerName,
            voucherCode: voucher?.code || 'WELCOME10',
            timeStr,
            ip: clientIp,
            userAgent: clientUserAgent,
          }).catch((err) => console.warn('⚠️ Gửi email đăng ký Google tới khách hàng lỗi:', err.message))
        }

        sendOwnerGoogleAuthNotification({
          action: 'REGISTER',
          customerName: account.full_name || customerName,
          email: account.email || email,
          googleSub,
          timeStr,
          ip: clientIp,
          userAgent: clientUserAgent,
          voucherCode: voucher?.code || '',
        }).catch((err) => console.warn('⚠️ Gửi email báo chủ shop (Đăng ký Google) lỗi:', err.message))
      } else {
        if (account.email) {
          sendGoogleLoginNotificationEmail({
            to: account.email,
            name: account.full_name || customerName,
            timeStr,
            ip: clientIp,
            userAgent: clientUserAgent,
          }).catch((err) => console.warn('⚠️ Gửi email bảo mật đăng nhập Google tới khách hàng lỗi:', err.message))
        }

        sendOwnerGoogleAuthNotification({
          action: 'LOGIN',
          customerName: account.full_name || customerName,
          email: account.email || email,
          googleSub,
          timeStr,
          ip: clientIp,
          userAgent: clientUserAgent,
        }).catch((err) => console.warn('⚠️ Gửi email báo chủ shop (Đăng nhập Google) lỗi:', err.message))
      }

      // Phát hành Opaque Session Token riêng cho cookie qns_session
      const cookies = parseCookies(req.headers.cookie)
      const oldToken = cookies[HOST_COOKIE_NAME] || cookies[COOKIE_NAME]
      if (oldToken) {
        revokeCustomerSession(oldToken)
      }

      const sessionToken = generateSessionToken()
      createCustomerSession({
        accountId: userId,
        token: sessionToken,
        ip: clientIp,
        userAgent: clientUserAgent,
      })
      setCustomerSessionCookie(res, sessionToken)

      // Cấp Access Token + Refresh Token (Refresh token lưu riêng tại Path=/api/auth)
      const userTokens = await createSessionAndTokens(
        { id: userId, email: account.email, full_name: account.full_name, role: 'customer', avatar_url: account.avatar_url },
        { ip: clientIp, userAgent: clientUserAgent }
      )
      setRefreshTokenCookie(res, userTokens.refreshToken)

      logSecurityAudit({
        userId,
        action: isNewAccount ? 'REGISTER_GOOGLE_SUCCESS' : 'LOGIN_GOOGLE_SUCCESS',
        status: 'SUCCESS',
        ip: clientIp,
        userAgent: clientUserAgent,
        details: { email: account.email, googleSub, preHijackMitigated },
      })

      return res.json({
        success: true,
        authenticated: true,
        accessToken: userTokens.accessToken,
        expiresIn: userTokens.expiresIn,
        account: {
          id: account.id,
          email: account.email,
          fullName: account.full_name,
          full_name: account.full_name,
          avatarUrl: account.avatar_url,
          avatar_url: account.avatar_url,
          phone: account.phone || '',
          verified: Boolean(account.verified),
          status: account.status || 'active',
          marketingEmailOptIn: Boolean(account.marketing_email_opt_in),
        },
        user: {
          id: account.id,
          email: account.email,
          fullName: account.full_name,
          full_name: account.full_name,
          avatarUrl: account.avatar_url,
          avatar_url: account.avatar_url,
          phone: account.phone || '',
          role: 'customer',
          verified: Boolean(account.verified),
        },
        voucher: voucher
          ? {
              code: voucher.code,
              discountPercent: voucher.discount_percent,
              freeShipping: Boolean(voucher.free_shipping),
              status: voucher.status,
            }
          : null,
      })
    } catch (err) {
      console.error('Google Auth error:', err)
      return res.status(500).json({
        success: false,
        error: safeAuthError(err, 'Lỗi máy chủ trong quá trình xác thực Google'),
      })
    }
  })

    // ── 4. Đăng nhập / Đăng ký qua Facebook (OAuth) ─────────────────
  app.post('/api/auth/facebook', oauthRateLimiter, async (req, res) => {
    try {
      const accessToken = req.body.accessToken
      const marketingOptIn = req.body.marketingOptIn
      const isProd = process.env.NODE_ENV === 'production'
      const isTestMode = process.env.AUTH_TEST_MODE === 'true' && !isProd

      let effectiveToken = accessToken
      if (!effectiveToken && isTestMode && req.body.sub) {
        effectiveToken = `mock-fb-token:${req.body.sub}:${req.body.email || 'no-email'}`
      }

      if (!effectiveToken || typeof effectiveToken !== 'string' || !effectiveToken.trim()) {
        return res.status(400).json({
          success: false,
          error: 'Thiếu Facebook Access Token hợp lệ',
        })
      }

      let fbUser = null
      try {
        fbUser = await verifyFacebookAccessToken(effectiveToken)
      } catch (tokenErr) {
        console.warn('⛔ [FACEBOOK AUTH REJECTED] Xác thực Facebook token thất bại:', tokenErr.message)
        return res.status(401).json({
          success: false,
          error: safeAuthError(tokenErr, 'Xác thực Facebook token không thành công'),
        })
      }

      const facebookSub = fbUser.sub
      const email = fbUser.email ? fbUser.email.toLowerCase().trim() : null
      const customerName = fbUser.name?.trim() || 'Quý khách Facebook'
      const avatarUrl = fbUser.picture || null

      if (!facebookSub) {
        return res.status(400).json({
          success: false,
          error: 'Không lấy được thông tin định danh từ tài khoản Facebook',
        })
      }

      if (isSupabaseRestoreDegraded() && !findAccountByFacebookId(facebookSub) && !(email && findAccountByEmail(email))) {
        return res.status(503).json({
          success: false,
          code: 'STORAGE_RESTORE_DEGRADED',
          error: 'Hệ thống đang đồng bộ lại dữ liệu tài khoản. Vui lòng thử lại sau 15 giây.',
        })
      }

      // HỢP NHẤT TÀI KHOẢN VÀ BẢO ĐẢM TOÀN VẸN TRONG TRANSACTION
      const { account, userId, isNewAccount, preHijackMitigated, voucher } = upsertUnifiedOAuthAccount({
        provider: 'facebook',
        subject: facebookSub,
        email,
        fullName: customerName,
        avatarUrl,
        marketingOptIn: Boolean(marketingOptIn),
      })

      const clientIp = getClientIp(req)
      const clientUserAgent = req.headers['user-agent'] || ''

      // Gửi email chào mừng nếu có email và là tài khoản mới
      if (isNewAccount && account.email && voucher) {
        sendWelcomeVoucherEmail({
          to: account.email,
          code: voucher.code,
          name: account.full_name || customerName,
        }).catch((err) => console.warn('⚠️ Gửi email chào mừng lỗi:', err.message))
      }

      // Phát hành Opaque Session Token riêng
      const cookies = parseCookies(req.headers.cookie)
      const oldToken = cookies[HOST_COOKIE_NAME] || cookies[COOKIE_NAME]
      if (oldToken) {
        revokeCustomerSession(oldToken)
      }

      const sessionToken = generateSessionToken()
      createCustomerSession({
        accountId: userId,
        token: sessionToken,
        ip: clientIp,
        userAgent: clientUserAgent,
      })
      setCustomerSessionCookie(res, sessionToken)

      const userTokens = await createSessionAndTokens(
        { id: userId, email: account.email, full_name: account.full_name, role: 'customer', avatar_url: account.avatar_url },
        { ip: clientIp, userAgent: clientUserAgent }
      )
      setRefreshTokenCookie(res, userTokens.refreshToken)

      return res.json({
        success: true,
        authenticated: true,
        accessToken: userTokens.accessToken,
        expiresIn: userTokens.expiresIn,
        account: {
          id: account.id,
          email: account.email,
          fullName: account.full_name,
          full_name: account.full_name,
          phone: account.phone || '',
          avatarUrl: account.avatar_url,
          avatar_url: account.avatar_url,
          verified: Boolean(account.verified),
          marketingEmailOptIn: Boolean(account.marketing_email_opt_in),
        },
        user: {
          id: account.id,
          email: account.email,
          fullName: account.full_name,
          full_name: account.full_name,
          avatarUrl: account.avatar_url,
          avatar_url: account.avatar_url,
          phone: account.phone || '',
          role: 'customer',
          verified: Boolean(account.verified),
        },
        voucher: voucher
          ? {
              code: voucher.code,
              discountPercent: voucher.discount_percent,
              freeShipping: Boolean(voucher.free_shipping),
              used: Boolean(voucher.used),
            }
          : null,
      })
    } catch (err) {
      console.error('Facebook Auth error:', err)
      return res.status(500).json({
        success: false,
        error: safeAuthError(err, 'Lỗi xác thực Facebook'),
      })
    }
  })

    // ── 5. Xác minh Mã OTP (Tạo Account, Cấp Voucher, Sinh Session) ──
  app.post('/api/auth/verify', verifyRateLimiter, async (req, res) => {
    try {
      const {
        target,
        accountId, // Tương thích backward
        code,
        marketingOptIn = false,
        provider = 'google',
        providerSub = null,
        fullName = null,
        avatarUrl = null,
      } = req.body

      if (!code || (!target && !accountId)) {
        return res.status(400).json({ success: false, error: 'Vui lòng cung cấp đầy đủ thông tin xác minh' })
      }

      const cleanCode = String(code).trim()
      let activeChallenge = target ? findActiveChallenge(target) : null

      // Fallback tìm theo accountId nếu target không có
      if (!activeChallenge && accountId) {
        const acc = findAccountById(accountId)
        if (acc) {
          activeChallenge = findActiveChallenge(acc.phone || acc.email)
        }
      }

      if (!activeChallenge) {
        return res.status(400).json({
          success: false,
          error: 'Mã xác minh không tồn tại hoặc đã hết hạn. Vui lòng bấm "Gửi lại mã".',
        })
      }

      // Xác thực mã OTP bằng Constant-Time Comparison
      const verifyRes = verifyChallengeAttempt(activeChallenge.id, cleanCode)
      if (!verifyRes.valid) {
        return res.status(400).json({
          success: false,
          error: verifyRes.error,
          remainingAttempts: verifyRes.remainingAttempts,
        })
      }

      // ── OTP HỢP LỆ -> TẠO HOẶC CẬP NHẬT TÀI KHOẢN KHÁCH HÀNG ──
      const isTargetPhone = activeChallenge.target_type === 'sms'
      const verifiedPhone = isTargetPhone ? activeChallenge.target : null
      const verifiedEmail = !isTargetPhone ? activeChallenge.target : null

      let account = null

      // Tìm kiếm account đã liên kết với providerSub
      if (providerSub && provider) {
        const { findAccountByIdentity } = await import('./accountDb.js')
        account = findAccountByIdentity(provider, providerSub)
      }

      if (!account && verifiedPhone) {
        account = findAccountByPhone(verifiedPhone)
      }
      if (!account && verifiedEmail) {
        account = findAccountByEmail(verifiedEmail)
      }
      if (!account && accountId) {
        account = findAccountById(accountId)
      }

      if (!account) {
        account = createAccount({
          method: provider || (isTargetPhone ? 'phone' : 'email'),
          google_id: provider === 'google' ? providerSub : null,
          facebook_id: provider === 'facebook' ? providerSub : null,
          phone: verifiedPhone,
          email: verifiedEmail,
          full_name: fullName,
          avatar_url: avatarUrl,
          verified: 1,
          marketing_email_opt_in: marketingOptIn ? 1 : 0,
        })
      } else {
        // Đánh dấu tài khoản đã xác minh
        account = markAccountVerified(account.id, { marketingOptIn })
        if (fullName) {
          account = updateAccountProfile(account.id, { fullName, avatarUrl })
        }
        if (provider && providerSub) {
          linkIdentityToAccount({
            accountId: account.id,
            provider,
            subject: providerSub,
            email: verifiedEmail,
          })
        }
        if (verifiedEmail && !account.email) {
          account = updateAccountEmail(account.id, verifiedEmail)
        }
      }

      // Cấp đúng 1 Welcome Voucher cho tài khoản (10% + Freeship)
      const voucher = createWelcomeVoucher(account.id)

      // Gửi email chúc mừng & tặng voucher (chạy ngầm)
      if (account.email) {
        sendWelcomeVoucherEmail({
          to: account.email,
          code: voucher.code,
          name: account.full_name || 'Quý khách',
        }).catch((err) => console.warn('⚠️ Gửi email chào mừng lỗi:', err.message))
      }

      // ── PHÁT HÀNH OPAQUE SESSION TOKEN & HTTPONLY COOKIE ──
      // Xóa session cũ nếu có trên cookie (rotate session để chống fixation)
      const cookies = parseCookies(req.headers.cookie)
      const oldToken = cookies[HOST_COOKIE_NAME] || cookies[COOKIE_NAME]
      if (oldToken) {
        revokeCustomerSession(oldToken)
      }

      const sessionToken = generateSessionToken()
      createCustomerSession({
        accountId: account.id,
        token: sessionToken,
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'] || '',
      })

      // Gửi cookie HttpOnly
      setCustomerSessionCookie(res, sessionToken)

      return res.json({
        success: true,
        account: {
          id: account.id,
          fullName: account.full_name,
          email: account.email,
          phone: account.phone,
          verified: true,
          marketingEmailOptIn: Boolean(account.marketing_email_opt_in),
        },
        voucher: {
          code: voucher.code,
          discountPercent: voucher.discount_percent,
          freeShipping: Boolean(voucher.free_shipping),
          used: Boolean(voucher.used),
        },
        message: 'Xác minh tài khoản thành công! Voucher chào mừng 10% + Freeship đã sẵn sàng.',
      })
    } catch (err) {
      console.error('Verify OTP error:', err)
      return res.status(500).json({ success: false, error: safeRawError(err, 'Lỗi xác minh mã') })
    }
  })

  // ── 6. Gửi lại Mã xác minh (Resend) ─────────────────────────────
  app.post('/api/auth/resend', otpRateLimiter, async (req, res) => {
    try {
      const { target, accountId } = req.body
      let cleanTarget = target

      if (!cleanTarget && accountId) {
        const acc = findAccountById(accountId)
        if (acc) cleanTarget = acc.phone || acc.email
      }

      if (!cleanTarget) {
        return res.status(400).json({ success: false, error: 'Thiếu thông tin nhận mã' })
      }

      // Kiểm tra cooldown 60s
      const activeChallenge = findActiveChallenge(cleanTarget)
      if (activeChallenge && Date.now() < activeChallenge.cooldown_until) {
        const waitSec = Math.ceil((activeChallenge.cooldown_until - Date.now()) / 1000)
        return res.status(429).json({
          success: false,
          error: `Vui lòng chờ ${waitSec} giây trước khi yêu cầu gửi lại mã mới.`,
          cooldownSeconds: waitSec,
        })
      }

      const isPhone = !cleanTarget.includes('@')
      const targetType = isPhone ? 'sms' : 'email'
      const code = generateOtpCode()

      createChallenge({
        purpose: 'auth',
        channel: isPhone ? 'sms' : 'email',
        target: cleanTarget,
        targetType,
        code,
        ttlMinutes: 10,
        ip: getClientIp(req),
      })

      if (isPhone) {
        const smsResult = await sendSmsOtp(cleanTarget, code)
        return res.json({
          success: true,
          target: maskPhone(cleanTarget),
          cooldownSeconds: 60,
          message: `Đã gửi lại mã OTP tới ${maskPhone(cleanTarget)}`,
          ...(process.env.AUTH_TEST_MODE === 'true' && process.env.NODE_ENV !== 'production' && { mockCode: code }),
        })
      } else {
        try {
          await sendVerificationCodeEmail({ to: cleanTarget, code, name: 'Quý khách' })
        } catch (mailErr) {
          console.error('Lỗi khi gửi lại email xác minh:', mailErr.message)
          return res.status(502).json({
            success: false,
            error: 'Hệ thống gửi email đang bận hoặc gián đoạn kết nối. Quý khách vui lòng thử lại sau ít phút hoặc dùng tính năng Tiếp tục với Google.',
            message: 'Hệ thống gửi email đang bận hoặc gián đoạn kết nối. Quý khách vui lòng thử lại sau ít phút hoặc dùng tính năng Tiếp tục với Google.',
          })
        }
        return res.json({
          success: true,
          target: maskEmail(cleanTarget),
          cooldownSeconds: 60,
          message: `Đã gửi lại mã xác minh mới tới ${maskEmail(cleanTarget)}`,
          ...(process.env.AUTH_TEST_MODE === 'true' && process.env.NODE_ENV !== 'production' && { mockCode: code }),
        })
      }
    } catch (err) {
      console.error('Resend OTP error:', err)
      return res.status(500).json({ success: false, error: safeRawError(err, 'Lỗi gửi lại mã') })
    }
  })

  // ── 7. Khôi phục phiên làm việc (Session Hydration) ─────────────
  app.get('/api/auth/me', async (req, res) => {
    let account = req.customerAccount

    // Kiểm tra Bearer Access Token nếu không có session cookie
    const authHeader = req.headers.authorization
    if (!account && authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim()
      const payload = await verifyAccessToken(token)
      if (payload && payload.sub) {
        account = findAccountById(payload.sub)
        if (!account) {
          const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(payload.sub)
          if (user) {
            account = {
              id: user.id,
              full_name: user.full_name,
              avatar_url: user.avatar_url,
              email: user.email,
              phone: user.phone,
              birth_day: user.birth_day || null,
              birth_month: user.birth_month || null,
              birth_year: user.birth_year || null,
              verified: user.verified,
              marketing_email_opt_in: user.marketing_email_opt_in,
              created_at: user.created_at,
            }
          }
        }
      }
    }

    if (!account) {
      return res.json({
        success: true,
        authenticated: false,
        account: null,
        user: null,
        voucher: null,
      })
    }

    // Bảo đảm luôn đọc đầy đủ ngày sinh từ users/accounts nếu session rút gọn
    let birthDay = account.birth_day ?? account.birthDay ?? null
    let birthMonth = account.birth_month ?? account.birthMonth ?? null
    let birthYear = account.birth_year ?? account.birthYear ?? null
    if (birthDay == null && birthMonth == null) {
      try {
        const uRow = getDb().prepare('SELECT birth_day, birth_month, birth_year FROM users WHERE id = ?').get(account.id)
        if (uRow) {
          birthDay = uRow.birth_day ?? null
          birthMonth = uRow.birth_month ?? null
          birthYear = uRow.birth_year ?? null
        }
      } catch (_) {}
    }
    const birthDateStr =
      birthYear && birthMonth && birthDay
        ? `${birthYear}-${String(birthMonth).padStart(2, '0')}-${String(birthDay).padStart(2, '0')}`
        : ''

    const voucher = getVoucherByAccountId(account.id)

    return res.json({
      success: true,
      authenticated: true,
      account: {
        id: account.id,
        fullName: account.full_name || account.fullName || '',
        avatarUrl: account.avatar_url || account.avatarUrl || '',
        avatar_url: account.avatar_url || account.avatarUrl || '',
        email: account.email,
        phone: account.phone,
        birthDay,
        birthMonth,
        birthYear,
        birthDate: birthDateStr,
        verified: Boolean(account.verified),
        marketingEmailOptIn: Boolean(account.marketing_email_opt_in),
        createdAt: account.created_at || account.createdAt,
      },
      user: {
        id: account.id,
        fullName: account.full_name || account.fullName || '',
        avatarUrl: account.avatar_url || account.avatarUrl || '',
        avatar_url: account.avatar_url || account.avatarUrl || '',
        email: account.email,
        phone: account.phone,
        birthDay,
        birthMonth,
        birthYear,
        birthDate: birthDateStr,
        role: account.role || 'customer',
        verified: Boolean(account.verified),
      },
      voucher: voucher || null,
    })
  })

  // ── 8. Đăng xuất (Logout & Revoke Session) ──────────────────────
  app.post('/api/auth/logout', verifyCsrfOrigin, (req, res) => {
    const cookies = parseCookies(req.headers.cookie)
    const token = cookies[HOST_COOKIE_NAME] || cookies[COOKIE_NAME]
    if (token) {
      revokeCustomerSession(token)
      revokeSessionByToken(token)
    }
    const rawRefreshToken = cookies[REFRESH_COOKIE_NAME]
    if (rawRefreshToken) {
      revokeSessionByToken(rawRefreshToken)
      revokeCustomerSession(rawRefreshToken)
    }
    clearRefreshTokenCookie(res)
    clearCustomerSessionCookie(res)
    return res.json({ success: true, message: 'Đăng xuất thành công' })
  })

  // ── 9. Tra cứu Voucher (Dựa trên Session Server) ────────────────
  app.get('/api/vouchers/validate', (req, res) => {
    try {
      const { code, subtotal } = req.query
      const trimmedCode = String(code || '').trim()
      if (!trimmedCode || trimmedCode.includes(',') || trimmedCode.includes(';')) {
        return res.status(400).json({
          isValid: false,
          error: trimmedCode
            ? 'Mỗi đơn hàng chỉ được áp dụng tối đa 01 mã giảm giá (Voucher).'
            : 'Vui lòng nhập mã giảm giá',
        })
      }

      // Lấy accountId & memberId từ session server, không dùng thông tin client gửi để chống spoofing
      const serverAccountId = req.customerAccount ? req.customerAccount.id : null
      let serverMemberId = null
      if (req.customerAccount) {
        const m =
          (req.customerAccount.id ? getMemberByAccountId(req.customerAccount.id) : null) ||
          (req.customerAccount.phone ? getMemberByPhone(req.customerAccount.phone) : null)
        if (m) serverMemberId = m.id
      }

      const result = validateVoucher(trimmedCode, {
        accountId: serverAccountId,
        memberId: serverMemberId,
        subtotal: Number(subtotal) || 0,
      })
      return res.json(result)
    } catch (err) {
      console.error('Validate voucher error:', err)
      return res.status(500).json({ isValid: false, error: safeRawError(err, 'Lỗi kiểm tra voucher') })
    }
  })

  // ── 10. Lấy Voucher của tài khoản hiện tại ──────────────────────
  app.get('/api/auth/my-voucher', requireCustomerAuth, (req, res) => {
    try {
      const voucher = getVoucherByAccountId(req.customerAccount.id)
      return res.json({
        success: true,
        voucher: voucher || null,
      })
    } catch (err) {
      console.error('Get my voucher error:', err)
      return res.status(500).json({ success: false, error: safeRawError(err, 'Không thể tải voucher') })
    }
  })

  // ── 10.1 Lấy danh sách đơn hàng của tài khoản hiện tại ─────────
  app.get('/api/auth/my-orders', requireCustomerAuth, async (req, res) => {
    try {
      const { orderPersistence } = await import('./orderPersistence.js')
      const allOrders = orderPersistence.getAll()
      const accountId = req.customerAccount.id
      const accountEmail = (req.customerAccount.email || '').toLowerCase().trim()
      const accountPhone = req.customerAccount.phone ? String(req.customerAccount.phone).trim() : ''

      const userOrders = allOrders.filter((o) => {
        // Loại bỏ triệt để đơn hàng bị hủy hoặc hết hạn thanh toán theo yêu cầu
        const isCancelled = String(o?.status || '').toUpperCase() === 'CANCELLED'
        const isExpired = String(o?.paymentStatus || '').toUpperCase() === 'EXPIRED_TIMEOUT' ||
                          String(o?.payment?.status || '').toUpperCase() === 'EXPIRED_TIMEOUT'
        if (isCancelled || isExpired) return false

        // NGUYÊN TẮC CÁCH LY TUYỆT ĐỐI (SEC-ISOLATION):
        // Nếu đơn hàng đã được gắn với một tài khoản cụ thể (o.customer?.accountId):
        // CHỈ cho phép hiển thị nếu đúng là accountId của phiên đăng nhập hiện tại!
        if (o.customer?.accountId) {
          return o.customer.accountId === accountId
        }
        // Với đơn đặt ẩn danh (guest checkout): Khớp theo email xác thực của tài khoản
        if (accountEmail && o.customer?.email && o.customer.email.toLowerCase().trim() === accountEmail) {
          return true
        }
        // Với đơn đặt ẩn danh: Khớp theo số điện thoại nếu tài khoản đã có SĐT và đã xác thực
        if (accountPhone && o.customer?.phone && o.customer.phone.trim() === accountPhone && req.customerAccount.verified) {
          return true
        }
        return false
      })

      userOrders.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

      return res.json({
        success: true,
        orders: userOrders.map((o) => {
          const payMethod = o.payment?.method || o.paymentMethod || 'COD'
          const payStatus = o.payment?.status || o.paymentStatus || (payMethod === 'BANK_TRANSFER' ? 'AWAITING_PAYMENT' : 'UNPAID')
          const signedProofUrl = o.payment?.proofImageUrl
            ? createSignedProofUrl(o.payment.proofImageUrl)
            : null
          return {
            orderId: o.orderId,
            createdAt: o.createdAt,
            orderDateVN: o.orderDateVN || '',
            status: o.status,
            total: o.total,
            subtotal: o.subtotal,
            shippingFee: o.shippingFee,
            discount: o.discount,
            paymentMethod: payMethod,
            paymentStatus: payStatus,
            payment: {
              method: payMethod,
              methodLabel: o.payment?.methodLabel || (payMethod === 'BANK_TRANSFER' ? 'Chuyển khoản VietQR' : 'COD'),
              status: payStatus,
              submittedAt: o.payment?.submittedAt || null,
              proofImageUrl: signedProofUrl,
              proofUploadedAt: o.payment?.proofUploadedAt || null,
              proofNote: o.payment?.proofNote || '',
            },
            paymentProof: signedProofUrl
              ? {
                  imageUrl: signedProofUrl,
                  uploadedAt: o.payment.proofUploadedAt || null,
                  note: o.payment.proofNote || '',
                }
              : null,
            customer: o.customer || {},
            shipping: o.shipping || {},
            items: o.items || [],
            trackingCode: o.trackingCode || null,
            carrier: o.carrier || 'Viettel Post',
            shippingAddress: o.shippingAddress || o.shipping?.fullAddress || '',
          }
        }),
      })
    } catch (err) {
      console.error('Get my orders error:', err)
      return res.status(500).json({ success: false, error: 'Không thể tải danh sách đơn hàng' })
    }
  })

  // ── 11. Cập nhật Tùy Chọn Email Marketing (Preferences) ─────────
  app.patch('/api/auth/preferences', requireCustomerAuth, verifyCsrfOrigin, (req, res) => {
    try {
      const { marketingEmailOptIn } = req.body
      const updated = updateMarketingPreferences(req.customerAccount.id, Boolean(marketingEmailOptIn))
      return res.json({
        success: true,
        marketingEmailOptIn: Boolean(updated?.marketing_email_opt_in),
        message: updated?.marketing_email_opt_in
          ? 'Đã bật nhận thông báo ưu đãi và sản phẩm mới'
          : 'Đã hủy nhận email marketing. Quyền lợi tài khoản vẫn được duy trì.',
      })
    } catch (err) {
      console.error('Update preferences error:', err)
      return res.status(500).json({ success: false, error: safeRawError(err, 'Không thể cập nhật tùy chọn email') })
    }
  })

  // ── 12. Thêm và Xác minh Email cho Phone Account ────────────────
  app.post('/api/auth/link-email', requireCustomerAuth, verifyCsrfOrigin, otpRateLimiter, async (req, res) => {
    try {
      const { email } = req.body
      if (!email || !email.includes('@')) {
        return res.status(400).json({ success: false, error: 'Địa chỉ email không hợp lệ' })
      }

      const cleanEmail = email.toLowerCase().trim()
      const existingAccount = findAccountByEmail(cleanEmail)
      if (existingAccount && existingAccount.id !== req.customerAccount.id) {
        return res.status(400).json({
          success: false,
          error: 'Email này đã được sử dụng bởi một tài khoản khác. Vui lòng sử dụng email khác.',
        })
      }

      const code = generateOtpCode()
      createChallenge({
        accountId: req.customerAccount.id,
        purpose: 'email_link',
        channel: 'email',
        target: cleanEmail,
        targetType: 'email',
        code,
        ttlMinutes: 10,
        ip: getClientIp(req),
      })

      await sendVerificationCodeEmail({
        to: cleanEmail,
        code,
        name: req.customerAccount.full_name || 'Quý khách',
      })

      return res.json({
        success: true,
        target: maskEmail(cleanEmail),
        cooldownSeconds: 60,
        message: `Mã xác minh đã được gửi về ${maskEmail(cleanEmail)}`,
        ...(process.env.AUTH_TEST_MODE === 'true' && process.env.NODE_ENV !== 'production' && { mockCode: code }),
      })
    } catch (err) {
      console.error('Link email send OTP error:', err)
      return res.status(500).json({ success: false, error: safeRawError(err, 'Lỗi gửi mã xác minh email') })
    }
  })

  app.post('/api/auth/link-email/verify', requireCustomerAuth, verifyCsrfOrigin, verifyRateLimiter, async (req, res) => {
    try {
      const { email, code } = req.body
      if (!email || !code) {
        return res.status(400).json({ success: false, error: 'Vui lòng cung cấp email và mã xác minh' })
      }

      const cleanEmail = email.toLowerCase().trim()
      const activeChallenge = findActiveChallenge(cleanEmail)
      if (!activeChallenge) {
        return res.status(400).json({ success: false, error: 'Mã xác minh đã hết hạn hoặc không tồn tại' })
      }
      if (activeChallenge.account_id && activeChallenge.account_id !== req.customerAccount.id) {
        return res.status(403).json({ success: false, error: 'Thử thách xác minh không thuộc về tài khoản này' })
      }

      const verifyRes = verifyChallengeAttempt(activeChallenge.id, String(code).trim())
      if (!verifyRes.valid) {
        return res.status(400).json({
          success: false,
          error: verifyRes.error,
          remainingAttempts: verifyRes.remainingAttempts,
        })
      }

      // Cập nhật email cho account
      const updated = updateAccountEmail(req.customerAccount.id, cleanEmail)

      return res.json({
        success: true,
        email: updated.email,
        message: 'Đã liên kết email thành công với tài khoản của bạn.',
      })
    } catch (err) {
      console.error('Link email verify error:', err)
      return res.status(500).json({ success: false, error: safeRawError(err, 'Lỗi xác minh liên kết email') })
    }
  })

  // ── 13. Cơ chế Hủy Đăng Ký Marketing (Unsubscribe 1-Click) ──────
  const handleUnsubscribe = async (req, res) => {
    try {
      const token = req.query.token || req.body?.token
      if (!token) {
        return res.status(400).json({ success: false, error: 'Thiếu token hủy đăng ký' })
      }

      const verification = verifyUnsubscribeToken(token)
      if (!verification.isValid) {
        return res.status(400).json({ success: false, error: verification.error })
      }

      const tokenHash = hashSessionToken(token)
      unsubscribeAccount(verification.email, verification.accountId, tokenHash)

      return res.json({
        success: true,
        email: maskEmail(verification.email),
        message: `Đã hủy đăng ký nhận email marketing cho ${maskEmail(verification.email)}. Bạn sẽ không còn nhận email quảng cáo từ QuanNguyenS.`,
      })
    } catch (err) {
      console.error('Unsubscribe error:', err)
      return res.status(500).json({ success: false, error: 'Lỗi xử lý yêu cầu hủy đăng ký' })
    }
  }

  app.get('/api/auth/unsubscribe', handleUnsubscribe)
  app.post('/api/auth/unsubscribe', handleUnsubscribe)

  // ── 14. Thống kê Broadcast cho Admin ───────────────────────────
  app.get('/api/admin/broadcast/stats', requireAdminAuth, (req, res) => {
    try {
      const stats = getAccountStats()
      const logs = getBroadcastLogs(10)
      return res.json({
        success: true,
        stats,
        recentBroadcasts: logs,
      })
    } catch (err) {
      console.error('Admin broadcast stats error:', err)
      const errMsg = process.env.NODE_ENV === 'production' ? 'Lỗi máy chủ khi thống kê broadcast' : err.message
      return res.status(500).json({ success: false, error: errMsg })
    }
  })

  // ── 15. Gửi Broadcast Email (Admin Only) ────────────────────────
  app.post('/api/admin/broadcast', requireAdminAuth, async (req, res) => {
    try {
      const { subject, contentHtml, broadcastType = 'Sản phẩm mới' } = req.body

      if (!subject || !contentHtml || !String(subject).trim() || !String(contentHtml).trim()) {
        return res.status(400).json({
          success: false,
          error: 'Vui lòng điền đầy đủ tiêu đề và nội dung thông báo',
        })
      }

      // Chỉ lấy người dùng đã verified + có email + marketing_email_opt_in = 1 + không bị suppress
      const audience = getMarketingAudience()

      if (audience.length === 0) {
        logSecurityAudit({
          userId: 'admin',
          action: 'ADMIN_BROADCAST_SEND',
          status: 'SUCCESS',
          ip: getClientIp(req),
          userAgent: req.headers['user-agent'],
          details: { subject: subject.trim(), broadcastType, recipientsCount: 0 },
        })
        return res.json({
          success: true,
          count: 0,
          total: 0,
          message: 'Không có người nhận nào đủ điều kiện nhận email marketing (đã verified và opt-in).',
        })
      }

      console.log(`\n📢 [ADMIN BROADCAST] Bắt đầu gửi: "${subject}"`)
      console.log(`👥 Danh sách người nhận hợp lệ (Opt-in verified): ${audience.length}`)

      let sentCount = 0
      let failedCount = 0

      for (const subscriber of audience) {
        try {
          await sendBroadcastEmail({
            to: subscriber.email,
            subject: subject.trim(),
            contentHtml: contentHtml.trim(),
            broadcastType: broadcastType.trim(),
            accountId: subscriber.id,
          })
          sentCount++
          await sleep(150)
        } catch (sendErr) {
          failedCount++
          // Ghi log server không để lộ email trong response trả về client
          console.error(`  ✗ Gửi email thất bại cho một người nhận:`, sendErr.message)
        }
      }

      if (failedCount > 0 && failedCount >= sentCount) {
        notifyOwnerCriticalIssue({
          key: 'bulk_email_failure',
          title: 'Gửi email broadcast gặp tỷ lệ lỗi cao',
          message: `Đã gửi: ${sentCount}, thất bại: ${failedCount}/${audience.length}. Hãy kiểm tra GAS/Resend quota.`,
          severity: 'HIGH',
        }).catch(() => {})
      }

      createBroadcastLog({
        subject: subject.trim(),
        content: contentHtml.trim(),
        recipients_count: sentCount,
        broadcast_type: broadcastType.trim(),
      })

      logSecurityAudit({
        userId: 'admin',
        action: 'ADMIN_BROADCAST_SEND',
        status: 'SUCCESS',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: {
          subject: subject.trim(),
          broadcastType: broadcastType.trim(),
          total: audience.length,
          sentCount,
          failedCount,
        },
      })

      return res.json({
        success: true,
        count: sentCount,
        failed: failedCount,
        total: audience.length,
        message: `Đã gửi thành công ${sentCount}/${audience.length} email thông báo tới khách hàng có opt-in.`,
      })
    } catch (err) {
      console.error('Admin broadcast error:', err)
      return res.status(500).json({ success: false, error: 'Lỗi gửi broadcast' })
    }
  })

  // ── 16. Đồng bộ Giỏ Hàng & Voucher/Vận chuyển theo Tài Khoản ───
  app.get('/api/cart', requireCustomerAuth, (req, res) => {
    try {
      const cart = getCustomerCart(req.customerAccount.id)
      return res.json({ success: true, ...cart })
    } catch (err) {
      console.error('GET /api/cart error:', err)
      return res.status(500).json({ success: false, error: 'Không thể tải giỏ hàng đồng bộ' })
    }
  })

  app.put('/api/cart', requireCustomerAuth, verifyCsrfOrigin, (req, res) => {
    try {
      const rawBodyStr = req.rawBody || JSON.stringify(req.body || {})
      if (Buffer.byteLength(rawBodyStr, 'utf8') > 32 * 1024) {
        return res.status(413).json({
          success: false,
          code: 'CART_PAYLOAD_TOO_LARGE',
          error: 'Dữ liệu giỏ hàng vượt quá giới hạn dung lượng cho phép (32KB).',
        })
      }
      const { items = [], appliedVoucher = null, deliveryOption = 'COMBINED' } = req.body || {}
      if (!Array.isArray(items) || items.length > 50) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_CART_ITEMS',
          error: 'Danh sách sản phẩm trong giỏ hàng không hợp lệ (tối đa 50 mặt hàng).',
        })
      }
      if (appliedVoucher !== null && (typeof appliedVoucher !== 'object' || Array.isArray(appliedVoucher))) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_CART_VOUCHER',
          error: 'Dữ liệu mã giảm giá trong giỏ hàng không hợp lệ.',
        })
      }
      const saved = saveCustomerCart(req.customerAccount.id, { items, appliedVoucher, deliveryOption })
      return res.json({ success: true, ...saved })
    } catch (err) {
      if (err?.code === 'CART_PAYLOAD_TOO_LARGE' || err?.status === 400) {
        return res.status(400).json({ success: false, code: err.code || 'INVALID_CART', error: err.message })
      }
      console.error('PUT /api/cart error:', err)
      return res.status(500).json({ success: false, error: 'Không thể lưu giỏ hàng đồng bộ' })
    }
  })

  app.delete('/api/cart', requireCustomerAuth, verifyCsrfOrigin, (req, res) => {
    try {
      clearCustomerCart(req.customerAccount.id)
      return res.json({ success: true, items: [], appliedVoucher: null, deliveryOption: 'COMBINED' })
    } catch (err) {
      console.error('DELETE /api/cart error:', err)
      return res.status(500).json({ success: false, error: 'Không thể xóa giỏ hàng đồng bộ' })
    }
  })
}
