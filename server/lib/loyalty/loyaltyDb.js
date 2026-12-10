// server/lib/loyalty/loyaltyDb.js
import crypto from 'crypto'
import { getDb, mirrorExtendedRow } from '../accountDb.js'
import { getSupabase, isSupabaseConfigured } from '../supabaseClient.js'
import { isAutomatedTestEnvironment, isNodeTestRunner } from '../emailRecipientGuard.js'
import { normalizeVietnamesePhone } from '../smsService.js'
import { LOYALTY_TIERS, TIER_ORDER } from './loyaltyConfig.js'
import { enqueueSupabaseWrite } from '../supabaseSync.js'

export function isExtendedSupabaseMirrorEnabled() {
  return String(process.env.SUPABASE_MIRROR_EXTENDED || '').trim().toLowerCase() === 'true'
}

export async function syncLoyaltyMemberToSupabase(member) {
  if (!member || !member.id || !member.phone) return { ok: false, error: 'missing_member' }
  if (isNodeTestRunner() || isAutomatedTestEnvironment()) return { ok: true, skipped: true }
  if (!isSupabaseConfigured()) return { ok: true, skipped: true }
  const client = getSupabase()
  if (!client) return { ok: false, error: 'no_supabase_client' }
  try {
    const metaJson = JSON.stringify({
      tier: member.tier || 'MEMBER',
      email: member.email || null,
      account_id: member.account_id || null,
      birth_day: member.birth_day || null,
      birth_month: member.birth_month || null,
      tier_changed_at: member.tier_changed_at || member.created_at,
    })
    const payload = {
      id: member.id,
      email: null,
      password_hash: null,
      full_name: member.full_name || 'Khách hàng thân thiết',
      avatar_url: metaJson,
      phone: member.phone,
      role: 'loyalty_member',
      status: member.status || 'active',
      verified: 1,
      verified_at: member.phone_verified_at || member.created_at || new Date().toISOString(),
      marketing_email_opt_in: member.marketing_opt_in ? 1 : 0,
      created_at: member.created_at || new Date().toISOString(),
      updated_at: member.updated_at || new Date().toISOString(),
    }
    const { error } = await client.from('users').upsert(payload, { onConflict: 'id' })
    if (error) {
      console.warn('⚠️ [SUPABASE LOYALTY SYNC] Lỗi đồng bộ hội viên (users):', error.message)
      return { ok: false, error: error.message }
    }

    if (isExtendedSupabaseMirrorEnabled()) {
      const extRes = await client.from('loyalty_members').upsert(
        {
          id: member.id,
          phone: member.phone,
          phone_verified_at: member.phone_verified_at || null,
          account_id: member.account_id || null,
          full_name: member.full_name || 'Khách hàng thân thiết',
          email: member.email || null,
          birth_day: member.birth_day || null,
          birth_month: member.birth_month || null,
          tier: member.tier || 'MEMBER',
          tier_changed_at: member.tier_changed_at || member.created_at || new Date().toISOString(),
          status: member.status || 'active',
          consent_version: member.consent_version || '1.0.0',
          consent_at: member.consent_at || member.created_at || new Date().toISOString(),
          marketing_opt_in: member.marketing_opt_in ? 1 : 0,
          created_at: member.created_at || new Date().toISOString(),
          updated_at: member.updated_at || new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      if (extRes?.error) {
        console.warn('⚠️ [SUPABASE LOYALTY EXT SYNC] Lỗi đồng bộ loyalty_members:', extRes.error.message)
        return { ok: false, error: extRes.error.message }
      }
    }

    return { ok: true }
  } catch (err) {
    console.warn('⚠️ [SUPABASE LOYALTY SYNC] Lỗi đồng bộ hội viên:', err?.message || err)
    return { ok: false, error: err?.message || 'exception' }
  }
}

export async function syncLoyaltyLedgerEntryToSupabase(entry) {
  if (!entry || !entry.id || !isExtendedSupabaseMirrorEnabled()) return { ok: true, skipped: true }
  if (isNodeTestRunner() || isAutomatedTestEnvironment()) return { ok: true, skipped: true }
  if (!isSupabaseConfigured()) return { ok: true, skipped: true }
  const client = getSupabase()
  if (!client) return { ok: false, error: 'no_supabase_client' }
  try {
    const { error } = await client.from('loyalty_ledger').upsert(
      {
        id: entry.id,
        member_id: entry.member_id,
        type: entry.type,
        points_delta: Number(entry.points_delta || 0),
        spend_delta: Number(entry.spend_delta || 0),
        order_id: entry.order_id || null,
        idempotency_key: entry.idempotency_key,
        reason: entry.reason || '',
        actor: entry.actor || 'system',
        created_at: entry.created_at || new Date().toISOString(),
        meta: entry.meta || null,
      },
      { onConflict: 'idempotency_key' }
    )
    if (error) return { ok: false, error: error.message }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err?.message || 'exception' }
  }
}

let isInitialized = false

/**
 * Migration schema cho toàn bộ hệ thống Loyalty.
 * Hoạt động idempotent: kiểm tra sự tồn tại của bảng và cột trước khi thêm.
 */
export function initLoyaltySchema(db) {
  if (!db) db = getDb()

  // 1. Mở rộng bảng vouchers nếu chưa có các cột mới
  try {
    const voucherColumns = db.pragma('table_info(vouchers)').map((c) => c.name)
    if (!voucherColumns.includes('kind')) {
      db.exec("ALTER TABLE vouchers ADD COLUMN kind TEXT DEFAULT 'percent'")
    }
    if (!voucherColumns.includes('discount_amount')) {
      db.exec('ALTER TABLE vouchers ADD COLUMN discount_amount INTEGER DEFAULT 0')
    }
    if (!voucherColumns.includes('min_subtotal')) {
      db.exec('ALTER TABLE vouchers ADD COLUMN min_subtotal INTEGER DEFAULT 0')
    }
    if (!voucherColumns.includes('expires_at')) {
      db.exec('ALTER TABLE vouchers ADD COLUMN expires_at TEXT')
    }
    if (!voucherColumns.includes('member_id')) {
      db.exec('ALTER TABLE vouchers ADD COLUMN member_id TEXT')
    }
    if (!voucherColumns.includes('source')) {
      db.exec("ALTER TABLE vouchers ADD COLUMN source TEXT DEFAULT 'welcome'")
    }
    if (!voucherColumns.includes('issued_by')) {
      db.exec("ALTER TABLE vouchers ADD COLUMN issued_by TEXT DEFAULT 'system'")
    }
  } catch (err) {
    console.warn('⚠️ [LOYALTY MIGRATION] Bỏ qua kiểm tra vouchers alter:', err.message)
  }

  // 2. Bảng hội viên: loyalty_members
  db.exec(`
    CREATE TABLE IF NOT EXISTS loyalty_members (
      id TEXT PRIMARY KEY,
      phone TEXT UNIQUE NOT NULL,
      phone_verified_at TEXT,
      account_id TEXT,
      full_name TEXT NOT NULL,
      email TEXT,
      birth_day INTEGER,
      birth_month INTEGER,
      tier TEXT NOT NULL DEFAULT 'MEMBER',
      tier_changed_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      consent_version TEXT NOT NULL,
      consent_at TEXT NOT NULL,
      marketing_opt_in INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_loyalty_members_phone ON loyalty_members(phone);
    CREATE INDEX IF NOT EXISTS idx_loyalty_members_account ON loyalty_members(account_id);
    CREATE INDEX IF NOT EXISTS idx_loyalty_members_tier ON loyalty_members(tier);
    CREATE INDEX IF NOT EXISTS idx_loyalty_members_status ON loyalty_members(status);
  `)

  // 3. Sổ cái biến động điểm: loyalty_ledger (Chỉ thêm, không sửa, không xóa)
  db.exec(`
    CREATE TABLE IF NOT EXISTS loyalty_ledger (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      type TEXT NOT NULL,
      points_delta INTEGER NOT NULL,
      spend_delta INTEGER NOT NULL DEFAULT 0,
      order_id TEXT,
      idempotency_key TEXT UNIQUE NOT NULL,
      reason TEXT NOT NULL,
      actor TEXT NOT NULL,
      created_at TEXT NOT NULL,
      meta TEXT,
      FOREIGN KEY(member_id) REFERENCES loyalty_members(id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_loyalty_ledger_idempotency ON loyalty_ledger(idempotency_key);
    CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_member ON loyalty_ledger(member_id);
    CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_order ON loyalty_ledger(order_id);
    CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_created ON loyalty_ledger(created_at);
  `)

  // 4. Lịch sử thăng / hạ hạng: loyalty_tier_history
  db.exec(`
    CREATE TABLE IF NOT EXISTS loyalty_tier_history (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      from_tier TEXT NOT NULL,
      to_tier TEXT NOT NULL,
      reason TEXT NOT NULL,
      actor TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(member_id) REFERENCES loyalty_members(id)
    );
    CREATE INDEX IF NOT EXISTS idx_loyalty_tier_history_member ON loyalty_tier_history(member_id);
    CREATE INDEX IF NOT EXISTS idx_loyalty_tier_history_created ON loyalty_tier_history(created_at);
  `)

  // 5. Cảnh báo bất thường cho Admin: loyalty_alerts
  db.exec(`
    CREATE TABLE IF NOT EXISTS loyalty_alerts (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      member_id TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      severity TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      details TEXT,
      notes TEXT,
      resolved_by TEXT,
      resolved_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_loyalty_alerts_status ON loyalty_alerts(status);
    CREATE INDEX IF NOT EXISTS idx_loyalty_alerts_type ON loyalty_alerts(type);
    CREATE INDEX IF NOT EXISTS idx_loyalty_alerts_member ON loyalty_alerts(member_id);
  `)

  // 6. Quản lý OTP xác thực SĐT: loyalty_phone_verifications
  db.exec(`
    CREATE TABLE IF NOT EXISTS loyalty_phone_verifications (
      id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      purpose TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      verified INTEGER NOT NULL DEFAULT 0,
      verified_at INTEGER,
      ip_hash TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_loyalty_verif_phone_purpose ON loyalty_phone_verifications(phone, purpose, verified, expires_at);
  `)

  // 7. Quản lý phiên hội viên: loyalty_sessions
  db.exec(`
    CREATE TABLE IF NOT EXISTS loyalty_sessions (
      id TEXT PRIMARY KEY,
      session_hash TEXT UNIQUE NOT NULL,
      member_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_seen_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      ip_hash TEXT,
      user_agent_hash TEXT,
      FOREIGN KEY(member_id) REFERENCES loyalty_members(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_loyalty_sessions_hash ON loyalty_sessions(session_hash);
    CREATE INDEX IF NOT EXISTS idx_loyalty_sessions_member ON loyalty_sessions(member_id);
  `)

  // 8. Bổ sung các cột Telegram cho loyalty_phone_verifications (idempotent)
  try {
    const verifCols = db.pragma('table_info(loyalty_phone_verifications)').map((c) => c.name)
    if (!verifCols.includes('telegram_chat_id')) {
      db.exec('ALTER TABLE loyalty_phone_verifications ADD COLUMN telegram_chat_id TEXT')
    }
    if (!verifCols.includes('delivery_channel')) {
      db.exec("ALTER TABLE loyalty_phone_verifications ADD COLUMN delivery_channel TEXT DEFAULT 'telegram'")
    }
    if (!verifCols.includes('raw_code_temp')) {
      db.exec('ALTER TABLE loyalty_phone_verifications ADD COLUMN raw_code_temp TEXT')
    }
    if (!verifCols.includes('full_name')) {
      db.exec('ALTER TABLE loyalty_phone_verifications ADD COLUMN full_name TEXT')
    }
  } catch (err) {
    console.warn('⚠️ [LOYALTY MIGRATION] Bỏ qua kiểm tra alter loyalty_phone_verifications:', err.message)
  }

  // 9. Bảng liên kết tài khoản Telegram với số điện thoại: loyalty_telegram_users
  db.exec(`
    CREATE TABLE IF NOT EXISTS loyalty_telegram_users (
      telegram_id TEXT PRIMARY KEY,
      phone TEXT UNIQUE NOT NULL,
      username TEXT,
      first_name TEXT,
      last_name TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_loyalty_telegram_phone ON loyalty_telegram_users(phone);
  `)

  isInitialized = true
}

export function getPendingOtpByVerificationId(id) {
  if (!id) return null
  const db = getLoyaltyDb()
  const now = Date.now()
  return db
    .prepare('SELECT * FROM loyalty_phone_verifications WHERE id = ? AND verified = 0 AND expires_at > ?')
    .get(id, now)
}

export function getPendingOtpByPhone(phone) {
  if (!phone) return null
  const cleanPhone = normalizeVietnamesePhone(phone)
  const db = getLoyaltyDb()
  const now = Date.now()
  return db
    .prepare('SELECT * FROM loyalty_phone_verifications WHERE phone = ? AND verified = 0 AND expires_at > ? ORDER BY created_at DESC LIMIT 1')
    .get(cleanPhone, now)
}

export function saveTelegramUser({ telegramId, phone, username = null, firstName = '', lastName = '' }) {
  if (!telegramId || !phone) return null
  const cleanPhone = normalizeVietnamesePhone(phone)
  const db = getLoyaltyDb()
  const now = Date.now()
  const cleanTelegramId = String(telegramId)

  const upsertTx = db.transaction(() => {
    // Tránh lỗi UNIQUE constraint trên cột phone khi cùng SĐT được liên kết lại từ telegram_id khác
    db.prepare('DELETE FROM loyalty_telegram_users WHERE phone = ? AND telegram_id != ?').run(
      cleanPhone,
      cleanTelegramId
    )
    db.prepare(`
      INSERT INTO loyalty_telegram_users (telegram_id, phone, username, first_name, last_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(telegram_id) DO UPDATE SET
        phone = excluded.phone,
        username = excluded.username,
        first_name = excluded.first_name,
        last_name = excluded.last_name,
        updated_at = excluded.updated_at
    `).run(cleanTelegramId, cleanPhone, username, firstName, lastName, now, now)
  })
  upsertTx()

  try {
    const saved = db.prepare('SELECT * FROM loyalty_telegram_users WHERE telegram_id = ?').get(cleanTelegramId)
    if (saved) {
      mirrorExtendedRow({
        table: 'loyalty_telegram_users',
        key: String(saved.telegram_id),
        onConflict: 'telegram_id',
        row: {
          telegram_id: String(saved.telegram_id),
          phone: saved.phone,
          username: saved.username,
          first_name: saved.first_name || '',
          last_name: saved.last_name || '',
          created_at: saved.created_at,
          updated_at: saved.updated_at,
        },
      })
    }
  } catch (_) {}

  return { telegramId: cleanTelegramId, phone: cleanPhone }
}

export function getTelegramUserByPhone(phone) {
  if (!phone) return null
  const cleanPhone = normalizeVietnamesePhone(phone)
  const db = getLoyaltyDb()
  return db.prepare('SELECT * FROM loyalty_telegram_users WHERE phone = ? LIMIT 1').get(cleanPhone)
}

export function getTelegramUserByTelegramId(telegramId) {
  if (!telegramId) return null
  const db = getLoyaltyDb()
  return db.prepare('SELECT * FROM loyalty_telegram_users WHERE telegram_id = ? LIMIT 1').get(String(telegramId))
}

export function attachTelegramChatIdToVerification(id, chatId) {
  if (!id || !chatId) return false
  const db = getLoyaltyDb()
  const res = db.prepare('UPDATE loyalty_phone_verifications SET telegram_chat_id = ? WHERE id = ?').run(String(chatId), id)
  return res.changes > 0
}

export function getLoyaltyDb() {
  const db = getDb()
  if (!isInitialized) {
    initLoyaltySchema(db)
  }
  return db
}

function generateId(prefix = 'lm') {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
}

// ── MEMBER QUERIES ──────────────────────────────────────────

export function createMember({
  phone,
  fullName,
  email = null,
  birthDay = null,
  birthMonth = null,
  accountId = null,
  consentVersion = '1.0.0',
  marketingOptIn = 0,
  tier = 'MEMBER',
}) {
  const db = getLoyaltyDb()
  const cleanPhone = normalizeVietnamesePhone(phone)
  const id = generateId('mem')
  const now = new Date().toISOString()

  const stmt = db.prepare(`
    INSERT INTO loyalty_members (
      id, phone, phone_verified_at, account_id, full_name, email,
      birth_day, birth_month, tier, tier_changed_at, status,
      consent_version, consent_at, marketing_opt_in, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, 'active',
      ?, ?, ?, ?, ?
    )
  `)

  stmt.run(
    id,
    cleanPhone,
    now,
    accountId || null,
    (fullName || 'Khách hàng thân thiết').trim(),
    email ? email.toLowerCase().trim() : null,
    birthDay ? Number(birthDay) : null,
    birthMonth ? Number(birthMonth) : null,
    tier,
    now,
    consentVersion,
    now,
    marketingOptIn ? 1 : 0,
    now,
    now
  )

  const created = getMemberById(id)
  if (created) {
    enqueueSupabaseWrite({
      key: `loyalty_member:${created.id}`,
      label: `loyalty:${created.id}`,
      fn: () => syncLoyaltyMemberToSupabase(created),
    })
  }
  return created
}

export function getMemberById(id) {
  if (!id) return null
  const db = getLoyaltyDb()
  return db.prepare('SELECT * FROM loyalty_members WHERE id = ?').get(id) || null
}

export function getMemberByPhone(phone) {
  if (!phone) return null
  const cleanPhone = normalizeVietnamesePhone(phone)
  const db = getLoyaltyDb()
  return db.prepare('SELECT * FROM loyalty_members WHERE phone = ?').get(cleanPhone) || null
}

export function getMemberByAccountId(accountId) {
  if (!accountId) return null
  const db = getLoyaltyDb()
  return db.prepare('SELECT * FROM loyalty_members WHERE account_id = ?').get(accountId) || null
}

export function updateMember(id, updates) {
  if (!id || !updates || Object.keys(updates).length === 0) return null
  const db = getLoyaltyDb()

  const fields = []
  const values = []

  for (const [key, val] of Object.entries(updates)) {
    // Chỉ cho phép update các cột an toàn
    if (
      [
        'full_name',
        'email',
        'birth_day',
        'birth_month',
        'tier',
        'tier_changed_at',
        'status',
        'account_id',
        'phone',
        'marketing_opt_in',
      ].includes(key)
    ) {
      fields.push(`${key} = ?`)
      values.push(val)
    }
  }

  if (fields.length === 0) return getMemberById(id)

  fields.push('updated_at = ?')
  values.push(new Date().toISOString())
  values.push(id)

  db.prepare(`UPDATE loyalty_members SET ${fields.join(', ')} WHERE id = ?`).run(...values)
  const created = getMemberById(id)
  if (created) {
    enqueueSupabaseWrite({
      key: `loyalty_member:${created.id}`,
      label: `loyalty:${created.id}`,
      fn: () => syncLoyaltyMemberToSupabase(created),
    })
  }
  return created
}

export function linkMemberAccount(memberId, accountId) {
  if (!memberId || !accountId) return false
  const db = getLoyaltyDb()
  const result = db.prepare('UPDATE loyalty_members SET account_id = ?, updated_at = ? WHERE id = ?').run(
    accountId,
    new Date().toISOString(),
    memberId
  )
  if (result.changes > 0) {
    const updated = getMemberById(memberId)
    if (updated) {
      enqueueSupabaseWrite({
        key: `loyalty_member:${updated.id}`,
        label: `loyalty:${updated.id}`,
        fn: () => syncLoyaltyMemberToSupabase(updated),
      })
    }
  }
  return result.changes > 0
}

export function anonymizeAndCloseMember(id, reason = 'Khách yêu cầu xóa tài khoản') {
  const db = getLoyaltyDb()
  const member = getMemberById(id)
  if (!member) return false

  const anonymizedPhone = `closed_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`
  const now = new Date().toISOString()

  db.prepare(`
    UPDATE loyalty_members 
    SET full_name = 'Hội viên đã đóng',
        phone = ?,
        email = NULL,
        birth_day = NULL,
        birth_month = NULL,
        status = 'closed',
        marketing_opt_in = 0,
        updated_at = ?
    WHERE id = ?
  `).run(anonymizedPhone, now, id)

  createAlert({
    type: 'ADMIN_ACTION',
    memberId: id,
    severity: 'info',
    title: `Đã đóng tài khoản hội viên và ẩn danh hóa dữ liệu cá nhân`,
    details: JSON.stringify({ reason, previousPhoneMasked: maskPhone(member.phone) }),
  })

  const anonymized = getMemberById(id)
  if (anonymized) {
    enqueueSupabaseWrite({
      key: `loyalty_member:${anonymized.id}`,
      label: `loyalty:${anonymized.id}`,
      fn: () => syncLoyaltyMemberToSupabase(anonymized),
    })
  }

  return true
}

export function listMembers({ tier, status, search, limit = 50, offset = 0 } = {}) {
  const db = getLoyaltyDb()
  const clauses = []
  const params = []

  if (tier) {
    clauses.push('tier = ?')
    params.push(tier)
  }
  if (status) {
    clauses.push('status = ?')
    params.push(status)
  }
  if (search) {
    const cleanSearch = `%${search.trim()}%`
    clauses.push('(phone LIKE ? OR full_name LIKE ? OR email LIKE ?)')
    params.push(cleanSearch, cleanSearch, cleanSearch)
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  const rows = db
    .prepare(`
      SELECT * FROM loyalty_members
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset)

  return rows
}

export function countMembers({ tier, status, search } = {}) {
  const db = getLoyaltyDb()
  const clauses = []
  const params = []

  if (tier) {
    clauses.push('tier = ?')
    params.push(tier)
  }
  if (status) {
    clauses.push('status = ?')
    params.push(status)
  }
  if (search) {
    const cleanSearch = `%${search.trim()}%`
    clauses.push('(phone LIKE ? OR full_name LIKE ? OR email LIKE ?)')
    params.push(cleanSearch, cleanSearch, cleanSearch)
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : ''
  const row = db.prepare(`SELECT COUNT(*) as total FROM loyalty_members ${whereSql}`).get(...params)
  return row ? row.total : 0
}

// ── ALERTS CRUD ─────────────────────────────────────────────

export function createAlert({ type, memberId = null, severity = 'info', title, details = '', notes = '' }) {
  const db = getLoyaltyDb()
  const id = generateId('alt')
  const now = new Date().toISOString()

  db.prepare(`
    INSERT INTO loyalty_alerts (
      id, type, member_id, status, severity, title, details, notes, created_at
    ) VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?)
  `).run(id, type, memberId, severity, title, typeof details === 'object' ? JSON.stringify(details) : details, notes, now)

  return id
}

export function listAlerts({ status = 'open', limit = 50, offset = 0 } = {}) {
  const db = getLoyaltyDb()
  const rows = db
    .prepare(`
      SELECT * FROM loyalty_alerts
      ${status ? 'WHERE status = ?' : ''}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `)
    .all(...(status ? [status] : []), limit, offset)
  return rows
}

export function resolveAlert(alertId, resolvedBy = 'admin', notes = '') {
  const db = getLoyaltyDb()
  const now = new Date().toISOString()
  const res = db.prepare(`
    UPDATE loyalty_alerts 
    SET status = 'resolved', resolved_by = ?, resolved_at = ?, notes = CASE WHEN ? != '' THEN ? ELSE notes END
    WHERE id = ?
  `).run(resolvedBy, now, notes, notes, alertId)
  return res.changes > 0
}

// ── UTILS ───────────────────────────────────────────────────

export function maskPhone(phone) {
  if (!phone) return ''
  const clean = String(phone).trim()
  if (clean.length < 7) return clean
  if (clean.length >= 10) {
    return clean.slice(0, 4) + ' *** ' + clean.slice(-3)
  }
  return clean.slice(0, 3) + ' *** ' + clean.slice(-3)
}

// ── LOYALTY SESSIONS ────────────────────────────────────────

export function createLoyaltySession({ memberId, token, ip = '', userAgent = '', ttlDays = 30 }) {
  if (!memberId || !token) return null
  const db = getLoyaltyDb()
  const id = generateId('lsess')
  const sessionHash = crypto.createHash('sha256').update(String(token)).digest('hex')
  const now = Date.now()
  const expiresAt = now + ttlDays * 24 * 60 * 60 * 1000
  const ipHash = crypto.createHash('sha256').update(String(ip || '')).digest('hex').slice(0, 16)
  const uaHash = crypto.createHash('sha256').update(String(userAgent || '')).digest('hex').slice(0, 16)

  db.prepare(`
    INSERT INTO loyalty_sessions (
      id, session_hash, member_id, created_at, last_seen_at, expires_at, ip_hash, user_agent_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, sessionHash, memberId, now, now, expiresAt, ipHash, uaHash)

  return { id, memberId, expiresAt }
}

export function findLoyaltySessionByToken(token) {
  if (!token) return null
  const db = getLoyaltyDb()
  const sessionHash = crypto.createHash('sha256').update(String(token)).digest('hex')
  const now = Date.now()

  const session = db
    .prepare(`
      SELECT s.*, m.phone, m.full_name, m.tier, m.status as member_status, m.birth_day, m.birth_month, m.account_id
      FROM loyalty_sessions s
      JOIN loyalty_members m ON s.member_id = m.id
      WHERE s.session_hash = ? AND s.expires_at > ?
    `)
    .get(sessionHash, now)

  if (!session) return null

  // Cập nhật last_seen_at
  db.prepare('UPDATE loyalty_sessions SET last_seen_at = ? WHERE id = ?').run(now, session.id)

  return session
}

