/**
 * [SEASONAL MINI-PROJECT: TET-LUCKY] — Dịch vụ gửi Gmail 2 chiều độc lập 100% (Zero-DB, Zero-Coupling)
 *
 * - KHÔNG import bất kỳ module nào từ `server/lib/*` của website chính.
 * - KHÔNG ghi dữ liệu người trúng thưởng vào SQLite (`email_outbox`, `orders`, `accounts`), Supabase hay Google Sheet.
 * - Tự kiểm tra cú pháp & DNS MX, gửi qua GAS HTTPS Bridge (cổng 443) -> Resend HTTP API -> Gmail SMTP dự phòng.
 */

import crypto from 'node:crypto'
import dns from 'node:dns'
import { domainToASCII } from 'node:url'
import nodemailer from 'nodemailer'

let customTetEmailTransport = null
let cachedSmtpTransporter = null

const FONT_HEADING = "'Google Sans', Roboto, Arial, sans-serif"
const FONT_BODY = 'Roboto, Arial, sans-serif'
const RESERVED_TLDS = new Set(['test', 'example', 'invalid', 'localhost', 'local', 'internal'])
const RESERVED_DOMAINS = new Set(['example.com', 'example.net', 'example.org'])
const UNDELIVERABLE_MESSAGE =
  'Địa chỉ email này không thể nhận thư (tên miền không tồn tại hoặc không có máy chủ nhận mail). Cậu vui lòng kiểm tra lại chính tả email (ví dụ: tenban@gmail.com) nha!'

function isTetTestEnv(env = process.env, execArgv = process.execArgv) {
  const nodeEnv = String(env?.NODE_ENV || '').trim().toLowerCase()
  const hasTestContext = Boolean(String(env?.NODE_TEST_CONTEXT || '').trim())
  const hasTestArg =
    Array.isArray(execArgv) &&
    execArgv.some((arg) => arg === '--test' || String(arg).startsWith('--test-'))
  return nodeEnv === 'test' || hasTestContext || hasTestArg
}

function isRenderEnv(env = process.env) {
  return Boolean(
    String(env?.RENDER || '').trim() ||
      String(env?.RENDER_EXTERNAL_URL || '').trim() ||
      String(env?.RENDER_SERVICE_ID || '').trim()
  )
}

function isSmtpAllowed(env = process.env) {
  if (!isRenderEnv(env)) return true
  return String(env?.EMAIL_ALLOW_SMTP_ON_RENDER || '').trim().toLowerCase() === 'true'
}

function maskEmail(email) {
  const clean = String(email || '').trim()
  const at = clean.indexOf('@')
  if (at === -1) return '***'
  if (at <= 2) return '***' + clean.slice(at)
  return clean.slice(0, 2) + '***' + clean.slice(at)
}

function sanitizeSubject(rawSubject) {
  return String(rawSubject || '')
    .replace(/[\uD800-\uDFFF\uFFFD\uFE0E\uFE0F]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function sanitizeForGas(value) {
  if (typeof value !== 'string') return value
  return value.replace(/[\uD800-\uDFFF\uFFFD\uFE0E\uFE0F]/g, '')
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function formatVietnamTime(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date)
  } catch (_) {
    return date.toISOString()
  }
}

export function getTetAdminEmail(env = process.env) {
  const configured = String(
    env?.TET_CAMPAIGN_ADMIN_EMAIL || env?.OWNER_EMAIL || 'quannguyens403@gmail.com'
  ).trim()
  return configured || 'quannguyens403@gmail.com'
}

function getBrandMeta(env = process.env) {
  const shopPhone = String(env?.SHOP_PHONE || '0973 486 218').trim() || '0973 486 218'
  const siteUrl = String(env?.PUBLIC_SITE_URL || 'https://quannguyens.com')
    .trim()
    .replace(/\/+$/, '')
  return { shopPhone, siteUrl }
}

export function setTetEmailTransportForTests(transportFn) {
  if (isTetTestEnv()) {
    customTetEmailTransport = typeof transportFn === 'function' ? transportFn : null
  } else {
    console.warn('⚠️ [TET CAMPAIGN EMAIL] setTetEmailTransportForTests chỉ khả dụng trong môi trường test.')
  }
}

async function checkRecipientEmailMx(rawEmail) {
  const address = String(rawEmail || '').trim().toLowerCase()
  if (!address || address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    return { deliverable: false, reason: 'INVALID_FORMAT' }
  }

  const domainRaw = address.slice(address.lastIndexOf('@') + 1)
  const asciiDomain = domainToASCII(domainRaw)
  if (!asciiDomain || !asciiDomain.includes('.')) {
    return { deliverable: false, reason: 'INVALID_DOMAIN' }
  }

  const tld = asciiDomain.split('.').pop()
  if (RESERVED_TLDS.has(tld) || RESERVED_DOMAINS.has(asciiDomain)) {
    return { deliverable: false, reason: 'RESERVED_DOMAIN' }
  }

  if (isTetTestEnv()) {
    return { deliverable: true, skippedDns: true }
  }

  let timer
  try {
    const records = await Promise.race([
      dns.promises.resolveMx(asciiDomain),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error('DNS timeout'), { code: 'ETIMEOUT' })), 4000)
        if (typeof timer.unref === 'function') timer.unref()
      }),
    ])
    const usable = (records || []).filter(
      (r) => r && typeof r.exchange === 'string' && r.exchange.trim() !== '' && r.exchange.trim() !== '.'
    )
    if (usable.length > 0) return { deliverable: true }
    return { deliverable: false, reason: 'NULL_MX' }
  } catch (err) {
    if (err?.code === 'ENODATA' || err?.code === 'NO_DATA' || err?.code === 'ENOTFOUND' || err?.code === 'NXDOMAIN') {
      return { deliverable: false, reason: 'NO_MX_RECORD' }
    }
    // Lỗi DNS tạm thời -> fail-open để không chặn oan khách hàng
    return { deliverable: true, dnsUnavailable: true }
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function getStandaloneSmtpTransporter() {
  const user = String(process.env.GMAIL_USER || '').trim()
  const pass = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '')
  if (!user || !pass) return null

  if (!cachedSmtpTransporter) {
    cachedSmtpTransporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    })
  }
  return cachedSmtpTransporter
}

export async function sendTetGmailStandalone({ to, subject: rawSubject, html, text, replyTo, requestId: rawReqId }) {
  const cleanTo = String(to || '').trim()
  const subject = sanitizeSubject(rawSubject)
  const requestId = String(rawReqId || crypto.randomUUID())

  if (!cleanTo || !subject || (!html && !text)) {
    const err = new Error('Thiếu thông tin bắt buộc để gửi email xác nhận.')
    err.status = 400
    err.code = 'INVALID_EMAIL_PAYLOAD'
    throw err
  }

  const mxCheck = await checkRecipientEmailMx(cleanTo)
  if (!mxCheck.deliverable) {
    const err = new Error(UNDELIVERABLE_MESSAGE)
    err.status = 400
    err.code = 'UNDELIVERABLE_RECIPIENT'
    throw err
  }

  // 1. Khóa cứng mạng thật trong môi trường test
  if (isTetTestEnv()) {
    if (customTetEmailTransport) {
      const res = await customTetEmailTransport({
        to: cleanTo,
        subject,
        html,
        text,
        replyTo: replyTo || null,
        requestId,
      })
      return {
        ok: true,
        sandboxed: true,
        transport: res?.transport || 'tet_test_mock',
        messageId: res?.messageId || `tet_mock_${Date.now()}`,
        requestId,
      }
    }
    return {
      ok: true,
      sandboxed: true,
      transport: 'test_mock',
      messageId: `tet_mock_${Date.now()}`,
      requestId,
    }
  }

  const isProd = String(process.env.NODE_ENV || '').trim().toLowerCase() === 'production'
  const deliveryDisabled = String(process.env.EMAIL_DELIVERY_DISABLED || '').trim().toLowerCase() === 'true'
  const realSendFlag = String(process.env.EMAIL_REAL_SEND || '').trim().toLowerCase() === 'true'

  if (deliveryDisabled || (!isProd && !realSendFlag)) {
    console.warn(`⚠️ [TET CAMPAIGN SANDBOX] Giả lập gửi Gmail tới ${maskEmail(cleanTo)} (Subject: ${subject})`)
    return {
      ok: true,
      sandboxed: true,
      transport: deliveryDisabled ? 'disabled_mock' : 'sandbox',
      messageId: `tet_sandbox_${Date.now()}`,
      requestId,
    }
  }

  // 2. Gửi thật qua HTTPS Port 443 (GAS Bridge -> Resend) hoặc Gmail SMTP
  const gasUrl = String(
    process.env.GAS_EMAIL_WEBHOOK_URL ||
      process.env.GMAIL_APP_SCRIPT_URL ||
      process.env.GMAIL_BRIDGE_WEBHOOK_URL ||
      ''
  ).trim()
  const gasSecret = String(
    process.env.GAS_WEBHOOK_SECRET || process.env.GMAIL_BRIDGE_SECRET || ''
  ).trim()
  const resendApiKey = String(process.env.RESEND_API_KEY || '').trim()
  const resendFrom = String(process.env.RESEND_FROM_EMAIL || '').trim()
  const hasGas = Boolean(gasUrl && gasUrl.startsWith('https://') && gasSecret)
  const hasResend = Boolean(resendApiKey && resendFrom && (!isProd || !resendFrom.toLowerCase().includes('@resend.dev')))
  const hasSmtp = Boolean(
    String(process.env.GMAIL_USER || '').trim() &&
      String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '') &&
      isSmtpAllowed(process.env)
  )

  if (!hasGas && !hasResend && !hasSmtp) {
    const err = new Error('Hệ thống gửi Gmail đang bận hoặc chưa cấu hình kênh gửi. Cậu vui lòng thử lại sau ít phút nha!')
    err.status = 502
    err.code = 'EMAIL_NOT_CONFIGURED'
    throw err
  }

  const cleanReplyTo = replyTo ? String(replyTo).trim() : undefined
  const errors = []

  // Ưu tiên 1: Google Apps Script HTTPS Bridge (cổng 443)
  if (hasGas) {
    const timeoutMs = Number.parseInt(String(process.env.EMAIL_GAS_TIMEOUT_MS || '25000'), 10) || 25000
    try {
      const res = await fetch(gasUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Request-Id': requestId,
        },
        body: JSON.stringify({
          action: 'SEND_EMAIL',
          secret: gasSecret,
          requestId,
          to: cleanTo,
          subject,
          html: sanitizeForGas(html || text),
          text: text ? sanitizeForGas(text) : undefined,
          name: 'QuanNguyenS',
          fromName: 'QuanNguyenS',
          ...(cleanReplyTo ? { replyTo: cleanReplyTo } : {}),
          timestamp: Date.now(),
        }),
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (res.ok) {
        const data = await res.json().catch(() => ({}))
        if (data && (data.ok === true || data.success === true || data.status === 'success' || data.code === 'OK')) {
          console.log(`✅ [TET CAMPAIGN EMAIL:GAS] Đã gửi thành công tới ${maskEmail(cleanTo)}`)
          return { ok: true, transport: 'google_apps_script', messageId: data.messageId || `gas_${Date.now()}`, requestId }
        }
        errors.push(`GAS rejected: ${data?.error || data?.code || 'unknown'}`)
      } else {
        errors.push(`GAS HTTP ${res.status}`)
      }
    } catch (gasErr) {
      errors.push(`GAS exception: ${gasErr.message}`)
    }
  }

  // Ưu tiên 2: Resend HTTP API (cổng 443)
  if (hasResend) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': requestId,
        },
        body: JSON.stringify({
          from: resendFrom,
          to: [cleanTo],
          subject,
          html: html || text,
          text: text || undefined,
          ...(cleanReplyTo ? { reply_to: cleanReplyTo } : {}),
        }),
        signal: AbortSignal.timeout(15000),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data?.id) {
        console.log(`✅ [TET CAMPAIGN EMAIL:RESEND] Đã gửi thành công tới ${maskEmail(cleanTo)}`)
        return { ok: true, transport: 'resend', messageId: data.id, requestId }
      }
      errors.push(`Resend rejected: ${data?.message || res.status}`)
    } catch (resendErr) {
      errors.push(`Resend exception: ${resendErr.message}`)
    }
  }

  // Ưu tiên 3: Gmail SMTP (Local / VPS / Render trả phí)
  if (hasSmtp) {
    const transporter = getStandaloneSmtpTransporter()
    if (transporter) {
      try {
        const user = String(process.env.GMAIL_USER || 'quannguyens403@gmail.com').trim()
        const info = await transporter.sendMail({
          from: `"QuanNguyenS" <${user}>`,
          to: cleanTo,
          subject,
          html,
          text,
          ...(cleanReplyTo ? { replyTo: cleanReplyTo } : {}),
        })
        console.log(`✅ [TET CAMPAIGN EMAIL:SMTP] Đã gửi thành công tới ${maskEmail(cleanTo)}`)
        return { ok: true, transport: 'gmail_smtp', messageId: info.messageId || `smtp_${Date.now()}`, requestId }
      } catch (smtpErr) {
        errors.push(`SMTP exception: ${smtpErr.message}`)
      }
    }
  }

  console.error(`❌ [TET CAMPAIGN EMAIL FAILED] Không gửi được tới ${maskEmail(cleanTo)}: ${errors.join('; ')}`)
  const err = new Error('Không thể gửi email xác nhận lúc này. Cậu vui lòng thử bấm Xác nhận lại sau giây lát nha!')
  err.status = 502
  err.code = 'EMAIL_DELIVERY_FAILED'
  throw err
}

function wrapBrandEmailShell({ preheader, badge, headline, bodyHtml, ctaLabel, ctaUrl }) {
  const { shopPhone, siteUrl } = getBrandMeta()
  const safeSite = escapeHtml(siteUrl)
  const safeHotline = escapeHtml(shopPhone)

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(headline)}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF8F5;font-family:${FONT_BODY};color:#1A1614;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#FAF8F5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E8DFD5;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#631521 0%,#3B0A12 100%);padding:28px 24px;text-align:center;border-bottom:3px solid #D4AF37;">
              <div style="font-family:${FONT_HEADING};font-size:22px;font-weight:700;letter-spacing:3px;color:#FAF8F5;text-transform:uppercase;">QUANNGUYENS</div>
              <div style="font-family:${FONT_BODY};font-size:11px;letter-spacing:2px;color:#D4AF37;margin-top:4px;text-transform:uppercase;">Style To Be Lived In</div>
              ${badge ? `<div style="display:inline-block;margin-top:16px;padding:6px 14px;border-radius:999px;background-color:rgba(212,175,55,0.18);border:1px solid #D4AF37;color:#F4ECE1;font-size:12px;font-weight:700;letter-spacing:0.6px;">${escapeHtml(badge)}</div>` : ''}
              <h1 style="margin:14px 0 0 0;font-family:${FONT_HEADING};font-size:20px;line-height:1.35;color:#FFFFFF;font-weight:700;">${escapeHtml(headline)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px 24px 24px;font-family:${FONT_BODY};font-size:14px;line-height:1.65;color:#4A3F38;">
              ${bodyHtml}
              ${
                ctaLabel && ctaUrl
                  ? `<div style="text-align:center;margin-top:26px;">
                      <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:13px 28px;background-color:#631521;color:#FAF8F5;text-decoration:none;border-radius:10px;font-family:${FONT_HEADING};font-size:14px;font-weight:700;letter-spacing:0.4px;border:1px solid #D4AF37;">${escapeHtml(ctaLabel)}</a>
                    </div>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="background-color:#F5F0EB;padding:18px 24px;border-top:1px solid #E8DFD5;text-align:center;font-size:12px;color:#8C7E74;line-height:1.6;">
              <strong style="color:#631521;">QuanNguyenS</strong> · Hotline &amp; Zalo: ${safeHotline}<br />
              Website: <a href="${safeSite}" style="color:#631521;text-decoration:none;">quannguyens.com</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function buildInfoTable(rows) {
  const trs = rows
    .map(
      ([label, valueHtml]) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #EFE8DF;font-size:13px;color:#8C7E74;width:40%;vertical-align:top;">${escapeHtml(label)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #EFE8DF;font-size:13px;color:#1A1614;font-weight:600;vertical-align:top;">${valueHtml}</td>
      </tr>`
    )
    .join('')
  return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:14px 0;">${trs}</table>`
}

export function buildCustomerWin2Email({
  customerName,
  customerPhone,
  customerEmail,
  shippingAddress,
  selectedProduct,
  pickedNumbers,
  winningNumbers,
  claimRef,
  timestampVN,
}) {
  const { shopPhone, siteUrl } = getBrandMeta()
  const pickedStr = pickedNumbers.join(' - ')
  const winningStr = winningNumbers.join(' - ')
  const subject = `[QuanNguyenS] Chúc mừng ${customerName} trúng giải Đặc Biệt — Thử Vận May Đầu Xuân`

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Chào <strong style="color:#1A1614;">${escapeHtml(customerName)}</strong>,</p>
    <p style="margin:0 0 14px 0;">Khép lại 10 giây hồi hộp tại <strong>Trang Thử Vận May Đầu Xuân</strong> trên <strong>quannguyens.com</strong>, hai con số may mắn <strong style="color:#631521;">${escapeHtml(pickedStr)}</strong> cậu chọn đã trùng khớp hoàn toàn với kết quả quay thưởng (<strong>${escapeHtml(winningStr)}</strong>)!</p>
    <div style="background-color:#FAF8F5;border:1px solid #D4AF37;border-radius:12px;padding:16px 18px;margin:18px 0;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#B8860B;font-weight:700;margin-bottom:6px;">Phần thưởng của cậu</div>
      <div style="font-size:18px;font-weight:700;color:#631521;">01 bộ ${escapeHtml(selectedProduct)} (Miễn phí 100%)</div>
    </div>
    <p style="margin:0 0 8px 0;font-weight:700;color:#1A1614;">Thông tin nhận thưởng đã xác nhận:</p>
    ${buildInfoTable([
      ['Họ và tên', escapeHtml(customerName)],
      ['Số điện thoại', escapeHtml(customerPhone)],
      ['Email', escapeHtml(customerEmail)],
      ['Địa chỉ nhận hàng', escapeHtml(shippingAddress)],
      ['Sản phẩm đã chọn', `<span style="color:#631521;">${escapeHtml(selectedProduct)}</span>`],
      ['Mã tham chiếu', `#${escapeHtml(claimRef)} · ${escapeHtml(timestampVN)}`],
    ])}
    <p style="margin:16px 0 0 0;">Đội ngũ CSKH <strong>QuanNguyenS</strong> sẽ sớm liên hệ với cậu để xác nhận <strong>Size (S/M)</strong> phù hợp và gửi quà tận tay cậu. Nếu cần hỗ trợ thêm, cậu có thể phản hồi trực tiếp email này hoặc nhắn Zalo <strong>${escapeHtml(shopPhone)}</strong>.</p>
    <p style="margin:12px 0 0 0;">Chúc cậu một năm mới thật Rực Rỡ, Bình An và Trọn Vẹn cùng QuanNguyenS!</p>
  `

  const html = wrapBrandEmailShell({
    preheader: `Chúc mừng cậu trúng miễn phí 01 bộ ${selectedProduct} từ QuanNguyenS!`,
    badge: 'GIẢI ĐẶC BIỆT · TRÚNG 2 SỐ',
    headline: 'Chúc Mừng Cậu Đã Trúng Giải Đặc Biệt!',
    bodyHtml,
    ctaLabel: 'Khám phá BST tại quannguyens.com',
    ctaUrl: siteUrl,
  })

  const text = [
    `QUANNGUYENS - CHUC MUNG TRUNG GIAI DAC BIET (TRUNG 2 SO)`,
    `Chao ${customerName},`,
    `Hai con so ban chon (${pickedStr}) da trung khop hoan toan voi ket qua (${winningStr}).`,
    `Phan thuong: 01 bo ${selectedProduct} (Mien phi 100%).`,
    `Ho ten: ${customerName}`,
    `SDT: ${customerPhone}`,
    `Email: ${customerEmail}`,
    `Dia chi: ${shippingAddress}`,
    `Ma tham chieu: #${claimRef} (${timestampVN})`,
    `CSKH QuanNguyenS (${shopPhone}) se lien he xac nhan size va gui qua den ban som nhat.`,
  ].join('\n')

  return { subject, html, text }
}

export function buildAdminWin2Email({
  customerName,
  customerPhone,
  customerEmail,
  shippingAddress,
  selectedProduct,
  passcodeDisplay,
  pickedNumbers,
  winningNumbers,
  remainingCodes,
  claimRef,
  timestampVN,
}) {
  const phoneDigits = String(customerPhone || '').replace(/\D/g, '')
  const subject = `[TẾT VẬN MAY - TRÚNG 2 SỐ] ${customerName} (${customerPhone}) chọn ${selectedProduct}`

  const bodyHtml = `
    <div style="background-color:#FFF8E7;border-left:4px solid #D4AF37;padding:12px 14px;border-radius:6px;margin-bottom:16px;font-size:13px;color:#4A3F38;">
      <strong>Lưu ý vận hành:</strong> Thông tin người trúng thưởng <strong>KHÔNG lưu trên Database và KHÔNG lưu Google Sheet</strong>. Vui lòng xử lý và lưu trữ trực tiếp từ email này.
    </div>
    ${buildInfoTable([
      ['Hạng giải', '<span style="color:#631521;">TRÚNG 2/2 SỐ (Miễn phí 1 Set)</span>'],
      ['Sản phẩm khách chọn', `<strong style="color:#631521;font-size:15px;">${escapeHtml(selectedProduct)}</strong>`],
      ['Họ và tên', escapeHtml(customerName)],
      [
        'Số điện thoại',
        `${escapeHtml(customerPhone)} · <a href="https://zalo.me/${escapeHtml(phoneDigits)}" style="color:#631521;">Mở Zalo</a>`,
      ],
      ['Email khách', escapeHtml(customerEmail)],
      ['Địa chỉ nhận hàng', escapeHtml(shippingAddress)],
      ['Mật mã Card đã khóa', `${escapeHtml(passcodeDisplay)} (còn ${escapeHtml(String(remainingCodes))}/50 mã)`],
      ['Số chọn / Kết quả', `${escapeHtml(pickedNumbers.join(' - '))} / ${escapeHtml(winningNumbers.join(' - '))}`],
      ['Mã tham chiếu & Giờ', `#${escapeHtml(claimRef)} · ${escapeHtml(timestampVN)}`],
    ])}
    <p style="margin:14px 0 0 0;"><strong>Hành động cần làm:</strong> Liên hệ khách qua SĐT/Zalo <strong>${escapeHtml(customerPhone)}</strong> để chốt Size (S/M) của mẫu <strong>${escapeHtml(selectedProduct)}</strong> và lên đơn giao quà.</p>
  `

  const html = wrapBrandEmailShell({
    preheader: `Khách ${customerName} trúng 2 số chọn ${selectedProduct}`,
    badge: 'THÔNG BÁO ADMIN · TRÚNG 2 SỐ',
    headline: `Khách Trúng 2 Số: ${selectedProduct}`,
    bodyHtml,
  })

  const text = [
    `[ADMIN ALERT] KHACH TRUNG 2 SO - CHIEN DICH TET VAN MAY`,
    `Luu y: Khong luu DB / Google Sheet.`,
    `San pham chon: ${selectedProduct}`,
    `Ho ten: ${customerName}`,
    `SDT: ${customerPhone} (https://zalo.me/${phoneDigits})`,
    `Email: ${customerEmail}`,
    `Dia chi: ${shippingAddress}`,
    `Mat ma Card (da khoa): ${passcodeDisplay} (Con ${remainingCodes}/50 ma)`,
    `So chon / Ket qua: ${pickedNumbers.join('-')} / ${winningNumbers.join('-')}`,
    `Ref: #${claimRef} | ${timestampVN}`,
  ].join('\n')

  return { subject, html, text }
}

export function buildCustomerWin1Email({
  customerName,
  customerPhone,
  customerEmail,
  voucherCode,
  matchedNumber,
  pickedNumbers,
  winningNumbers,
  claimRef,
  timestampVN,
}) {
  const { shopPhone, siteUrl } = getBrandMeta()
  const subject = `[QuanNguyenS] Chúc mừng ${customerName} nhận Lộc 100K & Voucher 10% — Thử Vận May Đầu Xuân`

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Chào <strong style="color:#1A1614;">${escapeHtml(customerName)}</strong>,</p>
    <p style="margin:0 0 14px 0;">Chúc mừng cậu đã may mắn đoán trúng con số <strong style="color:#631521;">${escapeHtml(String(matchedNumber))}</strong> (Số cậu chọn: ${escapeHtml(pickedNumbers.join(' - '))} · Kết quả quay thưởng: ${escapeHtml(winningNumbers.join(' - '))}) tại chương trình <strong>Thử Vận May Đầu Xuân</strong> của <strong>QuanNguyenS</strong>!</p>
    <div style="background-color:#FAF8F5;border:1px solid #D4AF37;border-radius:12px;padding:18px;margin:18px 0;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#B8860B;font-weight:700;margin-bottom:8px;">Phần thưởng dành riêng cho cậu</div>
      <div style="font-size:16px;font-weight:700;color:#631521;margin-bottom:10px;">1. Lộc Xuân trị giá 100.000đ</div>
      <div style="font-size:15px;font-weight:700;color:#1A1614;margin-bottom:8px;">2. Voucher giảm 10% (Chỉ áp dụng cho website quannguyens.com)</div>
      <div style="display:inline-block;padding:10px 18px;background-color:#631521;color:#FAF8F5;border-radius:8px;font-family:monospace;font-size:18px;font-weight:700;letter-spacing:1.5px;border:1px dashed #D4AF37;">${escapeHtml(voucherCode)}</div>
      <div style="font-size:12px;color:#8C7E74;margin-top:8px;">Mã ưu đãi giảm 10% khi mua sắm trực tiếp trên <strong>quannguyens.com</strong> (shop sẽ hỗ trợ gửi &amp; kích hoạt chi tiết cùng phần thưởng 100k qua Zalo cho cậu).</div>
    </div>
    ${buildInfoTable([
      ['Họ và tên', escapeHtml(customerName)],
      ['Số điện thoại (Zalo)', escapeHtml(customerPhone)],
      ['Email', escapeHtml(customerEmail)],
      ['Mã tham chiếu', `#${escapeHtml(claimRef)} · ${escapeHtml(timestampVN)}`],
    ])}
    <div style="background-color:#FFF8E7;border-left:4px solid #D4AF37;padding:12px 14px;border-radius:6px;margin-top:16px;font-size:13px;color:#4A3F38;">
      <strong>Lưu ý:</strong> Shop sẽ liên hệ trực tiếp với bạn qua zalo, vui lòng kiểm tra tin nhắn giúp shop nha (Zalo QuanNguyenS: <strong>${escapeHtml(shopPhone)}</strong>).
    </div>
  `

  const html = wrapBrandEmailShell({
    preheader: `Chúc mừng cậu nhận 100K + Voucher giảm 10% (${voucherCode}) trên quannguyens.com!`,
    badge: 'LỘC XUÂN · TRÚNG 1 SỐ',
    headline: 'Chúc Mừng Cậu Nhận 100K & Voucher 10%!',
    bodyHtml,
    ctaLabel: 'Ghé thăm website quannguyens.com',
    ctaUrl: siteUrl,
  })

  const text = [
    `QUANNGUYENS - CHUC MUNG TRUNG 1 SO (100K + VOUCHER GIAM 10%)`,
    `Chao ${customerName},`,
    `Ban da doan trung con so ${matchedNumber} (So chon: ${pickedNumbers.join('-')} | Ket qua: ${winningNumbers.join('-')}).`,
    `Phan thuong:`,
    `1. Nhan ngay 100.000d`,
    `2. Voucher giam 10% (chi ap dung cho website quannguyens.com): ${voucherCode}`,
    `Ho ten: ${customerName}`,
    `SDT: ${customerPhone}`,
    `Email: ${customerEmail}`,
    `Luu y: Shop se lien he truc tiep voi ban qua zalo, vui long kiem tra tin nhan giup shop nha (Zalo shop: ${shopPhone}).`,
    `Ma tham chieu: #${claimRef} (${timestampVN})`,
  ].join('\n')

  return { subject, html, text }
}

export function buildAdminWin1Email({
  customerName,
  customerPhone,
  customerEmail,
  voucherCode,
  passcodeDisplay,
  matchedNumber,
  pickedNumbers,
  winningNumbers,
  remainingCodes,
  claimRef,
  timestampVN,
}) {
  const phoneDigits = String(customerPhone || '').replace(/\D/g, '')
  const subject = `[TẾT VẬN MAY - TRÚNG 1 SỐ] ${customerName} (${customerPhone}) — 100K + Voucher 10%`

  const bodyHtml = `
    <div style="background-color:#FFF8E7;border-left:4px solid #D4AF37;padding:12px 14px;border-radius:6px;margin-bottom:16px;font-size:13px;color:#4A3F38;">
      <strong>Lưu ý vận hành:</strong> Thông tin người trúng thưởng <strong>KHÔNG lưu trên Database và KHÔNG lưu Google Sheet</strong>. Vui lòng liên hệ khách qua Zalo trực tiếp từ email này.
    </div>
    ${buildInfoTable([
      ['Hạng giải', '<span style="color:#631521;">TRÚNG 1 SỐ (100k + Voucher giảm 10% web)</span>'],
      ['Họ và tên', escapeHtml(customerName)],
      [
        'Số điện thoại (Zalo)',
        `<strong>${escapeHtml(customerPhone)}</strong> · <a href="https://zalo.me/${escapeHtml(phoneDigits)}" style="color:#631521;">Mở Zalo ngay</a>`,
      ],
      ['Email khách', escapeHtml(customerEmail)],
      ['Mã Voucher 10% tham chiếu (Website)', `<code>${escapeHtml(voucherCode)}</code>`],
      ['Mật mã Card đã khóa', `${escapeHtml(passcodeDisplay)} (còn ${escapeHtml(String(remainingCodes))}/50 mã)`],
      [
        'Số chọn / Kết quả',
        `${escapeHtml(pickedNumbers.join(' - '))} / ${escapeHtml(winningNumbers.join(' - '))} (Trùng số ${escapeHtml(String(matchedNumber))})`,
      ],
      ['Mã tham chiếu & Giờ', `#${escapeHtml(claimRef)} · ${escapeHtml(timestampVN)}`],
    ])}
    <p style="margin:14px 0 0 0;"><strong>Hành động cần làm:</strong> Nhắn tin Zalo số <strong>${escapeHtml(customerPhone)}</strong> để trao thưởng 100k và gửi/hỗ trợ áp dụng ưu đãi giảm 10% khi mua hàng trên website <strong>quannguyens.com</strong>.</p>
  `

  const html = wrapBrandEmailShell({
    preheader: `Khách ${customerName} (${customerPhone}) trúng 1 số - 100k + Voucher 10%`,
    badge: 'THÔNG BÁO ADMIN · TRÚNG 1 SỐ',
    headline: 'Khách Trúng 1 Số: Liên Hệ Zalo Trao 100K',
    bodyHtml,
  })

  const text = [
    `[ADMIN ALERT] KHACH TRUNG 1 SO - CHIEN DICH TET VAN MAY`,
    `Luu y: Khong luu DB / Google Sheet.`,
    `Giai thuong: 100.000d + Voucher giam 10% tren web (${voucherCode})`,
    `Ho ten: ${customerName}`,
    `SDT (Zalo): ${customerPhone} (https://zalo.me/${phoneDigits})`,
    `Email: ${customerEmail}`,
    `Mat ma Card (da khoa): ${passcodeDisplay} (Con ${remainingCodes}/50 ma)`,
    `So chon / Ket qua: ${pickedNumbers.join('-')} / ${winningNumbers.join('-')} (Trung so ${matchedNumber})`,
    `Ref: #${claimRef} | ${timestampVN}`,
  ].join('\n')

  return { subject, html, text }
}

export async function sendTetWinnerEmails({
  tier,
  customerName,
  customerPhone,
  customerEmail,
  shippingAddress = '',
  selectedProduct = '',
  voucherCode = '',
  passcodeDisplay,
  pickedNumbers,
  winningNumbers,
  matchedNumbers,
  remainingCodes,
  claimId,
}) {
  const adminEmail = getTetAdminEmail()
  const timestampVN = formatVietnamTime(new Date())
  const claimRef = String(claimId || crypto.randomUUID()).replace(/-/g, '').slice(0, 8).toUpperCase()

  let customerMail
  let adminMail

  if (tier === 'WIN_2') {
    customerMail = buildCustomerWin2Email({
      customerName,
      customerPhone,
      customerEmail,
      shippingAddress,
      selectedProduct,
      pickedNumbers,
      winningNumbers,
      claimRef,
      timestampVN,
    })
    adminMail = buildAdminWin2Email({
      customerName,
      customerPhone,
      customerEmail,
      shippingAddress,
      selectedProduct,
      passcodeDisplay,
      pickedNumbers,
      winningNumbers,
      remainingCodes,
      claimRef,
      timestampVN,
    })
  } else {
    const matchedNumber = matchedNumbers[0]
    customerMail = buildCustomerWin1Email({
      customerName,
      customerPhone,
      customerEmail,
      voucherCode,
      matchedNumber,
      pickedNumbers,
      winningNumbers,
      claimRef,
      timestampVN,
    })
    adminMail = buildAdminWin1Email({
      customerName,
      customerPhone,
      customerEmail,
      voucherCode,
      passcodeDisplay,
      matchedNumber,
      pickedNumbers,
      winningNumbers,
      remainingCodes,
      claimRef,
      timestampVN,
    })
  }

  const [customerResult, adminResult] = await Promise.all([
    sendTetGmailStandalone({
      to: customerEmail,
      subject: customerMail.subject,
      html: customerMail.html,
      text: customerMail.text,
      replyTo: adminEmail,
      requestId: `tet_cust_${claimRef}`,
    }),
    sendTetGmailStandalone({
      to: adminEmail,
      subject: adminMail.subject,
      html: adminMail.html,
      text: adminMail.text,
      replyTo: customerEmail,
      requestId: `tet_adm_${claimRef}`,
    }),
  ])

  return {
    ok: true,
    claimRef,
    customerResult,
    adminResult,
  }
}

export default {
  escapeHtml,
  getTetAdminEmail,
  setTetEmailTransportForTests,
  sendTetGmailStandalone,
  sendTetWinnerEmails,
  buildCustomerWin2Email,
  buildAdminWin2Email,
  buildCustomerWin1Email,
  buildAdminWin1Email,
}
