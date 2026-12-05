/**
 * Feedback & Complaints Module:
 * Quản lý tiếp nhận đóng góp ý kiến, phàn nàn và yêu cầu đặc biệt của khách hàng.
 * Lưu trữ dữ liệu an toàn vào SQLite bảng `customer_feedbacks`,
 * Tự động gửi email thông báo tới chủ shop và Telegram Bot (nếu cấu hình).
 */

import crypto from 'crypto'
import { getDb, mirrorExtendedRow } from '../accountDb.js'
import { getTransporter } from '../emailConfig.js'
import { escapeHtml } from '../emailAccount.js'
import { sendTelegramOwnerNotification } from '../loyalty/otpProviders/telegramProvider.js'
import { scrubPII } from './scrubPII.js'
import { isValidVnPhone } from './handoff.js'

let initializedDbRef = null

// Khởi tạo bảng customer_feedbacks (Idempotent Migration, lazy theo kết nối DB)
export function initFeedbackSchema() {
  try {
    const database = getDb()
    if (initializedDbRef === database) return
    database.exec(`
      CREATE TABLE IF NOT EXISTS customer_feedbacks (
        id TEXT PRIMARY KEY,
        feedback_type TEXT NOT NULL,
        customer_name TEXT,
        phone TEXT NOT NULL,
        email TEXT,
        order_id TEXT,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        notified_email INTEGER NOT NULL DEFAULT 0,
        notified_telegram INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_customer_feedbacks_created ON customer_feedbacks(created_at);
      CREATE INDEX IF NOT EXISTS idx_customer_feedbacks_phone ON customer_feedbacks(phone);
    `)
    initializedDbRef = database
  } catch (err) {
    console.warn('⚠️ [FEEDBACK SCHEMA INIT WARNING]:', err.message)
  }
}

const FEEDBACK_TYPE_LABELS = {
  suggestion: 'Đóng góp ý kiến cải tiến',
  complaint: 'Phàn nàn / Khiếu nại dịch vụ & đơn hàng',
  request: 'Yêu cầu / Nguyện vọng đặc biệt',
  other: 'Ý kiến khác',
}

/**
 * Gửi email thông báo ý kiến khách hàng tới ban quản trị / chủ shop
 */
async function notifyOwnerByEmail({ id, feedbackType, customerName, phone, email, orderId, content, createdAt }) {
  try {
    const transporter = getTransporter()
    const ownerEmail = process.env.OWNER_EMAIL || 'quannguyens403@gmail.com'
    const typeLabel = FEEDBACK_TYPE_LABELS[feedbackType] || FEEDBACK_TYPE_LABELS.other

    let subjectPrefix = '[Ý KIẾN KHÁCH HÀNG]'
    if (feedbackType === 'complaint') subjectPrefix = '[PHÀN NÀN - KHIẾU NẠI]'
    else if (feedbackType === 'request') subjectPrefix = '[YÊU CẦU ĐẶC BIỆT]'

    const contactSummary = phone || email || 'Ẩn danh'
    const subject = `${subjectPrefix} ${customerName || 'Khách hàng'} — ${contactSummary} (${id})`
    const safeName = escapeHtml(customerName || 'Khách ẩn danh')
    const safePhone = escapeHtml(phone || '')
    const safeEmail = escapeHtml(email || '')
    const safeOrderId = escapeHtml(orderId || '')
    const safeContent = escapeHtml(content || '')
    const safeZaloPhone = escapeHtml(String(phone || '').replace(/\s+/g, '').replace(/^\+84/, '0'))

    const html = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="UTF-8"><title>Ý kiến đóng góp & Phàn nàn từ khách hàng</title></head>
    <body style="font-family: Roboto, Arial, sans-serif; background: #FAF8F5; margin: 0; padding: 20px; color: #2C201A;">
      <div style="max-width: 580px; margin: 0 auto; background: #ffffff; border: 1px solid #E8DFD5; border-radius: 4px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.06);">
        <div style="background: ${feedbackType === 'complaint' ? '#8C1D2F' : '#631521'}; padding: 18px 24px; color: #FAF8F5;">
          <h2 style="font-family: 'Google Sans', Roboto, Arial, sans-serif; margin: 0; font-size: 18px; font-weight: bold; letter-spacing: 0.5px;">${escapeHtml(typeLabel.toUpperCase())}</h2>
          <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.85;">Mã tham chiếu: ${escapeHtml(id)} · Thời gian: ${new Date(createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>
        </div>
        <div style="padding: 24px;">
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px;">
            <tr>
              <td style="padding: 8px 0; color: #8C7E74; width: 140px; font-weight: bold;">HỌ VÀ TÊN:</td>
              <td style="padding: 8px 0; font-weight: bold; color: #631521;">${safeName}</td>
            </tr>
            ${safePhone ? `<tr>
              <td style="padding: 8px 0; color: #8C7E74; font-weight: bold;">SỐ ĐIỆN THOẠI:</td>
              <td style="padding: 8px 0; font-weight: bold;"><a href="tel:${safePhone}" style="color: #631521; text-decoration: none;">${safePhone}</a></td>
            </tr>` : ''}
            ${safeEmail ? `
            <tr>
              <td style="padding: 8px 0; color: #8C7E74; font-weight: bold;">EMAIL:</td>
              <td style="padding: 8px 0;">${safeEmail}</td>
            </tr>` : ''}
            ${safeOrderId ? `
            <tr>
              <td style="padding: 8px 0; color: #8C7E74; font-weight: bold;">MÃ ĐƠN HÀNG:</td>
              <td style="padding: 8px 0; font-weight: bold; color: #D4AF37;">${safeOrderId}</td>
            </tr>` : ''}
            <tr>
              <td style="padding: 8px 0; color: #8C7E74; font-weight: bold;">PHÂN LOẠI:</td>
              <td style="padding: 8px 0; font-weight: 600;">${escapeHtml(typeLabel)}</td>
            </tr>
          </table>

          <div style="background: #FAF5F0; border-left: 4px solid #D4AF37; padding: 14px 18px; margin-bottom: 24px; font-size: 14px; line-height: 1.6;">
            <b style="color: #631521;">Nội dung khách hàng chia sẻ:</b><br/>
            <div style="margin-top: 6px; white-space: pre-wrap; color: #2C201A;">${safeContent}</div>
          </div>

          ${safePhone ? `<div style="text-align: center; margin-top: 24px;">
            <a href="tel:${safePhone}" style="display: inline-block; background: #631521; color: #ffffff; padding: 10px 22px; text-decoration: none; font-weight: bold; border-radius: 2px; font-size: 13px;">GỌI NGAY CHO KHÁCH</a>
            <a href="https://zalo.me/${safeZaloPhone}" style="display: inline-block; background: #0068FF; color: #ffffff; padding: 10px 22px; text-decoration: none; font-weight: bold; border-radius: 2px; font-size: 13px; margin-left: 8px;">NHẮN TIN ZALO</a>
          </div>` : ''}
        </div>
      </div>
    </body>
    </html>
    `

    await transporter.sendMail({
      from: `"QNS Chat" <${process.env.GMAIL_USER}>`,
      to: ownerEmail,
      subject,
      html,
    })

    return true
  } catch (err) {
    console.warn('⚠️ [FEEDBACK EMAIL ERROR]:', err.message)
    return false
  }
}

/**
 * Gửi thông báo tới Telegram Bot chủ shop (nếu có cấu hình)
 */
async function notifyOwnerByTelegram({ feedbackType, customerName, phone, orderId, content }) {
  try {
    const typeLabel = FEEDBACK_TYPE_LABELS[feedbackType] || FEEDBACK_TYPE_LABELS.other
    const text =
      `📬 <b>THÔNG BÁO Ý KIẾN KHÁCH HÀNG (QNS CHAT)</b>\n\n` +
      `📌 <b>Phân loại:</b> ${escapeHtml(typeLabel)}\n` +
      `👤 <b>Khách hàng:</b> ${escapeHtml(customerName || 'Chưa cung cấp')}\n` +
      `📞 <b>Số điện thoại:</b> <code>${escapeHtml(phone)}</code>\n` +
      (orderId ? `📦 <b>Đơn hàng:</b> <code>${escapeHtml(orderId)}</code>\n` : '') +
      `\n💬 <b>Nội dung:</b>\n${escapeHtml(String(content || '').slice(0, 500))}`

    const res = await sendTelegramOwnerNotification({
      text,
      parseMode: 'HTML',
    })
    return Boolean(res.ok)
  } catch (err) {
    console.warn('⚠️ [FEEDBACK TELEGRAM WARNING]:', err.message)
    return false
  }
}

/**
 * Phản chiếu 1 dòng customer_feedbacks lên Supabase (opt-in SUPABASE_MIRROR_EXTENDED=true). Không bao giờ throw.
 */
function mirrorFeedbackRow(row) {
  try {
    if (!row || !row.id) return
    mirrorExtendedRow({
      table: 'customer_feedbacks',
      key: row.id,
      onConflict: 'id',
      row: {
        id: row.id,
        feedback_type: row.feedback_type,
        customer_name: row.customer_name || '',
        phone: row.phone || '',
        email: row.email || '',
        order_id: row.order_id || '',
        content: row.content,
        created_at: row.created_at,
        status: row.status || 'pending',
        notified_email: Number(row.notified_email) || 0,
        notified_telegram: Number(row.notified_telegram) || 0,
      },
    })
  } catch { }
}

/**
 * Tiếp nhận và xử lý Ý kiến đóng góp / Phàn nàn / Yêu cầu
 * @param {Object} data
 * @param {string} data.feedbackType - 'suggestion' | 'complaint' | 'request' | 'other'
 * @param {string} data.name - Tên khách
 * @param {string} data.phone - SĐT khách
 * @param {string} [data.email] - Email khách (tùy chọn)
 * @param {string} [data.orderId] - Mã đơn hàng (tùy chọn)
 * @param {string} data.content - Nội dung ý kiến
 */
export async function createFeedbackSubmission({
  feedbackType = 'suggestion',
  name = '',
  phone = '',
  email = '',
  orderId = '',
  content = '',
}) {
  const validTypes = ['suggestion', 'complaint', 'request', 'other']
  const cleanType = validTypes.includes(feedbackType) ? feedbackType : 'suggestion'

  const cleanPhoneRaw = String(phone || '').trim().replace(/[\s.-]/g, '')
  const cleanEmail = String(email || '').trim().slice(0, 100)
  const cleanOrderId = String(orderId || '').trim().slice(0, 50)
  const needsContact = cleanType === 'complaint' || cleanType === 'request' || Boolean(cleanOrderId)

  const hasValidPhone = cleanPhoneRaw ? isValidVnPhone(cleanPhoneRaw) : false
  const hasValidEmail = cleanEmail ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) : false

  if (cleanPhoneRaw && !hasValidPhone) {
    return {
      success: false,
      error: 'Số điện thoại không hợp lệ. Vui lòng nhập số điện thoại Việt Nam gồm 10 chữ số (ví dụ: 0973 486 218).',
    }
  }
  if (cleanEmail && !hasValidEmail) {
    return {
      success: false,
      error: 'Email không hợp lệ. Vui lòng kiểm tra lại địa chỉ email.',
    }
  }
  if (needsContact && !hasValidPhone && !hasValidEmail) {
    return {
      success: false,
      error: 'Vui lòng để lại Số điện thoại hoặc Email để shop có thể liên hệ phản hồi và xử lý yêu cầu của quý khách.',
    }
  }

  const cleanContent = (content || '').trim()
  if (cleanContent.length < 5) {
    return {
      success: false,
      error: 'Vui lòng nhập nội dung chi tiết (tối thiểu 5 ký tự) để chúng em có thể thấu hiểu và giải quyết thấu đáo nhất ạ.',
    }
  }

  const cleanPhone = hasValidPhone ? cleanPhoneRaw : ''
  const cleanName = (name || '').trim().slice(0, 80)
  const safeContent = cleanContent.slice(0, 2000)

  const id = `FB-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
  const now = new Date().toISOString()

  initFeedbackSchema()
  const database = getDb()

  // Lưu vào SQLite
  database.prepare(`
    INSERT INTO customer_feedbacks (id, feedback_type, customer_name, phone, email, order_id, content, created_at, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `).run(id, cleanType, cleanName, cleanPhone, cleanEmail, cleanOrderId, safeContent, now)

  // Phản chiếu lên Supabase (không chặn, không throw)
  mirrorFeedbackRow({
    id,
    feedback_type: cleanType,
    customer_name: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    order_id: cleanOrderId,
    content: safeContent,
    created_at: now,
    status: 'pending',
    notified_email: 0,
    notified_telegram: 0,
  })

  // Gửi thông báo email và telegram ở chế độ nền (không chặn phản hồi cho khách)
  try {
    Promise.allSettled([
      notifyOwnerByEmail({
        id,
        feedbackType: cleanType,
        customerName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        orderId: cleanOrderId,
        content: safeContent,
        createdAt: now,
      }),
      notifyOwnerByTelegram({
        feedbackType: cleanType,
        customerName: cleanName,
        phone: cleanPhone || cleanEmail || 'Ẩn danh',
        orderId: cleanOrderId,
        content: safeContent,
      }),
    ])
      .then(([emailRes, telegramRes]) => {
        const emailSent = emailRes.status === 'fulfilled' && emailRes.value === true
        const telegramSent = telegramRes.status === 'fulfilled' && telegramRes.value === true
        try {
          database.prepare(`
            UPDATE customer_feedbacks
            SET notified_email = ?, notified_telegram = ?
            WHERE id = ?
          `).run(emailSent ? 1 : 0, telegramSent ? 1 : 0, id)
          mirrorFeedbackRow(
            database.prepare('SELECT * FROM customer_feedbacks WHERE id = ?').get(id)
          )
        } catch { }
      })
      .catch(() => { })
  } catch { }

  let responseMessage = `QuanNguyenS đã lưu ý kiến đóng góp của quý khách (Mã tham chiếu: ${id}). Xin chân thành cảm ơn!`
  if (cleanType === 'complaint') {
    responseMessage = `QuanNguyenS chân thành cáo lỗi vì trải nghiệm chưa trọn vẹn của quý khách. Ban Quản Trị đã ghi nhận khiếu nại (Mã: ${id}) và sẽ liên hệ xử lý trong vòng 24 giờ làm việc ạ!`
  } else if (cleanType === 'request') {
    responseMessage = `QuanNguyenS đã ghi nhận yêu cầu đặc biệt của quý khách (Mã: ${id}). Đội ngũ tư vấn sẽ liên hệ lại sớm nhất ạ!`
  }

  return {
    success: true,
    feedbackId: id,
    createdAt: now,
    message: responseMessage,
  }
}

/**
 * Lấy danh sách góp ý & khiếu nại cho Admin
 */
export function listFeedbackSubmissions({ status = 'ALL', type = 'ALL', search = '', limit = 100 } = {}) {
  initFeedbackSchema()
  const database = getDb()

  const where = []
  const params = []

  if (status && status !== 'ALL') {
    where.push('status = ?')
    params.push(status)
  }
  if (type && type !== 'ALL') {
    where.push('feedback_type = ?')
    params.push(type)
  }
  if (search && search.trim()) {
    const q = `%${search.trim()}%`
    where.push('(id LIKE ? OR customer_name LIKE ? OR phone LIKE ? OR email LIKE ? OR order_id LIKE ? OR content LIKE ?)')
    params.push(q, q, q, q, q, q)
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100))

  const rows = database
    .prepare(
      `SELECT id, feedback_type, customer_name, phone, email, order_id, content, created_at, status, notified_email, notified_telegram
       FROM customer_feedbacks
       ${whereSql}
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(...params, safeLimit)

  const countsRows = database
    .prepare('SELECT status, COUNT(*) as cnt FROM customer_feedbacks GROUP BY status')
    .all()
  const counts = { total: 0, pending: 0, reviewed: 0, resolved: 0 }
  for (const r of countsRows) {
    const c = Number(r.cnt) || 0
    counts.total += c
    if (r.status in counts) counts[r.status] = c
  }

  return { feedbacks: rows, counts }
}

/**
 * Cập nhật trạng thái xử lý góp ý từ Admin
 */
export function updateFeedbackStatus(id, { status } = {}) {
  initFeedbackSchema()
  const validStatuses = ['pending', 'reviewed', 'resolved']
  if (!validStatuses.includes(status)) {
    return { success: false, error: 'Trạng thái không hợp lệ' }
  }
  const database = getDb()
  const info = database
    .prepare('UPDATE customer_feedbacks SET status = ? WHERE id = ?')
    .run(status, String(id || '').trim())
  if (!info.changes) {
    return { success: false, error: 'Không tìm thấy góp ý này' }
  }
  try {
    mirrorFeedbackRow(database.prepare('SELECT * FROM customer_feedbacks WHERE id = ?').get(String(id || '').trim()))
  } catch { }
  return { success: true, id, status }
}

