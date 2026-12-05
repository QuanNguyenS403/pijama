// server/lib/ownerAlertService.js
// Cảnh báo sự cố nghiêm trọng cho chủ shop (với cooldown chống spam & che bí mật)

import { isAutomatedTestEnvironment, isNodeTestRunner } from './emailRecipientGuard.js'

const ALERT_COOLDOWNS_MS = 15 * 60 * 1000 // 15 phút giữa các cảnh báo cùng loại
const EMAIL_ALERT_COOLDOWN_MS = 60 * 60 * 1000 // 60 phút giữa các email cảnh báo (tránh cạn quota Gmail 100/24h)
const MAX_TRACKED_ALERT_KEYS = 100

const lastAlertByKey = new Map()
const lastEmailAlertByKey = new Map()

function redactAlertText(text) {
  return String(text || '')
    .replace(/\/bot[0-9]{6,}:[A-Za-z0-9_-]+/g, '/bot[REDACTED]')
    .replace(/([?&](?:[a-z0-9_]*_)?(?:key|apikey|token|secret)=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .slice(0, 1200)
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function pruneMapIfNeeded(map) {
  if (map.size <= MAX_TRACKED_ALERT_KEYS) return
  const oldestKey = map.keys().next().value
  if (oldestKey !== undefined) map.delete(oldestKey)
}

/**
 * Gửi cảnh báo sự cố vận hành cho chủ shop (Telegram + Email tùy chọn), có cooldown chống spam.
 */
export async function notifyOwnerCriticalIssue({
  key = 'general',
  title = 'Cảnh báo hệ thống QuanNguyenS',
  message = '',
  severity = 'HIGH',
  cooldownMs = ALERT_COOLDOWNS_MS,
} = {}) {
  if (isNodeTestRunner() || isAutomatedTestEnvironment()) {
    return { sent: false, skipped: 'test_env' }
  }

  const now = Date.now()
  const alertKey = String(key || 'general').trim() || 'general'
  const lastAt = lastAlertByKey.get(alertKey) || 0
  if (now - lastAt < cooldownMs) {
    return { sent: false, skipped: 'cooldown' }
  }

  lastAlertByKey.set(alertKey, now)
  pruneMapIfNeeded(lastAlertByKey)

  const cleanTitle = redactAlertText(title)
  const cleanMsg = redactAlertText(message)
  const results = { telegram: false, email: false }

  const telegramEnabled = String(process.env.OWNER_ALERT_TELEGRAM_ENABLED || 'true').trim().toLowerCase() !== 'false'
  const botToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim()
  const ownerChatId = String(process.env.TELEGRAM_OWNER_CHAT_ID || '').trim()

  if (telegramEnabled && botToken && ownerChatId) {
    try {
      const payloadText = [
        `🚨 [${severity}] ${cleanTitle}`,
        cleanMsg,
        `⏱ ${new Date(now).toISOString()}`,
      ]
        .filter(Boolean)
        .join('\n')
      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: ownerChatId,
          text: payloadText.slice(0, 3800),
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(5000),
      })
      results.telegram = Boolean(res && res.ok)
    } catch {
      results.telegram = false
    }
  }

  const emailEnabled = String(process.env.OWNER_ALERT_EMAIL_ENABLED || 'false').trim().toLowerCase() === 'true'
  const ownerEmail = String(process.env.OWNER_EMAIL || process.env.GMAIL_USER || '').trim()
  const lastEmailAt = lastEmailAlertByKey.get(alertKey) || 0

  if (emailEnabled && ownerEmail && now - lastEmailAt >= EMAIL_ALERT_COOLDOWN_MS) {
    lastEmailAlertByKey.set(alertKey, now)
    pruneMapIfNeeded(lastEmailAlertByKey)
    try {
      const { sendEmailViaHttps } = await import('./httpsEmailService.js')
      const mailRes = await sendEmailViaHttps({
        to: ownerEmail,
        subject: `[QuanNguyenS Alert] ${cleanTitle}`.slice(0, 140),
        text: `${cleanTitle}\n\n${cleanMsg}\n\nThời gian: ${new Date(now).toISOString()}`,
        html: `<p><strong>[${escapeHtml(severity)}] ${escapeHtml(cleanTitle)}</strong></p><pre style="white-space:pre-wrap;font-family:monospace">${escapeHtml(cleanMsg)}</pre><p>Thời gian: ${new Date(now).toISOString()}</p>`,
      })
      results.email = Boolean(mailRes?.success)
    } catch {
      results.email = false
    }
  }

  return { sent: results.telegram || results.email, ...results }
}
