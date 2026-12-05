import './lib/bootstrapEnv.js'
import dns from 'node:dns'
try {
  dns.setDefaultResultOrder('ipv4first')
} catch {}
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'
import { execSync } from 'child_process'
import { handleOrderSubmit } from './apiHandler.js'
import { initializeSheet } from './lib/googleSheets.js'
import { verifyTransporter } from './lib/emailConfig.js'
import { handlePaymentWebhook, getOrderPaymentStatus } from './lib/paymentWebhook.js'
import { createRateLimiter } from './lib/rateLimiter.js'
import { addSseClient } from './lib/orderEvents.js'
import { verifyAdminLogin, adminLoginLimiter, requireAdminAuth, revokeAdminToken, verifyAdminSessionToken } from './lib/adminAuth.js'
import { logSecurityAudit } from './lib/auditLogger.js'
import { registerAuthEndpoints } from './lib/authEndpoints.js'
import { registerReviewEndpoints } from './lib/reviewEndpoints.js'
import { registerLoyaltyEndpoints, resolveLoyaltyMember, startLoyaltyBackgroundServices } from './lib/loyaltyEndpoints.js'
import {
  uploadPaymentProofMiddleware,
  handleUploadPaymentProof,
  handleGetPaymentProof,
  handleSubmitQrPayment,
  resolveProofUploadsDir,
} from './lib/paymentProofService.js'
import {
  verifyTrackingToken,
  verifySignedProofRequest,
  createSignedProofUrl,
} from './lib/orderTokenService.js'
import { normalizeVietnamesePhone } from './lib/smsService.js'
import { customerSessionMiddleware } from './lib/customerSessionMiddleware.js'
import { releaseVoucher } from './lib/voucherValidator.js'
import { calculateShippingDistance } from './lib/distanceService.js'
import { trackOrderUniversal, queryViettelPostTracking } from './lib/viettelPostService.js'
import { validateEnvironment, printEnvReport, loadEnvironment } from './lib/envCheck.js'
import {
  isProductionEnv,
  isDevelopmentEnv,
  isRenderEnvironment,
  isManagedOrContainerRuntime,
} from './lib/shopConfig.js'
import { LEGACY_PRODUCT_SLUG_REDIRECTS } from '../src/lib/productUtils.js'
import { getClientIp, verifyCloudflareOriginMiddleware } from './lib/clientIp.js'
import {
  flushSupabaseSyncQueue,
  getSupabaseSyncStatus,
  setSupabaseRestoreState,
  isSupabaseRestoreDegraded,
} from './lib/supabaseSync.js'
import { getProviderCircuitsSnapshot } from './lib/httpClient.js'
import { notifyOwnerCriticalIssue } from './lib/ownerAlertService.js'
import { downloadPaymentProofFromCloud } from './lib/supabaseStorage.js'

// Đảm bảo nạp môi trường nếu module được import trong ngữ cảnh đặc biệt
const serverBootStartMs = Date.now()
const isNodeTestRunner =
  Boolean(process.env.NODE_TEST_CONTEXT) ||
  process.execArgv.some((arg) => arg === '--test' || arg.startsWith('--test-'))
if (String(process.env.NODE_ENV || '').trim().toLowerCase() !== 'test' && !isNodeTestRunner) {
  loadEnvironment()
}

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()
const rawPort = String(process.env.PORT || '').trim()
const parsedPort = Number.parseInt(rawPort, 10)
const isRenderEnv = isRenderEnvironment(process.env)
const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : (isRenderEnv ? 10000 : 3001)

if (String(process.env.NODE_ENV || '').trim().toLowerCase() !== 'test') {
  console.log(`⏳ [BOOT] Khởi tạo QuanNguyenS Server (NODE_ENV=${process.env.NODE_ENV || 'development'}, PORT=${PORT}, RENDER=${isRenderEnv})...`)
}

export function safeErrorMessage(err, fallback = 'Đã có lỗi xảy ra trên máy chủ.') {
  return isProductionEnv() ? fallback : (err?.message || fallback)
}

export function canonicalPhone(phone) {
  let p = normalizeVietnamesePhone(phone)
  if (p && p.length === 9 && !p.startsWith('0')) {
    p = '0' + p
  }
  return p
}

// Hỗ trợ nhận diện đúng IP và giao thức HTTPS phía sau Reverse Proxy
app.set('trust proxy', 1)
app.use(verifyCloudflareOriginMiddleware)

// ── P0-5: Cấu hình CORS chặt chẽ ───────────────────────────────
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean)
  : [
      'http://localhost:3000',
      'http://localhost:5173',
      'http://127.0.0.1:3000',
      'http://127.0.0.1:5173',
      'https://quannguyens.com',
      'https://www.quannguyens.com',
      'https://quannguyens.vn',
      'https://www.quannguyens.vn',
    ]

const cleanRenderExternalUrl = process.env.RENDER_EXTERNAL_URL
  ? String(process.env.RENDER_EXTERNAL_URL).trim().replace(/\/+$/, '')
  : ''

if (cleanRenderExternalUrl && !allowedOrigins.includes(cleanRenderExternalUrl)) {
  allowedOrigins.push(cleanRenderExternalUrl)
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Cho phép requests không có origin (ví dụ mobile app, curl, server-to-server webhook)
      if (!origin) return callback(null, true)
      if (
        allowedOrigins.includes(origin) ||
        (cleanRenderExternalUrl && origin === cleanRenderExternalUrl) ||
        process.env.NODE_ENV !== 'production'
      ) {
        return callback(null, true)
      }
      return callback(null, false)
    },
    credentials: true,
  })
)

// ── BƯỚC 8: Gia cố an ninh toàn diện với Helmet ───────────────────
app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy:
      process.env.NODE_ENV === 'production'
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: [
                "'self'",
                "'unsafe-inline'",
                'https://accounts.google.com',
                'https://accounts.google.com/gsi/client',
                'https://challenges.cloudflare.com',
                'https://static.cloudflareinsights.com',
                'https://connect.facebook.net',
                'https://*.facebook.com',
                'https://*.fbcdn.net',
              ],
              frameSrc: [
                "'self'",
                'https://accounts.google.com',
                'https://accounts.google.com/gsi/',
                'https://challenges.cloudflare.com',
                'https://www.facebook.com',
                'https://*.facebook.com',
                'https://connect.facebook.net',
              ],
              connectSrc: [
                "'self'",
                'https://accounts.google.com',
                'https://accounts.google.com/gsi/',
                'https://www.googleapis.com',
                'https://challenges.cloudflare.com',
                'https://cloudflareinsights.com',
                'https://*.cloudflareinsights.com',
                'https://graph.facebook.com',
                'https://connect.facebook.net',
                'https://www.facebook.com',
                'https://*.facebook.com',
                'https://*.conversionsapigateway.com',
                'https://*.ecs.us-east-1.on.aws',
              ],
              formAction: ["'self'", 'https://www.facebook.com', 'https://*.facebook.com'],
              imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
              styleSrc: [
                "'self'",
                "'unsafe-inline'",
                'https://accounts.google.com',
                'https://accounts.google.com/gsi/style',
                'https://fonts.googleapis.com',
                'https://connect.facebook.net',
                'https://*.facebook.com',
                'https://*.fbcdn.net',
              ],
              fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com', 'https://*.fbcdn.net'],
            },
          }
        : false,
    crossOriginEmbedderPolicy: false,
  })
)

// Readiness & Liveness Tracking (Đăng ký sớm trước session/JSON middleware để Render /livez luôn phản hồi 0ms)
let isServerReady = false
let sheetStatus = { ready: false, error: null }
let emailStatus = { ready: false, error: null }

// Liveness check endpoint
app.get('/livez', (req, res) => {
  res.status(200).json({ status: 'alive', timestamp: new Date().toISOString() })
})

// Readiness check endpoint
app.get('/readyz', (req, res) => {
  // Endpoint công khai: chỉ trả trạng thái tổng quát, KHÔNG lộ chuỗi lỗi/tên biến .env/queueDepth (chi tiết nằm ở /api/admin/diagnostics)
  const sbSync = getSupabaseSyncStatus()
  const body = {
    status: isServerReady ? 'ready' : 'not_ready',
    sheet: { ready: Boolean(sheetStatus?.ready) },
    email: { ready: Boolean(emailStatus?.ready) },
    supabaseSync: { restoreStatus: sbSync.restoreStatus },
    timestamp: new Date().toISOString(),
  }
  return res.status(isServerReady ? 200 : 503).json(body)
})

// Health check endpoint
app.get('/api/health', (req, res) => {
  const sbSync = getSupabaseSyncStatus()
  res.json({
    status: 'ok',
    ready: isServerReady,
    service: 'QuanNguyenS Order & Payment Server',
    sheet: { ready: Boolean(sheetStatus?.ready) },
    email: { ready: Boolean(emailStatus?.ready) },
    supabaseSync: { restoreStatus: sbSync.restoreStatus },
    timestamp: new Date().toISOString(),
  })
})

app.use('/api', (req, res, next) => {
  if (req.path !== '/orders/events') {
    res.setHeader('Cache-Control', 'no-store, max-age=0')
  }
  next()
})

app.use(
  express.json({
    limit: '256kb',
    verify: (req, res, buf) => {
      req.rawBody = buf ? buf.toString('utf8') : ''
    },
  })
)
app.use(customerSessionMiddleware)

// ── P0-5: Rate Limiters cho từng nhóm API nhạy cảm ─────────────
const submitOrderLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 phút
  max: 15, // Tối đa 15 đơn hàng / 15 phút / IP
  message: 'Bạn đã đặt đơn quá nhiều lần liên tiếp. Vui lòng chờ ít phút hoặc gọi hotline 0973 486 218.',
})

const generateQrLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: 'Yêu cầu tạo mã QR quá nhanh. Vui lòng thử lại sau giây lát.',
})

const lookupLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'Yêu cầu tra cứu quá thường xuyên. Vui lòng thử lại sau 1 phút.',
})

const internalBounceLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Quá nhiều yêu cầu ghi nhận bounce trong thời gian ngắn. Vui lòng thử lại sau.',
})

// ── 0. Chẩn đoán trạng thái kết nối Email HTTPS (Port 443) & Chỉ số 24h — Yêu cầu quyền Admin ─
app.get('/api/health/email', requireAdminAuth, async (req, res) => {
  try {
    const result = await verifyTransporter()
    const { getEmailServiceStatus } = await import('./lib/httpsEmailService.js')
    const serviceStatus = getEmailServiceStatus()
    if (result && result.success) {
      return res.json({
        emailReady: true,
        transports: result.transports,
        user: maskEmail((process.env.GMAIL_USER || '').trim()) || null,
        ownerEmail: maskEmail((process.env.OWNER_EMAIL || '').trim()) || null,
        sendMode: serviceStatus.sendMode,
        replyToConfigured: serviceStatus.replyToConfigured,
        activeSuppressions: serviceStatus.activeSuppressions,
        metrics24h: serviceStatus.metrics24h,
        message: 'Hệ thống Email HTTPS (Port 443) sẵn sàng hoạt động!',
      })
    } else {
      return res.status(500).json({
        emailReady: false,
        error: result?.error || 'Chưa cấu hình dịch vụ gửi email HTTPS',
        user: maskEmail((process.env.GMAIL_USER || '').trim()) || null,
        ownerEmail: maskEmail((process.env.OWNER_EMAIL || '').trim()) || null,
        sendMode: serviceStatus.sendMode,
        replyToConfigured: serviceStatus.replyToConfigured,
        activeSuppressions: serviceStatus.activeSuppressions,
        metrics24h: serviceStatus.metrics24h,
      })
    }
  } catch (err) {
    return res.status(500).json({
      emailReady: false,
      error: safeErrorMessage(err, 'Lỗi kiểm tra dịch vụ email'),
    })
  }
})

// ── 0b. Chẩn đoán vận hành toàn diện cho Admin (Supabase, Sheets, Circuits, RAM) ──
app.get('/api/admin/diagnostics', requireAdminAuth, async (req, res) => {
  try {
    const [{ getEmailServiceStatus }, { getSheetsMetrics }] = await Promise.all([
      import('./lib/httpsEmailService.js'),
      import('./lib/googleSheets.js'),
    ])
    const memUsage = process.memoryUsage()
    return res.json({
      success: true,
      uptimeSec: Math.round(process.uptime()),
      isServerReady,
      nodeEnv: process.env.NODE_ENV || 'development',
      isRender: isRenderEnv,
      ephemeralStorageWarning: isRenderEnv && !String(process.env.DATA_DIR || '').trim(),
      memoryMb: {
        rss: Math.round(memUsage.rss / (1024 * 1024)),
        heapUsed: Math.round(memUsage.heapUsed / (1024 * 1024)),
        heapTotal: Math.round(memUsage.heapTotal / (1024 * 1024)),
      },
      supabaseSync: getSupabaseSyncStatus(),
      googleSheets: getSheetsMetrics(),
      sheetStatus,
      emailStatus,
      emailService: getEmailServiceStatus(),
      providerCircuits: getProviderCircuitsSnapshot(),
      timestamp: new Date().toISOString(),
    })
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: safeErrorMessage(err, 'Lỗi tải chẩn đoán hệ thống'),
    })
  }
})

// ── 1. API Lấy Mã QR Thanh Toán VietQR Theo Đơn Hàng (WP4 - Server-Authoritative) ──
app.get('/api/payment/qr', async (req, res) => {
  try {
    const { orderId } = req.query
    const { getPaymentQrData } = await import('./lib/paymentQrService.js')
    const result = await getPaymentQrData(orderId)
    if (!result.ok) {
      if (result.status === 503) {
        res.setHeader('Retry-After', '15')
      }
      return res.status(result.status).json({ success: false, error: result.error, code: result.code })
    }
    return res.status(200).json(result.data)
  } catch (err) {
    console.error('Lỗi API /api/payment/qr:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi máy chủ khi tạo mã QR thanh toán') })
  }
})

// ── 1b. Endpoints Tạo QR Cũ Đã Ngừng Hoạt Động (B13 / WP4 - Trả 410 Gone) ─────────
app.post('/api/payment/generate-qr', generateQrLimiter, (req, res) => {
  return res.status(410).json({
    success: false,
    code: 'ENDPOINT_DEPRECATED',
    error: 'Endpoint này đã ngừng hoạt động để bảo vệ an toàn giao dịch. Vui lòng sử dụng GET /api/payment/qr?orderId=...',
  })
})

app.get('/api/payment/napas-qr', (req, res) => {
  return res.status(410).json({
    success: false,
    code: 'ENDPOINT_DEPRECATED',
    error: 'Endpoint này đã ngừng hoạt động. Vui lòng sử dụng GET /api/payment/qr?orderId=...',
  })
})


// ── 1c. Endpoint đối soát email ngân hàng đã ngừng hoạt động vĩnh viễn (HTTP 410 Gone) ──
app.all('/api/payment/bank-email', (req, res) => {
  return res.status(410).json({
    success: false,
    code: 'BANK_RECONCILIATION_DISCONTINUED',
    error: 'Hệ thống đối soát biến động số dư qua email ngân hàng đã ngừng hoạt động vĩnh viễn.',
  })
})

// ── 1d. API Tiếp Nhận Báo Cáo Bounce Nội Bộ (Apps Script Bounce Reader -> Suppression List - WP-3.3) ──
app.post('/api/internal/email-bounces', internalBounceLimiter, async (req, res) => {
  try {
    const rawSize = Buffer.byteLength(req.rawBody || '', 'utf8')
    if (rawSize > 32 * 1024) {
      return res.status(413).json({ success: false, code: 'PAYLOAD_TOO_LARGE', error: 'Kích thước payload vượt quá giới hạn cho phép.' })
    }

    const { verifyBridgeHmac } = await import('./lib/gmailBridgeAuth.js')
    const auth = verifyBridgeHmac(req)
    if (!auth.valid) {
      logSecurityAudit({
        userId: 'internal_bridge',
        action: 'EMAIL_BOUNCE_INGEST_UNAUTHORIZED',
        status: 'BLOCKED',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
      })
      return res.status(auth.status || 401).json({ success: false, error: auth.error })
    }

    const { z } = await import('zod')
    const bounceSchema = z.object({
      requestId: z.string().trim().min(6).max(128),
      nonce: z.string().trim().min(6).max(128).optional(),
      source: z.string().trim().min(1).max(64).default('apps_script_bounce_reader'),
      bounces: z
        .array(
          z.object({
            email: z.string().trim().min(3).max(254),
            reason: z.enum(['HARD_BOUNCE', 'DELAY_TIMEOUT', 'MANUAL']).default('HARD_BOUNCE'),
            detectedAt: z.string().trim().max(64).optional(),
            messageId: z.string().trim().min(1).max(128).optional(),
          })
        )
        .max(50, 'Tối đa 50 phần tử bounce mỗi yêu cầu'),
    })

    const parsed = bounceSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_PAYLOAD',
        error: 'Dữ liệu bounce không hợp lệ',
      })
    }

    const { requestId, nonce, source, bounces } = parsed.data
    const { recordBounceRequestIfNew, recordEmailSuppression } = await import('./lib/accountDb.js')

    const replayStatus = recordBounceRequestIfNew({ requestId, nonce: nonce || null, source })
    if (replayStatus.status === 'duplicate_nonce') {
      logSecurityAudit({
        userId: 'internal_bridge',
        action: 'EMAIL_BOUNCE_REPLAY_BLOCKED',
        status: 'BLOCKED',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: { requestId, source },
      })
      return res.status(409).json({
        success: false,
        code: 'REPLAY_DETECTED',
        error: 'Yêu cầu đã được xử lý trước đó.',
      })
    }
    if (replayStatus.status === 'duplicate_request_id') {
      return res.status(200).json({
        success: true,
        deduplicated: true,
        recorded: 0,
      })
    }

    let recorded = 0
    let skipped = 0
    const maskedEntries = []

    for (const item of bounces) {
      const candidate = String(item.email || '').trim().toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(candidate)) {
        skipped++
        continue
      }
      const saved = recordEmailSuppression({
        email: candidate,
        reason: item.reason,
        source,
        detectedAt: item.detectedAt || null,
        note: item.messageId ? `msg:${item.messageId.slice(0, 64)}` : null,
      })
      if (saved) {
        recorded++
        maskedEntries.push(`${saved.emailMasked}:${saved.reason}`)
      } else {
        skipped++
      }
    }

    logSecurityAudit({
      userId: 'internal_bridge',
      action: 'EMAIL_BOUNCES_INGESTED',
      status: 'SUCCESS',
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'],
      details: {
        requestId,
        source,
        total: bounces.length,
        recorded,
        skipped,
        maskedEntries: maskedEntries.slice(0, 10),
      },
    })

    return res.status(200).json({
      success: true,
      deduplicated: false,
      recorded,
      skipped,
    })
  } catch (err) {
    console.error('Lỗi tiếp nhận bounce email nội bộ:', err)
    return res.status(500).json({ success: false, error: 'Không thể xử lý yêu cầu ghi nhận bounce.' })
  }
})

// ── 2. Webhook Lắng Nghe Biến Động Số Dư Phụ (SePay Gateway) ───────────
app.post('/api/payment/webhook', async (req, res) => {
  const result = await handlePaymentWebhook(req)
  return res.status(result.status).json(result.data)
})

// ── 3. API Polling Trạng Thái Thanh Toán (WP6 - Sanitize Contract) ───────────
app.get('/api/orders/status', (req, res) => {
  const { orderId } = req.query
  const result = getOrderPaymentStatus(orderId)
  return res.json(result)
})

// ── 3b. API Tải Lên Ảnh Chứng Từ & Gửi Yêu Cầu Xác Nhận Thanh Toán QR ───────────
app.post('/api/orders/payment-proof', uploadPaymentProofMiddleware, handleUploadPaymentProof)
app.get('/api/orders/payment-proof', lookupLimiter, handleGetPaymentProof)
app.post('/api/orders/submit-qr-payment', lookupLimiter, handleSubmitQrPayment)

// ── 4. API Xác Nhận Thanh Toán Thủ Công Có Lý Do (Admin Only - G-13 / WP9) ───
app.post('/api/payment/confirm', requireAdminAuth, submitOrderLimiter, async (req, res) => {
  const { orderId, reason, note } = req.body || {}
  if (!orderId) {
    return res.status(400).json({ success: false, error: 'Thiếu mã đơn hàng' })
  }
  const { orderPersistence } = await import('./lib/orderPersistence.js')
  const order = orderPersistence.get(orderId)
  if (!order) {
    return res.status(404).json({ success: false, error: `Không tìm thấy đơn hàng ${orderId}` })
  }
  const adminNote = String(reason || note || '').trim()
  if (!adminNote || adminNote.length < 10) {
    return res.status(400).json({
      success: false,
      error: 'Vui lòng nhập lý do/ghi chú đối soát hợp lệ (tối thiểu 10 ký tự)',
    })
  }

  const { markOrderPaid } = await import('./lib/paymentState.js')
  const markResult = markOrderPaid(order, {
    source: 'admin',
    actor: 'admin_api',
    note: adminNote,
  })
  const emailDelivery = markResult?.emailPromise
    ? await markResult.emailPromise.catch(() => ({ customerEmailSent: false, ownerEmailSent: false }))
    : { customerEmailSent: false, ownerEmailSent: false }

  const { formatAdminOrder } = await import('./lib/adminOrdersHandler.js')
  const { broadcastOrderUpdate } = await import('./lib/orderEvents.js')
  broadcastOrderUpdate(formatAdminOrder(order))

  logSecurityAudit({
    userId: 'admin',
    action: 'ADMIN_MANUAL_PAYMENT_CONFIRM',
    status: 'SUCCESS',
    ip: getClientIp(req),
    userAgent: req.headers['user-agent'],
    details: { orderId, note: adminNote, emailDelivery },
  })

  return res.status(200).json({
    success: true,
    message: `Đã xác nhận thanh toán đơn hàng ${orderId}`,
    orderId,
    status: 'CONFIRMED',
    paymentStatus: 'PAID',
    emailDelivery,
  })
})

// ── 4b. Các Route Khách Báo Chuyển Khoản Thủ Công Bị Vô Hiệu Hóa (WP8 - Trả 410) ─
app.post('/api/payment/claim', (req, res) => {
  return res.status(410).json({
    success: false,
    code: 'CLAIM_DISCONTINUED',
    error: 'Quy trình báo chuyển khoản thủ công đã được thay thế bằng tự động hóa qua email biến động số dư ngân hàng. Hệ thống tự xác nhận khi tiền vào tài khoản.',
  })
})

app.post('/api/payment/ai-verify', (req, res) => {
  return res.status(410).json({
    success: false,
    code: 'AI_VERIFY_DISCONTINUED',
    error: 'Quy trình đối soát SMS thủ công đã ngừng hoạt động. Hệ thống chuyển sang tự động hóa 100% qua email biến động số dư ngân hàng.',
  })
})

// ── 5. Xử lý Đơn Hàng ─────────────────────────────────────────
const orderSubmitHandler = async (req, res) => {
  try {
    const result = await handleOrderSubmit(req.body, {
      customerAccount: req.customerAccount,
      loyaltyMember: req.loyaltyMember || null,
      accountId: req.customerAccount?.id || null,
      clientIp: getClientIp(req),
      turnstileToken: req.body?.turnstileToken || req.headers['x-turnstile-token'] || '',
      fromHttpRequest: true,
    })
    return res.status(result.status).json(result.data)
  } catch (error) {
    console.error('Server error on /api/orders/submit:', error)
    return res.status(500).json({
      success: false,
      error: 'Lỗi máy chủ khi xử lý đơn hàng. Vui lòng liên hệ: 0973 486 218',
    })
  }
}
app.post('/api/orders/submit', submitOrderLimiter, resolveLoyaltyMember, orderSubmitHandler)
app.post('/api/orders', submitOrderLimiter, resolveLoyaltyMember, orderSubmitHandler)

// ── 6. Tra Cứu Thông Tin Vận Đơn (Tracking API) — SEC-002 / G-04 / P1-API-3 ──
app.get('/api/orders/tracking', lookupLimiter, async (req, res) => {
  try {
    const { orderId, token, phone } = req.query
    if (!orderId) {
      return res.status(400).json({ success: false, error: 'Thiếu mã đơn hàng' })
    }

    const { orderPersistence, fetchOrderFromSupabaseById } = await import('./lib/orderPersistence.js')
    const { searchOrdersFromSheet } = await import('./lib/googleSheets.js')

    let order = orderPersistence.get(orderId)

    if (!order) {
      const sheetOrders = await searchOrdersFromSheet(orderId)
      order = sheetOrders.find((o) => o.orderId === orderId) || null
    }

    if (!order && isSupabaseRestoreDegraded()) {
      const sbRes = await fetchOrderFromSupabaseById(orderId)
      if (sbRes.order) {
        order = sbRes.order
      } else if (sbRes.error) {
        res.setHeader('Retry-After', '15')
        return res.status(503).json({
          success: false,
          code: 'STORAGE_RESTORE_DEGRADED',
          error: 'Hệ thống đang đồng bộ lại dữ liệu đơn hàng. Vui lòng thử lại sau 15 giây.',
        })
      }
    }

    // G-04 & P1-API-3: Xác thực quyền sở hữu với phản hồi đồng nhất chống OrderId Enumeration
    let isAuthorized = false
    if (order) {
      const customerPhone = order.customer?.phone || ''
      const cleanCustomerPhone = canonicalPhone(customerPhone)
      const cleanInputPhone = canonicalPhone(phone || '')

      if (token && verifyTrackingToken(orderId, customerPhone, String(token))) {
        isAuthorized = true
      } else if (cleanInputPhone && cleanCustomerPhone && cleanInputPhone.length >= 10 && cleanInputPhone === cleanCustomerPhone) {
        isAuthorized = true
      }
    }

    if (!order || !isAuthorized) {
      return res.status(404).json({
        success: false,
        error: 'Không tìm thấy đơn hàng hoặc thông tin xác thực không khớp',
        code: 'ORDER_NOT_FOUND',
      })
    }

    const carrier = order.carrier || 'Viettel Post'
    const trackingCode = order.trackingCode || null
    let trackingUrl = null

    if (trackingCode) {
      if (carrier === 'VIETTEL' || carrier.includes('Viettel') || carrier === 'VIETTEL_POST') {
        trackingUrl = `https://viettelpost.com.vn/tra-cuu-hanh-trinh-don-hang/?order_number=${trackingCode}`
      } else if (carrier === 'GHN' || carrier.includes('Giao Hàng Nhanh')) {
        trackingUrl = `https://tracking.ghn.vn/?order_code=${trackingCode}`
      } else if (carrier === 'GHTK' || carrier.includes('Tiết Kiệm')) {
        trackingUrl = `https://i.ghtk.vn/${trackingCode}`
      } else if (carrier === 'SPX' || carrier.includes('Shopee')) {
        trackingUrl = `https://spx.vn/track?bill_no=${trackingCode}`
      } else {
        trackingUrl = `https://viettelpost.com.vn/tra-cuu-hanh-trinh-don-hang/?order_number=${trackingCode}`
      }
    }

    // G-04: Chỉ trả về projection an toàn, TUYỆT ĐỐI không trả PII, email, địa chỉ, adminNote
    return res.json({
      success: true,
      orderId: order.orderId,
      status: order.status || 'PENDING',
      paymentStatus: order.payment?.status || 'AWAITING_PAYMENT',
      carrier,
      trackingCode,
      trackingUrl,
      total: order.total,
      itemsCount: Array.isArray(order.items) ? order.items.length : 1,
      orderDate: order.orderDate || order.createdAt,
    })
  } catch (err) {
    console.error('Tracking API error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi tra cứu vận đơn') })
  }
})

// Helper định dạng nội dung đơn hàng cho khách tra cứu (hỗ trợ che giấu PII an toàn)
function maskFullName(name) {
  if (!name) return 'Khách hàng'
  const parts = String(name).trim().split(/\s+/)
  if (parts.length === 1) return `${parts[0].slice(0, 1)}***`
  return `${parts[0]} ${parts.slice(1).map((p) => `${p[0]}***`).join(' ')}`
}

function maskPhone(phone) {
  if (!phone) return ''
  const clean = String(phone).replace(/[^0-9]/g, '')
  if (clean.length < 7) return phone
  return `${clean.slice(0, 3)}***${clean.slice(-3)}`
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return email || ''
  const [user, domain] = email.split('@')
  const maskedUser = user.length <= 3 ? `${user[0]}***` : `${user.slice(0, 2)}***${user.slice(-1)}`
  return `${maskedUser}@${domain}`
}

function maskAddress(addr) {
  if (!addr) return ''
  const parts = String(addr).split(',').map((s) => s.trim()).filter(Boolean)
  if (parts.length <= 2) return addr
  return `***, ${parts.slice(-2).join(', ')}`
}

function formatCustomerOrderLookup(order, isRedacted = false) {
  if (!order) return null
  const id = order.orderId || order.id || order.orderNumber
  const rawName = order.customer?.fullName || order.customerName || 'Khách hàng'
  const rawPhone = order.customer?.phone || order.customerPhone || ''
  const rawEmail = order.customer?.email || order.customerEmail || ''
  const rawAddress = order.shipping?.fullAddress || order.shippingAddress || ''
  const paymentMethod = order.payment?.method || order.paymentMethod || 'COD'
  const paymentStatus =
    order.payment?.status ||
    order.paymentStatus ||
    (paymentMethod === 'BANK_TRANSFER' ? 'AWAITING_PAYMENT' : 'UNPAID')

  const safePayment = isRedacted
    ? {
        method: paymentMethod,
        status: paymentStatus,
      }
    : {
        method: paymentMethod,
        methodLabel: order.payment?.methodLabel || (paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản VietQR' : 'COD'),
        status: paymentStatus,
        submittedAt: order.payment?.submittedAt || null,
        proofImageUrl: order.payment?.proofImageUrl ? createSignedProofUrl(order.payment.proofImageUrl) : null,
        proofUploadedAt: order.payment?.proofUploadedAt || null,
      }

  return {
    orderId: id,
    id,
    status: order.status || 'PENDING',
    isDelivered: order.status === 'DELIVERED',
    deliveredAt: order.deliveredAt || (order.status === 'DELIVERED' ? (order.updatedAt || new Date().toISOString()) : null),
    paymentStatus,
    payment: safePayment,
    items: (order.items || []).map((item, idx) => ({
      id: item.id || idx,
      productName: item.productName || item.product?.name || item.name || 'Bộ Sleepwear Thiết Kế',
      color: item.color || item.colorLabel || item.variant || '',
      variant: item.variant || item.color || '',
      size: item.size || '',
      quantity: Number(item.quantity) || 1,
      unitPrice: Number(item.unitPrice || item.price) || 0,
      totalPrice: Number(item.totalPrice) || ((Number(item.unitPrice || item.price) || 0) * (Number(item.quantity) || 1)),
      image: item.image || '',
    })),
    customer: {
      fullName: isRedacted ? maskFullName(rawName) : rawName,
      phone: isRedacted ? maskPhone(rawPhone) : rawPhone,
      email: isRedacted ? maskEmail(rawEmail) : rawEmail,
    },
    shipping: {
      fullAddress: isRedacted ? maskAddress(rawAddress) : rawAddress,
      carrier: order.carrier || 'Viettel Post',
    },
    subtotal: Number(order.subtotal) || 0,
    shippingFee: Number(order.shippingFee) || 0,
    discount: Number(order.discount) || 0,
    total: Number(order.total) || 0,
    carrier: order.carrier || 'Viettel Post',
    trackingCode: order.trackingCode || order.trackingNumber || '',
    createdAt: order.createdAt || order.orderDate || '',
    orderDateVN: order.orderDateVN || '',
    cancelReason: order.cancelReason || '',
  }
}

// ── 7. Tra Cứu Đơn Hàng & Theo Dõi Hành Trình Viettel Post — SEC-002 / G-05 ───────
app.get('/api/orders/lookup', lookupLimiter, async (req, res) => {
  try {
    const { orderId, phone, query: rawQuery } = req.query
    const { orderPersistence, fetchOrderFromSupabaseById } = await import('./lib/orderPersistence.js')
    const { searchOrdersFromSheet } = await import('./lib/googleSheets.js')

    // 1. Trường hợp tìm bằng ô tra cứu đơn năng (query)
    const searchQuery = String(rawQuery || '').trim()
    if (searchQuery) {
      if (searchQuery.length < 4) {
        return res.status(400).json({
          success: false,
          error: 'Vui lòng nhập chính xác Mã vận đơn Viettel Post hoặc Mã đơn hàng kèm Số điện thoại.',
        })
      }

      // 1.1 Thử tra cứu hành trình Viettel Post theo chính xác mã tracking
      const universalResult = await trackOrderUniversal(searchQuery, { strictTrackingOnly: true })
      if (universalResult.success && universalResult.order) {
        return res.json({
          success: true,
          orders: [formatCustomerOrderLookup(universalResult.order, true)],
          tracking: universalResult,
        })
      }

      // 1.2 Tìm trong bộ nhớ persistence theo CHÍNH XÁC mã vận đơn trackingCode
      const allOrders = orderPersistence.getAll()
      const cleanInput = searchQuery.toLowerCase()

      const exactTrackingOrder = allOrders.find((o) => {
        const track = String(o.trackingCode || o.trackingNumber || '').toLowerCase().trim()
        return track && (track === cleanInput || track === cleanInput.replace(/\s+/g, ''))
      })

      if (exactTrackingOrder) {
        return res.json({
          success: true,
          orders: [formatCustomerOrderLookup(exactTrackingOrder, true)],
        })
      }

      // 1.3 Nếu không phải trackingCode chính xác: CHẶN tìm kiếm mờ (includes) để chống rò rỉ PII
      return res.status(404).json({
        success: false,
        error: 'Mã vận đơn này chưa được cấp hoặc không khớp với đơn hàng nào. Để tra cứu theo mã đơn hàng, vui lòng cung cấp thêm số điện thoại đặt hàng.',
      })
    }

    // 2. Trường hợp tìm truyền thống bằng cả orderId và phone (yêu cầu Proof of Ownership)
    if (!orderId || !phone) {
      return res.status(400).json({
        success: false,
        error: 'Vui lòng cung cấp đầy đủ cả Mã đơn hàng và Số điện thoại đặt hàng để tra cứu',
      })
    }

    const cleanInputPhone = normalizeVietnamesePhone(phone)
    if (!cleanInputPhone || cleanInputPhone.length < 9) {
      return res.status(400).json({ success: false, error: 'Số điện thoại tra cứu không hợp lệ' })
    }

    let order = orderPersistence.get(orderId)
    if (!order) {
      const sheetOrders = await searchOrdersFromSheet(orderId)
      order = sheetOrders.find((o) => o.orderId === orderId) || null
    }

    if (!order && isSupabaseRestoreDegraded()) {
      const sbRes = await fetchOrderFromSupabaseById(orderId)
      if (sbRes.order) {
        order = sbRes.order
      } else if (sbRes.error) {
        res.setHeader('Retry-After', '15')
        return res.status(503).json({
          success: false,
          code: 'STORAGE_RESTORE_DEGRADED',
          error: 'Hệ thống đang đồng bộ lại dữ liệu đơn hàng. Vui lòng thử lại sau 15 giây.',
        })
      }
    }

    if (!order) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy đơn hàng phù hợp' })
    }

    const cleanCustomerPhone = canonicalPhone(order.customer?.phone || '')
    if (canonicalPhone(cleanInputPhone) !== cleanCustomerPhone) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy đơn hàng phù hợp' })
    }

    // Khách hàng đã chứng minh sở hữu (nhập đúng cả mã đơn và SĐT) -> Trả về dữ liệu đơn hàng
    return res.json({
      success: true,
      orders: [formatCustomerOrderLookup(order, false)],
    })
  } catch (err) {
    console.error('Order lookup error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi tra cứu đơn hàng') })
  }
})

// ── 7.01 API Kiểm Tra Cự Ly & Điều Kiện Ship COD (Bán Kính 30km từ kho Hai Bà Trưng, Hà Nội) ──
const checkCodHandler = async (req, res) => {
  try {
    const params = { ...req.query, ...req.body }
    const { address = '', ward = '', district = '', city = 'Hà Nội' } = params
    const result = await calculateShippingDistance({ address, ward, district, city })
    const responseData = {
      ...result,
      codAllowed: result.isCodAllowed,
      fallbackMethod: result.isCodAllowed ? null : 'BANK_TRANSFER',
    }
    return res.json(responseData)
  } catch (err) {
    console.error('Check COD distance error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi kiểm tra khoảng cách giao hàng') })
  }
}
app.get('/api/shipping/check-cod', checkCodHandler)
app.post('/api/shipping/check-cod', checkCodHandler)

// ── 7.02 API Theo Dõi Hành Trình Đơn Hàng Trực Tiếp Qua Viettel Post ──
app.get('/api/shipping/viettelpost/track', lookupLimiter, async (req, res) => {
  try {
    const { trackingCode, query, token } = req.query
    const targetCode = String(trackingCode || query || '').trim()
    if (!targetCode) {
      return res.status(400).json({
        success: false,
        error: 'Vui lòng cung cấp chính xác mã vận đơn Viettel Post đã được cấp tại mục "Đơn hàng của bạn".',
      })
    }

    // Chỉ cho phép tra cứu theo orderId nếu khách hàng kèm trackingToken hợp lệ của chính đơn đó
    let hasValidOrderToken = false
    if (token && targetCode.toUpperCase().startsWith('QNS-')) {
      const existingOrder = orderPersistence.get(targetCode)
      const orderPhone = existingOrder?.customer?.phone || existingOrder?.customerPhone || ''
      if (existingOrder && verifyTrackingToken(targetCode, orderPhone, String(token))) {
        hasValidOrderToken = true
      }
    }

    const result = await trackOrderUniversal(targetCode, { strictTrackingOnly: !hasValidOrderToken })
    return res.json(result)
  } catch (err) {
    console.error('Viettel Post track API error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Đã có lỗi xảy ra khi tra cứu vận đơn.') })
  }
})

// ── 7.1 Server-Sent Events (SSE) Stream Real-time Biến Động Đơn Hàng — SEC-003 / G-07 ──────
app.get('/api/orders/events', (req, res) => {
  addSseClient(req, res)
})

// ── 7.2 API Đồng Bộ Hàng Loạt Trạng Thái Đơn Hàng Của Khách ───────────────
app.post('/api/orders/sync-batch', lookupLimiter, async (req, res) => {
  try {
    const { handleSyncBatchOrders } = await import('./lib/adminOrdersHandler.js')
    const result = await handleSyncBatchOrders(req.body?.orderIds)
    const { status: resultStatus, ...payload } = result || {}
    const httpStatus = Number(resultStatus) || (payload.success ? 200 : 400)
    if (httpStatus === 503) res.setHeader('Retry-After', '5')
    return res.status(httpStatus).json(payload)
  } catch (err) {
    console.error('Sync batch error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Đã có lỗi xảy ra khi đồng bộ đơn hàng.') })
  }
})

// ── 8. Yêu Cầu Hủy Đơn Hàng — SEC-002 / G-06 / P1-API-4 ──────
app.post('/api/orders/cancel-request', lookupLimiter, async (req, res) => {
  try {
    const { orderId, token, phone, reason = 'Khách yêu cầu hủy đơn' } = req.body
    if (!orderId) {
      return res.status(400).json({ success: false, error: 'Thiếu mã đơn hàng' })
    }

    const { orderPersistence, fetchOrderFromSupabaseById } = await import('./lib/orderPersistence.js')
    let order = orderPersistence.get(orderId)

    if (!order && isSupabaseRestoreDegraded()) {
      const sbRes = await fetchOrderFromSupabaseById(orderId)
      if (sbRes.order) {
        order = sbRes.order
      } else if (sbRes.error) {
        res.setHeader('Retry-After', '15')
        return res.status(503).json({
          success: false,
          code: 'STORAGE_RESTORE_DEGRADED',
          error: 'Hệ thống đang đồng bộ lại dữ liệu đơn hàng. Vui lòng thử lại sau 15 giây.',
        })
      }
    }

    if (!order) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy đơn hàng hoặc thông tin xác thực không khớp' })
    }

    // G-06: Xác thực quyền hủy đơn
    const customerPhone = order.customer?.phone || ''
    const cleanCustomerPhone = canonicalPhone(customerPhone)
    const cleanInputPhone = canonicalPhone(phone || '')

    let isAuthorized = false
    if (token && verifyTrackingToken(orderId, customerPhone, String(token))) {
      isAuthorized = true
    } else if (cleanInputPhone && cleanCustomerPhone && cleanInputPhone === cleanCustomerPhone) {
      isAuthorized = true
    }

    if (!isAuthorized) {
      return res.status(404).json({
        success: false,
        error: 'Không tìm thấy đơn hàng hoặc thông tin xác thực không khớp',
      })
    }

    // P1-API-4: Cấm khách tự hủy đơn đã thanh toán (PAID)
    const isPaid = String(order.paymentStatus || '').toUpperCase() === 'PAID' || String(order.payment?.status || '').toUpperCase() === 'PAID'
    if (isPaid) {
      return res.status(400).json({
        success: false,
        error: 'Đơn hàng đã thanh toán thành công, không thể tự hủy. Vui lòng liên hệ hotline 0973 486 218 để được hỗ trợ hoàn tiền.',
      })
    }

    // G-06: Chỉ cho phép hủy khi ở trạng thái PENDING hoặc AWAITING_PAYMENT
    if (order.status !== 'PENDING' && order.status !== 'AWAITING_PAYMENT') {
      return res.status(400).json({
        success: false,
        error: `Đơn hàng đang ở trạng thái ${order.status}, không thể hủy tự động. Vui lòng liên hệ hotline 0973 486 218.`,
      })
    }

    order.status = 'CANCELLED'
    order.cancelReason = String(reason || 'Khách yêu cầu hủy đơn').slice(0, 300)
    order.cancelledAt = new Date().toISOString()
    order.updatedAt = order.cancelledAt
    // P1-API-4: Soft-delete để bảo toàn lịch sử đơn hàng & đối soát tài chính
    orderPersistence.set(orderId, order)

    if (order.voucherCode) {
      releaseVoucher(order.voucherCode, orderId)
    }

    logSecurityAudit({
      action: 'CUSTOMER_ORDER_CANCEL',
      status: 'SUCCESS',
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'],
      details: { orderId, reason: order.cancelReason },
    })

    if (process.env.NODE_ENV !== 'test') {
      const { sendCancelledEmail } = await import('./lib/emailStatusUpdates.js')
      const { updateOrderStatusInSheet } = await import('./lib/googleSheets.js')

      Promise.allSettled([
        sendCancelledEmail(order, { reason: order.cancelReason }),
        updateOrderStatusInSheet(orderId, 'CANCELLED', order.cancelReason),
      ]).then((results) => {
        results.forEach((r, i) => {
          if (r.status === 'rejected') console.warn(`Cancel-request notify ${i} lỗi:`, r.reason?.message)
        })
      })
    }

    return res.json({
      success: true,
      orderId,
      status: 'CANCELLED',
      message: 'Yêu cầu hủy đơn đã được tiếp nhận thành công.',
    })
  } catch (err) {
    console.error('Cancel request error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi xử lý yêu cầu hủy đơn') })
  }
})

// ── 9. Quản Lý Đơn Hàng Admin & Xác Thực — SEC-001 / G-01 / G-02 / G-03 / AD1 / AD2 ──
app.post('/api/admin/login', adminLoginLimiter, (req, res) => {
  const result = verifyAdminLogin(req.body?.password)
  logSecurityAudit({
    userId: 'admin',
    action: result.status === 200 ? 'ADMIN_LOGIN_SUCCESS' : 'ADMIN_LOGIN_FAILURE',
    status: result.status === 200 ? 'SUCCESS' : 'FAILURE',
    ip: getClientIp(req),
    userAgent: req.headers['user-agent'],
  })
  return res.status(result.status).json(result.data)
})

app.post('/api/admin/logout', requireAdminAuth, (req, res) => {
  const token = req.adminSession?.token
  if (token) {
    revokeAdminToken(token)
    logSecurityAudit({
      userId: 'admin',
      action: 'ADMIN_LOGOUT',
      status: 'SUCCESS',
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'],
    })
  }
  return res.json({ success: true, message: 'Đăng xuất phiên quản trị thành công.' })
})

app.get('/api/admin/orders', requireAdminAuth, async (req, res) => {
  try {
    const { getAdminOrders } = await import('./lib/adminOrdersHandler.js')
    const result = await getAdminOrders(req.query)
    return res.json(result)
  } catch (err) {
    console.error('Admin get orders error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi tải danh sách đơn hàng') })
  }
})

app.get('/api/admin/orders/:orderId', requireAdminAuth, async (req, res) => {
  try {
    const { orderId } = req.params
    const { getAdminOrderDetail } = await import('./lib/adminOrdersHandler.js')
    const order = await getAdminOrderDetail(orderId)
    if (!order) {
      return res.status(404).json({ success: false, error: 'Không tìm thấy đơn hàng' })
    }
    return res.json(order)
  } catch (err) {
    console.error('Admin get order detail error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi tải chi tiết đơn hàng') })
  }
})

app.patch('/api/admin/orders/:orderId', requireAdminAuth, async (req, res) => {
  try {
    const { orderId } = req.params
    const { handleAdminOrderAction } = await import('./lib/adminOrdersHandler.js')
    const result = await handleAdminOrderAction(orderId, req.body)
    logSecurityAudit({
      userId: 'admin',
      action: `ADMIN_ORDER_${String(req.body?.action || 'UPDATE').toUpperCase()}`,
      status: result.status < 400 ? 'SUCCESS' : 'FAILURE',
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'],
      details: { orderId, action: req.body?.action, status: result.status },
    })
    return res.status(result.status).json(result.data)
  } catch (err) {
    console.error('Admin order action error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi cập nhật trạng thái đơn hàng') })
  }
})

// ── 9.1 Đồng Bộ Tự Động Hành Trình Viettel Post Cho Admin ─────────────────────────
app.post('/api/admin/orders/sync-viettelpost', requireAdminAuth, async (req, res) => {
  try {
    const { syncAllShippedOrdersWithViettelPost } = await import('./lib/viettelPostService.js')
    const result = await syncAllShippedOrdersWithViettelPost()
    return res.json(result)
  } catch (err) {
    console.error('Admin sync Viettel Post error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi đồng bộ Viettel Post') })
  }
})

app.post('/api/admin/orders/:orderId/sync-viettelpost', requireAdminAuth, async (req, res) => {
  try {
    const { orderId } = req.params
    const { forceDeliver = false } = req.body || {}
    const { syncSingleOrderWithViettelPost } = await import('./lib/viettelPostService.js')
    const result = await syncSingleOrderWithViettelPost(orderId, { forceDeliver })
    return res.json(result)
  } catch (err) {
    console.error('Admin single order sync Viettel Post error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi đồng bộ đơn hàng Viettel Post') })
  }
})

// ── 9.1c Quản lý Giao Dịch Ngân Hàng Cần Xử Lý (WP8) ──────────────────────────
app.get('/api/admin/payment-transactions', requireAdminAuth, async (req, res) => {
  try {
    const { getUnresolvedPaymentTransactions } = await import('./lib/paymentTransactions.js')
    const transactions = getUnresolvedPaymentTransactions()
    return res.json({ success: true, transactions })
  } catch (err) {
    console.error('Lỗi lấy giao dịch ngân hàng:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi tải giao dịch ngân hàng') })
  }
})

app.post('/api/admin/payment-transactions/:txId/resolve', requireAdminAuth, async (req, res) => {
  try {
    const { txId } = req.params
    const { action, orderId, note } = req.body || {}
    const { resolvePaymentTransaction } = await import('./lib/paymentTransactions.js')

    if (action === 'ASSIGN_ORDER') {
      if (!orderId) {
        return res.status(400).json({ success: false, error: 'Thiếu mã đơn hàng để gán' })
      }
      const { assignTransactionToOrder } = await import('./lib/paymentTransactions.js')
      const adminUser = req.adminUser?.username || 'admin'
      const result = await assignTransactionToOrder(txId, orderId, adminUser, note)
      logSecurityAudit({
        userId: 'admin',
        action: 'ADMIN_RESOLVE_TX_ASSIGN_ORDER',
        status: result.ok ? 'SUCCESS' : 'FAILURE',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: { txId, orderId, note },
      })
      return res.status(result.status).json({ success: result.ok, message: result.message || result.error })
    }

    if (action === 'IGNORE' || action === 'REFUND') {
      const adminUser = req.adminUser?.username || 'admin'
      const resolutionNote = String(note || (action === 'REFUND' ? 'Đã hoàn tiền' : 'Bỏ qua giao dịch')).trim()
      resolvePaymentTransaction(txId, {
        resolvedBy: adminUser,
        resolutionNote,
        outcome: action === 'REFUND' ? 'REFUNDED' : 'IGNORED',
      })
      logSecurityAudit({
        userId: 'admin',
        action: `ADMIN_RESOLVE_TX_${action}`,
        status: 'SUCCESS',
        ip: getClientIp(req),
        userAgent: req.headers['user-agent'],
        details: { txId, action, resolutionNote },
      })
      return res.json({ success: true, message: `Đã cập nhật trạng thái giao dịch ${txId}` })
    }

    return res.status(400).json({ success: false, error: 'Hành động không hợp lệ' })
  } catch (err) {
    console.error('Lỗi xử lý giao dịch ngân hàng:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi xử lý giao dịch ngân hàng') })
  }
})

// ── 9.1b Đồng Bộ Toàn Bộ Dữ Liệu Website Lên Google Sheets (Đơn Hàng, Chi Tiết SP, Chi Tiết SP Pyjama) ──
app.post('/api/admin/sync-sheets', requireAdminAuth, async (req, res) => {
  try {
    const { syncAllToGoogleSheets } = await import('./lib/googleSheets.js')
    const result = await syncAllToGoogleSheets()
    logSecurityAudit({
      userId: 'admin',
      action: 'ADMIN_SYNC_SHEETS',
      status: 'SUCCESS',
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'],
    })
    return res.json({ success: true, ...result })
  } catch (err) {
    console.error('Admin sync Google Sheets error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi đồng bộ Google Sheets') })
  }
})

// ── 9.1c Quản lý Góp ý & Khiếu nại từ Chatbot ──
app.get('/api/admin/feedbacks', requireAdminAuth, async (req, res) => {
  try {
    const { listFeedbackSubmissions } = await import('./lib/chat/feedback.js')
    const result = listFeedbackSubmissions(req.query)
    return res.json({ success: true, ...result })
  } catch (err) {
    console.error('Admin get feedbacks error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi tải danh sách góp ý') })
  }
})

app.patch('/api/admin/feedbacks/:id', requireAdminAuth, async (req, res) => {
  try {
    const { updateFeedbackStatus } = await import('./lib/chat/feedback.js')
    const result = updateFeedbackStatus(req.params.id, req.body || {})
    if (!result.success) {
      return res.status(400).json(result)
    }
    logSecurityAudit({
      userId: 'admin',
      action: 'ADMIN_UPDATE_FEEDBACK_STATUS',
      status: 'SUCCESS',
      ip: getClientIp(req),
      userAgent: req.headers['user-agent'],
      details: { feedbackId: String(req.params.id || '').slice(0, 40), status: result.status },
    })
    return res.json(result)
  } catch (err) {
    console.error('Admin update feedback status error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi cập nhật trạng thái góp ý') })
  }
})

// ── 9.2 Viettel Post Webhook Receiver (Tự động cập nhật khi bưu tá phát thành công) ───
app.post('/api/shipping/viettelpost/webhook', async (req, res) => {
  try {
    const rawAuthHeader = req.headers['authorization'] || req.headers['x-api-key'] || req.query.token || ''
    const expectedSecret = process.env.VIETTELPOST_WEBHOOK_SECRET

    if (!expectedSecret) {
      if (process.env.NODE_ENV === 'production') {
        console.warn('⛔ [VIETTEL POST WEBHOOK REJECTED] VIETTELPOST_WEBHOOK_SECRET chưa được cấu hình ở production')
        return res.status(503).json({ success: false, message: 'Webhook endpoint is disabled until configured' })
      }
    } else {
      const authHeader = String(rawAuthHeader).replace(/^Bearer\s+/i, '').trim()
      const secretStr = String(expectedSecret).trim()
      const bufHeader = Buffer.from(authHeader, 'utf8')
      const bufExpected = Buffer.from(secretStr, 'utf8')
      let isSecretValid = false
      if (bufHeader.length === bufExpected.length && bufExpected.length > 0) {
        const crypto = await import('crypto')
        isSecretValid = crypto.default.timingSafeEqual(bufHeader, bufExpected)
      }
      if (!isSecretValid) {
        console.warn('⛔ [VIETTEL POST WEBHOOK REJECTED] Sai Secret Token / Unauthorized request')
        return res.status(401).json({ success: false, message: 'Unauthorized webhook request' })
      }
    }

    const payload = req.body || {}
    const trackingCode = String(payload.ORDER_NUMBER || payload.order_number || payload.trackingCode || payload.orderId || '').trim()
    const statusCode = String(payload.ORDER_STATUS || payload.status || payload.STATUS_ID || '')
    const statusName = String(payload.STATUS_NAME || payload.status_name || payload.note || '').toLowerCase()

    console.log(`📦 [VIETTEL POST WEBHOOK] Nhận tín hiệu từ Viettel Post: Mã ${trackingCode} — Trạng thái: ${statusCode} (${statusName})`)

    const isDelivered =
      statusCode === '501' ||
      statusCode === '504' ||
      statusCode === '104' ||
      statusName.includes('thành công') ||
      statusName.includes('đã nhận') ||
      statusName.includes('ký nhận') ||
      statusName.includes('hoàn tất')

    if (trackingCode) {
      const { orderPersistence } = await import('./lib/orderPersistence.js')
      const allOrders = orderPersistence.getAll()
      const matchedOrder = allOrders.find(
        (o) =>
          (o.trackingCode && o.trackingCode.toLowerCase() === trackingCode.toLowerCase()) ||
          (o.trackingNumber && o.trackingNumber.toLowerCase() === trackingCode.toLowerCase()) ||
          (o.orderId && o.orderId.toLowerCase() === trackingCode.toLowerCase())
      )

      if (matchedOrder) {
        if (isDelivered) {
          const { handleAdminOrderAction } = await import('./lib/adminOrdersHandler.js')
          await handleAdminOrderAction(matchedOrder.orderId, {
            action: 'DELIVER',
            note: `Viettel Post Webhook: Đã giao hàng thành công (${statusName || 'Bưu tá đã phát'})`,
          })
          console.log(`✅ [VIETTEL POST WEBHOOK] Đơn #${matchedOrder.orderId} đã tự động chuyển sang DELIVERED!`)
        } else {
          matchedOrder.viettelPostStatus = payload.STATUS_NAME || payload.status_name || 'Đang vận chuyển'
          matchedOrder.viettelPostLastSync = new Date().toISOString()
          orderPersistence.set(matchedOrder.orderId, matchedOrder)
          const { broadcastOrderUpdate } = await import('./lib/orderEvents.js')
          const { formatAdminOrder } = await import('./lib/adminOrdersHandler.js')
          broadcastOrderUpdate(formatAdminOrder(matchedOrder))
        }
      }
    }

    return res.json({ success: true, message: 'Viettel Post Webhook processed successfully' })
  } catch (err) {
    console.error('Viettel Post webhook error:', err)
    return res.status(500).json({ success: false, error: safeErrorMessage(err, 'Lỗi xử lý Viettel Post webhook') })
  }
})

// ── 10. Hệ Thống Tài Khoản Khách Hàng, Voucher & Broadcast ──────
registerAuthEndpoints(app)

// ── 10.1 Hệ Thống Đánh Giá Sản Phẩm Thật (Real Customer Reviews) ──
registerReviewEndpoints(app)

// ── 10.2 Hệ Thống Ưu Đãi Hội Viên & Điểm Thưởng (Loyalty Program) ──
registerLoyaltyEndpoints(app, { deferBackgroundSync: true })

// ── G4: Kiểm soát truy cập chặt chẽ đối với ảnh chứng từ chuyển khoản (/uploads/payment-proofs/*) ──
// Không cho phép express.static phục vụ công khai chứng từ ngân hàng của khách hàng.
// Chỉ cho phép khi có chữ ký HMAC hợp lệ (?exp=...&sig=...) hoặc phiên Admin hợp lệ.
const publicUploadsPath = path.resolve(__dirname, '../public/uploads')
if (!fs.existsSync(publicUploadsPath)) {
  fs.mkdirSync(publicUploadsPath, { recursive: true })
}

app.get('/uploads/payment-proofs/:filename', async (req, res) => {
  const rawFilename = String(req.params.filename || '').trim()
  const cleanFilename = path.basename(rawFilename)
  if (!/^proof_[a-f0-9]{16,64}\.(jpg|png|webp)$/i.test(cleanFilename)) {
    return res.status(404).json({ success: false, error: 'Không tìm thấy tệp chứng từ.' })
  }

  const hasValidSignature = verifySignedProofRequest(cleanFilename, req.query?.exp, req.query?.sig)
  let hasAdminAccess = false
  if (!hasValidSignature) {
    const authHeader = String(req.headers['authorization'] || '')
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    const adminToken = bearerToken || String(req.headers['x-admin-token'] || req.query?.adminToken || '').trim()
    if (adminToken) {
      hasAdminAccess = Boolean(verifyAdminSessionToken(adminToken)?.isValid)
    }
  }

  if (!hasValidSignature && !hasAdminAccess) {
    return res.status(403).json({
      success: false,
      code: 'PROOF_ACCESS_DENIED',
      error: 'Truy cập bị từ chối: Yêu cầu liên kết chứng từ có chữ ký hợp lệ hoặc quyền quản trị viên.',
    })
  }

  const primaryDir = resolveProofUploadsDir()
  const candidatePaths = [
    path.join(primaryDir, cleanFilename),
    path.join(publicUploadsPath, 'payment-proofs', cleanFilename),
  ]
  let foundPath = candidatePaths.find((p) => fs.existsSync(p))
  if (!foundPath) {
    try {
      const matchedOrder = orderPersistence.getAll().find((o) => {
        if (o?.paymentProofBackup?.fileName === cleanFilename && o.paymentProofBackup.base64) {
          return true
        }
        const proofUrl = String(o?.payment?.proofImageUrl || '')
        return proofUrl.endsWith(`/${cleanFilename}`) && Boolean(o?.paymentProofBackup?.base64)
      })
      if (matchedOrder?.paymentProofBackup?.base64) {
        if (!fs.existsSync(primaryDir)) {
          fs.mkdirSync(primaryDir, { recursive: true })
        }
        const restoredPath = path.join(primaryDir, cleanFilename)
        fs.writeFileSync(restoredPath, Buffer.from(matchedOrder.paymentProofBackup.base64, 'base64'))
        foundPath = restoredPath
      }
    } catch (restoreErr) {
      console.warn('⚠️ Không thể khôi phục tệp chứng từ từ bản sao lưu:', restoreErr?.message || restoreErr)
    }
  }
  if (!foundPath) {
    try {
      const cloudBuf = await downloadPaymentProofFromCloud(cleanFilename)
      if (cloudBuf && cloudBuf.length > 0) {
        if (!fs.existsSync(primaryDir)) {
          fs.mkdirSync(primaryDir, { recursive: true })
        }
        const restoredPath = path.join(primaryDir, cleanFilename)
        fs.writeFileSync(restoredPath, cloudBuf)
        foundPath = restoredPath
      }
    } catch (cloudErr) {
      console.warn('⚠️ Không thể khôi phục tệp chứng từ từ Supabase Storage:', cloudErr?.message || cloudErr)
    }
  }
  if (!foundPath) {
    return res.status(404).json({ success: false, error: 'Tệp chứng từ không tồn tại.' })
  }

  res.setHeader('Cache-Control', 'private, no-store, max-age=0')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  return res.sendFile(foundPath)
})

app.use('/uploads/payment-proofs', (_req, res) => {
  return res.status(403).json({
    success: false,
    code: 'PROOF_ACCESS_DENIED',
    error: 'Thư mục chứng từ thanh toán được bảo vệ.',
  })
})

// Phục vụ các tài nguyên uploads công khai khác (ngoài payment-proofs)
if (String(process.env.UPLOADS_DIR || '').trim()) {
  const rawUploadsEnv = path.resolve(String(process.env.UPLOADS_DIR).trim())
  const baseUploadsEnv = rawUploadsEnv.replace(/[\\/]+$/, '').endsWith('payment-proofs')
    ? path.dirname(rawUploadsEnv)
    : rawUploadsEnv
  app.use('/uploads/reviews', express.static(path.resolve(baseUploadsEnv, 'reviews')))
}
app.use('/uploads', express.static(publicUploadsPath))

// ── 11. Hệ Thống Chatbot Trợ Lý Ảo QuanNguyenS (Nạp bất đồng bộ, không chặn mở cổng HTTP) ────────
let cachedChatRouter = null
let chatRouterLoadPromise = null
let chatRouterLoadFailed = false

function getChatRouter() {
  if (cachedChatRouter) return Promise.resolve(cachedChatRouter)
  if (!chatRouterLoadPromise) {
    chatRouterLoadPromise = import('./lib/chat/chatRouter.js')
      .then((mod) => {
        cachedChatRouter = mod.default
        chatRouterLoadFailed = false
        console.log('🤖 [CHATBOT] Đã đăng ký các tuyến /api/chat và /api/chat/handoff.')
        return cachedChatRouter
      })
      .catch((chatInitErr) => {
        chatRouterLoadFailed = true
        chatRouterLoadPromise = null
        console.warn('⚠️ [CHATBOT WARNING] Không thể nạp chatRouter:', chatInitErr?.message || chatInitErr)
        return null
      })
  }
  return chatRouterLoadPromise
}

app.use('/api/chat', async (req, res, next) => {
  try {
    const router = await getChatRouter()
    if (!router) {
      return res.status(503).json({
        success: false,
        error: chatRouterLoadFailed
          ? 'Trợ lý trực tuyến tạm thời gián đoạn. Quý khách vui lòng liên hệ hotline 0973 486 218 ạ!'
          : 'Hệ thống trợ lý đang khởi tạo, vui lòng thử lại sau giây lát.',
      })
    }
    return router(req, res, next)
  } catch (err) {
    return next(err)
  }
})

// ── P1-2: Chuyển hướng 301 vĩnh viễn cho URL Slug sản phẩm cũ -> mới ─────
app.get('/san-pham/:productSlug', (req, res, next) => {
  const rawSlug = String(req.params.productSlug || '').trim().toLowerCase()
  const canonicalSlug = LEGACY_PRODUCT_SLUG_REDIRECTS[rawSlug]
  if (canonicalSlug) {
    const qsIndex = req.originalUrl.indexOf('?')
    const querySuffix = qsIndex !== -1 ? req.originalUrl.slice(qsIndex) : ''
    return res.redirect(301, `/san-pham/${canonicalSlug}${querySuffix}`)
  }
  next()
})

// ── P1-2: Phục vụ Frontend SPA trong môi trường Production ─────
const distPath = path.resolve(__dirname, '../dist')
if (process.env.NODE_ENV === 'production') {
  if (!fs.existsSync(distPath) || !fs.existsSync(path.join(distPath, 'index.html'))) {
    process.stderr.write(
      '❌ [CRITICAL ERROR] Không tìm thấy thư mục dist/ hoặc dist/index.html!\n' +
        'Vui lòng chạy `npm run build` trước khi chạy `npm start` trong môi trường production.\n'
    )
    process.exit(1)
  }
  app.use(express.static(distPath))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next()
    }
    res.sendFile(path.join(distPath, 'index.html'))
  })
} else if (fs.existsSync(distPath)) {
  app.use(express.static(distPath))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next()
    }
    res.sendFile(path.join(distPath, 'index.html'))
  })
}

// ── Centralized Error Handling Middleware (API-01) ─────────────
app.use((err, req, res, next) => {
  console.error('🚨 [SERVER ERROR]:', err)
  if (res.headersSent) return next(err)
  const status = typeof err.status === 'number' ? err.status : 500
  const isProd = process.env.NODE_ENV === 'production'
  return res.status(status).json({
    success: false,
    error: isProd ? 'Đã có lỗi xảy ra trên hệ thống. Vui lòng liên hệ hotline: 0973 486 218' : (err.message || 'Lỗi máy chủ'),
  })
})

function withStartupTimeout(promise, ms, label) {
  let timer = null
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timeout sau ${ms}ms`)), ms)
      if (timer.unref) timer.unref()
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

// Kiểm tra toàn vẹn cấu hình môi trường (Fail-Closed đối với khóa bảo mật lõi)
if (String(process.env.NODE_ENV || '').trim().toLowerCase() !== 'test' && !isNodeTestRunner) {
  const envResults = validateEnvironment(process.env)
  printEnvReport(envResults)
  if (envResults.hasFatalErrors) {
    process.stderr.write(
      '🛑 [CRITICAL ERROR] Thiếu/sai biến môi trường bắt buộc ở chế độ Production. Dừng khởi động!\n' +
        `🛑 [CRITICAL DETAILS]: ${envResults.errors.join(' | ')}\n`
    )
    process.exit(1)
  }
}

// Khởi chạy server
let server = null

function canAutoFreeDevPort() {
  const explicitOptIn = String(process.env.DEV_AUTO_FREE_PORT || '').trim().toLowerCase() === 'true'
  return (
    explicitOptIn &&
    isDevelopmentEnv() &&
    !isProductionEnv() &&
    !isManagedOrContainerRuntime() &&
    !isNodeTestRunner
  )
}

/**
 * G7: Chỉ cho phép giải phóng cổng tự động trên máy dev cá nhân khi bật rõ ràng
 * DEV_AUTO_FREE_PORT=true VÀ NODE_ENV=development VÀ không nằm trong container/PM2/Render/CI.
 * Tuyệt đối không bao giờ tự giết PID của chính mình hoặc tiến trình cha (ppid).
 */
export function forceFreePort(targetPort) {
  if (!canAutoFreeDevPort()) return false
  const port = Number(targetPort)
  if (!Number.isFinite(port) || port <= 0) return false
  const myPid = process.pid
  const parentPid = process.ppid

  if (process.platform === 'win32') {
    try {
      const output = execSync('netstat -ano -p tcp', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      const lines = output.split('\n')
      let killed = false
      for (const line of lines) {
        const parts = line.trim().split(/\s+/)
        if (parts.length >= 5 && parts[0] === 'TCP') {
          const localAddr = parts[1]
          const state = parts[3]
          const pid = parseInt(parts[4], 10)
          if (
            state === 'LISTENING' &&
            localAddr.endsWith(`:${port}`) &&
            pid &&
            pid !== myPid &&
            pid !== parentPid
          ) {
            try {
              execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' })
              console.log(`🧹 [PORT CLEANUP] Đã tự động giải phóng cổng ${port} từ tiến trình cũ PID ${pid}.`)
              killed = true
            } catch {}
          }
        }
      }
      return killed
    } catch {}
  } else {
    try {
      const output = execSync(`lsof -tiTCP:${port} -sTCP:LISTEN 2>/dev/null || true`, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
      const pids = output
        .split(/\s+/)
        .map((s) => Number.parseInt(s.trim(), 10))
        .filter((pid) => Number.isFinite(pid) && pid > 1 && pid !== myPid && pid !== parentPid)
      for (const pid of pids) {
        try {
          process.kill(pid, 'SIGTERM')
        } catch {}
      }
      return pids.length > 0
    } catch {}
  }
  return false
}

let listenRetries = 0
function startExpressServer() {
  if (canAutoFreeDevPort() && listenRetries === 0) {
    forceFreePort(PORT)
  }

  server = app.listen(PORT, '0.0.0.0', () => {
    const bootMs = Date.now() - serverBootStartMs
    console.log(`\n======================================================`)
    console.log(`🚀 QuanNguyenS Order Server đang lắng nghe tại: http://0.0.0.0:${PORT} (NODE_ENV=${process.env.NODE_ENV || 'development'}, readyIn=${bootMs}ms)`)
    console.log(`======================================================`)

    const runDeferredStartupTasks = async () => {
      if (server?.isShuttingDown) return

      // Nạp trước chatbot router & đồng bộ Telegram Webhook trong nền (không chặn /livez khi vừa mở cổng)
      getChatRouter().catch(() => {})
      startLoyaltyBackgroundServices()

      const initTasks = [
        // 1. Kiểm tra Google Sheets (chế độ degraded an toàn nếu thiếu credentials hoặc quá thời gian)
        (async () => {
          try {
            if (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY && process.env.GOOGLE_SHEET_ID) {
              const sheetInitPromise = initializeSheet()
              try {
                await withStartupTimeout(sheetInitPromise, 5000, 'Google Sheets init')
                sheetStatus = { ready: true, error: null }
                console.log('✅ Google Sheets kết nối thành công.')
              } catch (sheetErr) {
                sheetStatus = { ready: false, error: safeErrorMessage(sheetErr, 'Lỗi kết nối Google Sheets') }
                console.warn('⚠️ [DEGRADED MODE] Google Sheets init warning:', sheetErr.message)
                if (String(sheetErr?.message || '').includes('timeout')) {
                  sheetInitPromise
                    .then(() => {
                      sheetStatus = { ready: true, error: null }
                      console.log('✅ Google Sheets kết nối thành công (hoàn tất nền).')
                    })
                    .catch((bgErr) => {
                      sheetStatus = { ready: false, error: safeErrorMessage(bgErr, 'Lỗi kết nối Google Sheets') }
                      console.warn('⚠️ [DEGRADED MODE] Google Sheets init nền thất bại:', bgErr?.message || bgErr)
                    })
                }
              }
            } else {
              sheetStatus = { ready: false, error: 'Chưa cấu hình Google Service Account trong .env (đơn hàng lưu tại local disk storage)' }
              console.warn('⚠️ [DEGRADED MODE] Google Service Account chưa được cấu hình. Đơn hàng lưu tại local persistence storage.')
            }
          } catch (sheetErr) {
            sheetStatus = { ready: false, error: safeErrorMessage(sheetErr, 'Lỗi kết nối Google Sheets') }
            console.warn('⚠️ [DEGRADED MODE] Google Sheets init warning:', sheetErr.message)
          }
        })(),

        // 2. Kiểm tra Email Transporter & Header Sender (WP-1.4 / WP-4.1)
        (async () => {
          try {
            const emailRes = await verifyTransporter()
            if (emailRes?.success) {
              emailStatus = { ready: true, error: null }
              console.log('✅ HTTPS/SMTP Email kết nối thành công.')
            } else {
              emailStatus = { ready: false, error: emailRes?.error || 'Chưa cấu hình dịch vụ gửi email' }
              if (process.env.NODE_ENV === 'production') {
                console.error('❌ [PRODUCTION EMAIL ERROR] Production không có đường gửi email HTTPS hợp lệ:', emailRes?.error)
              } else {
                console.warn('⚠️ Email chưa sẵn sàng:', emailRes?.error)
              }
            }
            if (process.env.NODE_ENV === 'production') {
              const { validateEmailSenderHeaders } = await import('./lib/httpsEmailService.js')
              await withStartupTimeout(validateEmailSenderHeaders(), 5000, 'Email sender header MX check').catch(() => {})
            }
          } catch (emailErr) {
            emailStatus = { ready: false, error: safeErrorMessage(emailErr, 'Lỗi kiểm tra dịch vụ email') }
            console.warn('⚠️ Email warning:', emailErr.message)
          }
        })(),

        // 3. Đồng bộ người dùng, mã ưu đãi & đơn hàng từ Supabase Cloud vào SQLite khi khởi động (RENDER FREE CLOUD PERSISTENCE)
        (async () => {
          let restoreInFlight = false
          const runRestoreAttempt = async (attemptNum = 1) => {
            if (server?.isShuttingDown) return false
            if (restoreInFlight) return false
            restoreInFlight = true
            try {
              return await runRestoreAttemptInner(attemptNum)
            } finally {
              restoreInFlight = false
            }
          }
          const runRestoreAttemptInner = async (attemptNum = 1) => {
            if (server?.isShuttingDown) return false
            try {
              const { isSupabaseConfigured } = await import('./lib/supabaseClient.js')
              if (!isSupabaseConfigured()) {
                setSupabaseRestoreState({
                  restoreStatus: 'disabled',
                  tableRestoreStatus: { users: 'disabled', orders: 'disabled', vouchers: 'disabled', extended: 'disabled' },
                })
                return true
              }

              setSupabaseRestoreState({
                restoreStatus: 'restoring',
                restoreAttempts: attemptNum,
              })

              const {
                syncUsersFromSupabaseDetailed,
                syncVouchersFromSupabaseDetailed,
                syncExtendedDataFromSupabaseDetailed,
                ensureSystemAccount,
              } = await import('./lib/accountDb.js')
              const { syncOrdersFromSupabaseDetailed } = await import('./lib/orderPersistence.js')

              ensureSystemAccount()

              const safeWrap = (promise, label) =>
                withStartupTimeout(promise, 10000, label).catch((err) => ({
                  ok: false,
                  count: 0,
                  error: err?.message || `${label} error`,
                }))

              const ordersTimeoutLabel = 'Supabase order sync'
              // Thứ tự bắt buộc: users -> vouchers -> extended (loyalty_members/ledger) XONG TRƯỚC, rồi mới khôi phục orders
              // (orders có thể kích hoạt hook tích điểm/cấp voucher thăng hạng nên cần hội viên, sổ cái, voucher đã sẵn sàng).
              const usersRes = await safeWrap(syncUsersFromSupabaseDetailed(), 'Supabase user sync')
              const vouchersRes = await safeWrap(syncVouchersFromSupabaseDetailed(), 'Supabase voucher sync')
              const extendedEnabled = String(process.env.SUPABASE_MIRROR_EXTENDED || '').trim().toLowerCase() === 'true'
              const extendedRes = !extendedEnabled
                ? { ok: true, count: 0, disabled: true }
                : usersRes?.ok
                  ? await safeWrap(syncExtendedDataFromSupabaseDetailed(), 'Supabase extended sync')
                  : { ok: false, count: 0, skipped: true, error: 'users restore incomplete' }
              const ordersRes = await safeWrap(syncOrdersFromSupabaseDetailed(), ordersTimeoutLabel)

              const coreOk = Boolean(
                usersRes?.ok && vouchersRes?.ok && ordersRes?.ok && (!extendedEnabled || extendedRes?.ok)
              )
              const nowIso = new Date().toISOString()

              if (coreOk) {
                setSupabaseRestoreState({
                  restoreStatus: 'ready',
                  tableRestoreStatus: {
                    users: 'ok',
                    orders: 'ok',
                    vouchers: 'ok',
                    extended: extendedRes?.disabled ? 'disabled' : (extendedRes?.ok ? 'ok' : 'degraded'),
                  },
                  lastRestoreAt: nowIso,
                  lastRestoreError: extendedRes?.ok || extendedRes?.disabled ? null : (extendedRes?.error || null),
                  restoreDegradedSince: null,
                  lastRestoredCounts: {
                    users: usersRes.count || 0,
                    vouchers: vouchersRes.count || 0,
                    orders: ordersRes.count || 0,
                    extended: extendedRes?.count || 0,
                  },
                })
                console.log(
                  `☁️ [SUPABASE SYNC] Khôi phục thành công từ Supabase Cloud: ${usersRes.count || 0} tài khoản, ${vouchersRes.count || 0} mã ưu đãi, ${ordersRes.count || 0} đơn hàng.`
                )
                return true
              }

              const errParts = []
              if (!usersRes?.ok) errParts.push(`users: ${usersRes?.error || 'failed'}`)
              if (!vouchersRes?.ok) errParts.push(`vouchers: ${vouchersRes?.error || 'failed'}`)
              if (!ordersRes?.ok) errParts.push(`orders: ${ordersRes?.error || 'failed'}`)
              if (extendedEnabled && !extendedRes?.ok) errParts.push(`extended: ${extendedRes?.error || 'failed'}`)
              const combinedErr = errParts.join('; ')
              const prevState = getSupabaseSyncStatus()

              setSupabaseRestoreState({
                restoreStatus: 'degraded',
                tableRestoreStatus: {
                  users: usersRes?.ok ? 'ok' : 'degraded',
                  orders: ordersRes?.ok ? 'ok' : 'degraded',
                  vouchers: vouchersRes?.ok ? 'ok' : 'degraded',
                  extended: extendedRes?.disabled ? 'disabled' : (extendedRes?.ok ? 'ok' : 'degraded'),
                },
                lastRestoreAt: nowIso,
                lastRestoreError: combinedErr,
                restoreDegradedSince: prevState.restoreDegradedSince || nowIso,
              })

              console.warn(`⚠️ [SUPABASE SYNC DEGRADED] Lần thử #${attemptNum} chưa hoàn tất (${combinedErr}). Sẽ tự động thử lại nền.`)
              notifyOwnerCriticalIssue({
                key: 'supabase_restore_degraded',
                title: 'Khôi phục dữ liệu từ Supabase khi khởi động bị gián đoạn',
                message: `Các bảng lỗi/timeout ở lần thử #${attemptNum}: ${combinedErr}. Hệ thống đang tự thử lại nền.`,
                severity: 'HIGH',
              }).catch(() => {})

              return false
            } catch (syncErr) {
              const nowIso = new Date().toISOString()
              const prevState = getSupabaseSyncStatus()
              setSupabaseRestoreState({
                restoreStatus: 'degraded',
                lastRestoreAt: nowIso,
                lastRestoreError: syncErr?.message || 'Supabase restore exception',
                restoreDegradedSince: prevState.restoreDegradedSince || nowIso,
              })
              console.warn('⚠️ [SUPABASE SYNC] Không thể đồng bộ dữ liệu từ Supabase:', syncErr.message)
              return false
            }
          }

          const scheduleRetry = (attemptNum) => {
            if (server?.isShuttingDown) return
            const delayMs = Math.min(15 * 60 * 1000, 30 * 1000 * Math.pow(2, Math.max(0, attemptNum - 2)))
            server.supabaseRetryTimer = setTimeout(async () => {
              const ok = await runRestoreAttempt(attemptNum)
              if (!ok && !server?.isShuttingDown) {
                scheduleRetry(attemptNum + 1)
              }
            }, delayMs)
            if (server.supabaseRetryTimer.unref) server.supabaseRetryTimer.unref()
          }

          const firstOk = await runRestoreAttempt(1)
          if (!firstOk && !server?.isShuttingDown) {
            scheduleRetry(2)
          }
        })(),
      ]

      await Promise.allSettled(initTasks)
      if (server?.isShuttingDown) return
      isServerReady = true

      // ── Khởi động tiến trình tự động đồng bộ hành trình Viettel Post định kỳ (mỗi 2 phút) ──
      const VIETTEL_SYNC_INTERVAL_MS = 2 * 60 * 1000
      const viettelSyncTimer = setInterval(async () => {
        try {
          const { syncAllShippedOrdersWithViettelPost } = await import('./lib/viettelPostService.js')
          const syncRes = await syncAllShippedOrdersWithViettelPost()
          if (syncRes.deliveredCount > 0) {
            console.log(`🚚 [VIETTEL POST AUTO-SYNC] Đã tự động cập nhật ${syncRes.deliveredCount} đơn hàng sang "Đã giao" (DELIVERED).`)
          }
        } catch (err) {
          console.warn('⚠️ Lỗi chu kỳ đồng bộ Viettel Post:', err.message)
        }
      }, VIETTEL_SYNC_INTERVAL_MS)
      if (viettelSyncTimer.unref) viettelSyncTimer.unref()
      server.viettelSyncTimer = viettelSyncTimer

      // Rải đều thời điểm chạy lần đầu để tránh CPU/RAM spike ngay sau khi Render kiểm tra cổng
      const initVtTimer = setTimeout(async () => {
        if (server?.isShuttingDown) return
        try {
          const { syncAllShippedOrdersWithViettelPost } = await import('./lib/viettelPostService.js')
          await syncAllShippedOrdersWithViettelPost()
        } catch (e) {}
      }, 5000)
      if (initVtTimer.unref) initVtTimer.unref()
      server.initVtTimer = initVtTimer

      // Job Loyalty hàng ngày (voucher sinh nhật, hạ hạng, hết hạn điểm): chạy mỗi 12 giờ, bỏ qua khi đang khôi phục Supabase
      const loyaltyJobsTimer = setInterval(async () => {
        if (server?.isShuttingDown || isSupabaseRestoreDegraded()) return
        try {
          const { runAllDailyLoyaltyJobs } = await import('./lib/loyalty/jobs.js')
          runAllDailyLoyaltyJobs()
        } catch (jobErr) {
          console.warn('⚠️ Lỗi job Loyalty định kỳ:', jobErr?.message || jobErr)
        }
      }, 12 * 60 * 60 * 1000)
      if (loyaltyJobsTimer.unref) loyaltyJobsTimer.unref()
      server.loyaltyJobsTimer = loyaltyJobsTimer

      // Dọn dẹp định kỳ dữ liệu tạm/phiên hết hạn (D3) mỗi 6 giờ
      const initCleanupTimer = setTimeout(() => {
        if (server?.isShuttingDown) return
        import('./lib/cleanupService.js').then(({ cleanupExpiredData }) => {
          if (server?.isShuttingDown) return
          try { cleanupExpiredData() } catch {}
          const cleanupTimer = setInterval(() => {
            try { cleanupExpiredData() } catch (e) { console.warn('Cleanup error:', e.message) }
          }, 6 * 60 * 60 * 1000)
          if (cleanupTimer.unref) cleanupTimer.unref()
          server.cleanupTimer = cleanupTimer
        }).catch(() => {})
      }, 10000)
      if (initCleanupTimer.unref) initCleanupTimer.unref()
      server.initCleanupTimer = initCleanupTimer

      // Quét định kỳ đơn VietQR bỏ dở (G6: chỉ hủy khi UNPAID_QR_AUTOCANCEL_HOURS > 0 và đơn chưa có ảnh chứng từ)
      const initQrSweepTimer = setTimeout(() => {
        if (server?.isShuttingDown) return
        import('./lib/paymentState.js').then(({ sweepExpiredOrders }) => {
          if (server?.isShuttingDown) return
          try { sweepExpiredOrders() } catch {}
          const qrSweepTimer = setInterval(() => {
            try { sweepExpiredOrders() } catch (e) { console.warn('QR sweep error:', e.message) }
          }, 15 * 60 * 1000)
          if (qrSweepTimer.unref) qrSweepTimer.unref()
          server.qrSweepTimer = qrSweepTimer
        }).catch(() => {})
      }, 15000)
      if (initQrSweepTimer.unref) initQrSweepTimer.unref()
      server.initQrSweepTimer = initQrSweepTimer

      // Khởi động sao lưu dự phòng định kỳ (DATA-01)
      const initBackupTimer = setTimeout(() => {
        if (server?.isShuttingDown) return
        import('./lib/backupService.js').then(({ performDatabaseBackup }) => {
          if (server?.isShuttingDown) return
          performDatabaseBackup().catch((e) => console.warn('Backup error on start:', e.message))
          const dailyBackupTimer = setInterval(() => {
            performDatabaseBackup().catch((e) => console.warn('Daily backup error:', e.message))
          }, 24 * 60 * 60 * 1000)
          if (dailyBackupTimer.unref) dailyBackupTimer.unref()
          server.dailyBackupTimer = dailyBackupTimer
        }).catch(() => {})
      }, 20000)
      if (initBackupTimer.unref) initBackupTimer.unref()
      server.initBackupTimer = initBackupTimer
    }

    const bgInitTimer = setTimeout(() => {
      runDeferredStartupTasks().catch((bgErr) => {
        console.warn('⚠️ [DEFERRED BOOT WARNING]:', bgErr?.message || bgErr)
      })
    }, 150)
    if (bgInitTimer.unref) bgInitTimer.unref()
    server.bgInitTimer = bgInitTimer
  })

  // Render Proxy Timeout Alignment (120s keepAliveTimeout & 125s headersTimeout tránh 502 khi proxy giữ kết nối)
  server.keepAliveTimeout = 120 * 1000
  server.headersTimeout = 125 * 1000

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && listenRetries < 2 && canAutoFreeDevPort()) {
      listenRetries++
      console.warn(`⚠️ [PORT OCCUPIED] Cổng HTTP ${PORT} đang bị tiến trình cũ chiếm dụng. Đang tự động giải phóng...`)
      forceFreePort(PORT)
      setTimeout(() => {
        try { server.close() } catch {}
        console.log(`🔄 [PORT RECONNECT] Đang khởi động lại server trên cổng ${PORT}...`)
        startExpressServer()
      }, 600)
      return
    }

    process.stderr.write(`❌ [SERVER LISTEN ERROR]: Không thể mở cổng HTTP ${PORT}: ${err?.stack || err?.message || err}\n`)
    process.exit(1)
  })
}

if (process.env.NO_AUTO_LISTEN !== 'true') {
  startExpressServer()
}

// Graceful shutdown (OPS-002)
let shutdownInProgress = false
const shutdown = async (signal) => {
  if (shutdownInProgress) return
  shutdownInProgress = true
  console.log(`\n🛑 Nhận tín hiệu ${signal}. Đang đóng server an toàn...`)
  isServerReady = false
  if (server) {
    server.isShuttingDown = true
    const timersToClear = [
      server.bgInitTimer,
      server.initVtTimer,
      server.initBackupTimer,
      server.initCleanupTimer,
      server.initQrSweepTimer,
      server.supabaseRetryTimer,
    ]
    for (const timer of timersToClear) {
      if (timer) clearTimeout(timer)
    }
    const intervalsToClear = [
      server.viettelSyncTimer,
      server.loyaltyJobsTimer,
      server.dailyBackupTimer,
      server.cleanupTimer,
      server.qrSweepTimer,
    ]
    for (const interval of intervalsToClear) {
      if (interval) clearInterval(interval)
    }
  }

  try {
    const [{ stopTelegramPolling }, { closeAllSseClients }] = await Promise.all([
      import('./lib/loyalty/otpProviders/telegramProvider.js'),
      import('./lib/orderEvents.js'),
    ])
    stopTelegramPolling()
    closeAllSseClients()
  } catch (_) {}

  let drainPromise = null
  const drainQueuesAndCloseSqlite = () => {
    if (!drainPromise) {
      drainPromise = (async () => {
        try {
          const { flushSheetsSyncQueue } = await import('./lib/googleSheets.js')
          await Promise.allSettled([
            flushSupabaseSyncQueue(10000),
            flushSheetsSyncQueue(4000),
          ])
        } catch (_) {}
        try {
          const { closeDb } = await import('./lib/accountDb.js')
          closeDb()
        } catch (_) {}
      })()
    }
    return drainPromise
  }

  if (server) {
    const forceExitTimer = setTimeout(async () => {
      await drainQueuesAndCloseSqlite()
      process.exit(0)
    }, 20000)
    if (forceExitTimer.unref) forceExitTimer.unref()

    server.close(async () => {
      clearTimeout(forceExitTimer)
      await drainQueuesAndCloseSqlite()
      console.log('🔒 Server đã dừng nhận kết nối và đóng SQLite an toàn. Tiến trình kết thúc.')
      process.exit(0)
    })
    if (typeof server.closeIdleConnections === 'function') {
      server.closeIdleConnections()
    }
  } else {
    await drainQueuesAndCloseSqlite()
    process.exit(0)
  }
}

if (process.env.NO_AUTO_LISTEN !== 'true') {
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))
}

export { app }


