/**
 * [SEASONAL MINI-PROJECT: TET-LUCKY] — Kho lưu trạng thái 50 mật mã độc lập (Zero-DB, Zero-PII)
 *
 * Cô lập tuyệt đối với cơ sở dữ liệu website chính:
 * - KHÔNG import accountDb, SQLite, Supabase SDK hay Google Sheets.
 * - KHÔNG ghi dữ liệu cá nhân khách hàng (Họ tên, SĐT, Email, Địa chỉ, Sản phẩm trúng thưởng) vào bất kỳ DB/Sheet/file nào.
 * - Chỉ lưu file JSON ẩn danh riêng (`server/data/tet-lucky-campaign/passcodes-state.json`) chứa trạng thái `used: true/false`
 *   của 50 mật mã Tết và danh sách UUID `claimedIds` chống gửi trùng Gmail.
 * - Tùy chọn tự đồng bộ file JSON ẩn danh qua REST fetch() (không import module của web chính) để không mất trạng thái khi Render Free spin-down.
 */

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { TET_PASSCODES } from './tetPasscodes.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const REPO_ROOT = path.resolve(__dirname, '../../../..')

const CLOUD_OBJECT_PATH = 'qns-private-storage/tet-seasonal-campaign/passcodes-state.json'
const MAX_STORED_CLAIMED_IDS = 200
const VALID_CODE_KEYS = new Set(TET_PASSCODES.map((c) => c.key))

let cachedState = null
let cachedStateFilePath = null

// Soft-locks chỉ tồn tại trong RAM (tự giải phóng nếu khách thoát trước 10 giây)
const activeDrawLeases = new Map() // codeKey -> { drawId, expiresAt }
const inFlightClaims = new Set() // claimId

export function isTetTestEnvironment(env = process.env, execArgv = process.execArgv) {
  const nodeEnv = String(env?.NODE_ENV || '').trim().toLowerCase()
  const hasTestContext = Boolean(String(env?.NODE_TEST_CONTEXT || '').trim())
  const hasTestArg =
    Array.isArray(execArgv) &&
    execArgv.some((arg) => arg === '--test' || String(arg).startsWith('--test-'))
  return nodeEnv === 'test' || hasTestContext || hasTestArg
}

function getDefaultDataRoot() {
  const envDataDir = String(process.env.DATA_DIR || '').trim()
  return envDataDir ? path.resolve(envDataDir) : path.resolve(REPO_ROOT, 'server/data')
}

export function resolveTetStateFilePath() {
  if (cachedStateFilePath) return cachedStateFilePath

  const realDataRoot = getDefaultDataRoot()
  const envFile = String(process.env.TET_PASSCODES_STATE_FILE || '').trim()

  if (isTetTestEnvironment()) {
    if (envFile) {
      const resolvedEnv = path.resolve(envFile)
      const isInsideRealData =
        resolvedEnv === realDataRoot || resolvedEnv.startsWith(realDataRoot + path.sep)
      if (!isInsideRealData) {
        cachedStateFilePath = resolvedEnv
        return cachedStateFilePath
      }
    }
    const isolatedDir =
      globalThis.__QNS_TET_ISOLATED_TEST_DIR ||
      (globalThis.__QNS_TET_ISOLATED_TEST_DIR = path.join(
        os.tmpdir(),
        `qns-tet-isolated-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      ))
    cachedStateFilePath = path.join(isolatedDir, 'passcodes-state.test.json')
    return cachedStateFilePath
  }

  cachedStateFilePath = envFile
    ? path.resolve(envFile)
    : path.resolve(realDataRoot, 'tet-lucky-campaign', 'passcodes-state.json')
  return cachedStateFilePath
}

function createFreshState() {
  const codes = {}
  for (const item of TET_PASSCODES) {
    codes[item.key] = { used: false, usedAt: null }
  }
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    codes,
    claimedIds: [],
  }
}

function sanitizeState(raw) {
  const base = createFreshState()
  if (!raw || typeof raw !== 'object') return base

  if (raw.codes && typeof raw.codes === 'object') {
    for (const key of VALID_CODE_KEYS) {
      const entry = raw.codes[key]
      if (entry && entry.used === true) {
        base.codes[key] = {
          used: true,
          usedAt: typeof entry.usedAt === 'string' ? entry.usedAt : new Date().toISOString(),
        }
      }
    }
  }

  if (Array.isArray(raw.claimedIds)) {
    const uniqueIds = []
    const seen = new Set()
    for (const id of raw.claimedIds) {
      const clean = String(id || '').trim()
      if (clean && clean.length <= 64 && !seen.has(clean)) {
        seen.add(clean)
        uniqueIds.push(clean)
      }
    }
    base.claimedIds = uniqueIds.slice(-MAX_STORED_CLAIMED_IDS)
  }

  if (typeof raw.updatedAt === 'string') {
    base.updatedAt = raw.updatedAt
  }
  return base
}

function loadState() {
  if (cachedState) return cachedState

  const filePath = resolveTetStateFilePath()
  try {
    if (fs.existsSync(filePath)) {
      const rawText = fs.readFileSync(filePath, 'utf8')
      cachedState = sanitizeState(JSON.parse(rawText))
      return cachedState
    }
  } catch (err) {
    console.warn('⚠️ [TET CAMPAIGN STORE] Không đọc được file trạng thái mật mã, khởi tạo mới:', err?.message || err)
  }

  cachedState = createFreshState()
  return cachedState
}

function writeStateAtomically(state) {
  const filePath = resolveTetStateFilePath()
  const parentDir = path.dirname(filePath)
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true })
  }

  const cleanSnapshot = sanitizeState(state)
  cleanSnapshot.updatedAt = new Date().toISOString()

  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(cleanSnapshot, null, 2), 'utf8')
  fs.renameSync(tmpPath, filePath)
  cachedState = cleanSnapshot
  return cleanSnapshot
}

function getStandaloneCloudConfig() {
  if (isTetTestEnvironment() || globalThis.__QNS_NO_REAL_NETWORK_INSTALLED__) return null
  const url = String(process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '')
  const key = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  if (!url || !key) return null
  return { url, key }
}

/**
 * Sao lưu file JSON trạng thái ẩn danh (chỉ trạng thái 50 mã) bằng REST fetch() thuần,
 * không import bất kỳ module nào của website chính.
 */
export async function persistTetStateToCloud(snapshot = null) {
  const cfg = getStandaloneCloudConfig()
  if (!cfg) return { ok: false, skipped: true }

  try {
    const clean = sanitizeState(snapshot || loadState())
    const res = await fetch(`${cfg.url}/storage/v1/object/${CLOUD_OBJECT_PATH}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.key}`,
        apikey: cfg.key,
        'Content-Type': 'application/json',
        'x-upsert': 'true',
        'cache-control': '0',
      },
      body: JSON.stringify(clean),
      signal: AbortSignal.timeout(8000),
    })
    return { ok: res.ok }
  } catch (_) {
    return { ok: false }
  }
}

/**
 * Khôi phục trạng thái 50 mật mã khi Render Free khởi động lại (hợp nhất OR, không bao giờ mở khóa lại mã đã dùng).
 */
export async function restoreTetStateFromCloud() {
  const cfg = getStandaloneCloudConfig()
  if (!cfg) return { ok: true, skipped: true }

  try {
    const res = await fetch(`${cfg.url}/storage/v1/object/${CLOUD_OBJECT_PATH}?t=${Date.now()}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cfg.key}`,
        apikey: cfg.key,
        'Cache-Control': 'no-cache, no-store',
      },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return { ok: true, empty: true }

    const rawText = await res.text()
    const cloudState = sanitizeState(JSON.parse(rawText))
    const localState = loadState()

    let changed = false
    for (const key of VALID_CODE_KEYS) {
      if (cloudState.codes[key]?.used && !localState.codes[key]?.used) {
        localState.codes[key] = {
          used: true,
          usedAt: cloudState.codes[key].usedAt,
        }
        changed = true
      }
    }

    const existingIds = new Set(localState.claimedIds)
    for (const cid of cloudState.claimedIds) {
      if (!existingIds.has(cid)) {
        localState.claimedIds.push(cid)
        existingIds.add(cid)
        changed = true
      }
    }
    if (localState.claimedIds.length > MAX_STORED_CLAIMED_IDS) {
      localState.claimedIds = localState.claimedIds.slice(-MAX_STORED_CLAIMED_IDS)
    }

    if (changed) {
      writeStateAtomically(localState)
      console.log(`✅ [TET CAMPAIGN] Đã khôi phục trạng thái 50 mật mã (còn ${getRemainingPasscodesCount()}/50 mã).`)
    }
    return { ok: true, changed, remainingCodes: getRemainingPasscodesCount() }
  } catch (_) {
    return { ok: false }
  }
}

export function isPasscodeUsed(codeKey) {
  if (!VALID_CODE_KEYS.has(codeKey)) return true
  const state = loadState()
  return Boolean(state.codes[codeKey]?.used)
}

export function getRemainingPasscodesCount() {
  const state = loadState()
  let remaining = 0
  for (const key of VALID_CODE_KEYS) {
    if (!state.codes[key]?.used) remaining += 1
  }
  return remaining
}

export function acquireSoftDrawLease(codeKey, drawId, nowMs = Date.now(), leaseMs = 11500) {
  if (!VALID_CODE_KEYS.has(codeKey)) {
    return { ok: false, reason: 'INVALID_CODE' }
  }
  if (isPasscodeUsed(codeKey)) {
    return { ok: false, reason: 'ALREADY_USED' }
  }

  const existing = activeDrawLeases.get(codeKey)
  if (existing && existing.expiresAt > nowMs && existing.drawId !== drawId) {
    return {
      ok: false,
      reason: 'DRAW_IN_PROGRESS',
      retryAfterMs: Math.max(1000, existing.expiresAt - nowMs),
    }
  }

  activeDrawLeases.set(codeKey, {
    drawId,
    expiresAt: nowMs + Math.max(1000, leaseMs),
  })
  return { ok: true }
}

export function consumePasscodeAtomically(codeKey, nowIso = new Date().toISOString()) {
  if (!VALID_CODE_KEYS.has(codeKey)) {
    return { ok: false, reason: 'INVALID_CODE' }
  }

  const state = loadState()
  if (state.codes[codeKey]?.used) {
    return { ok: false, reason: 'ALREADY_USED' }
  }

  state.codes[codeKey] = {
    used: true,
    usedAt: nowIso,
  }
  activeDrawLeases.delete(codeKey)

  const snapshot = writeStateAtomically(state)
  persistTetStateToCloud(snapshot).catch(() => {})

  return {
    ok: true,
    remainingCodes: getRemainingPasscodesCount(),
  }
}

export function isClaimCompleted(claimId) {
  if (!claimId) return false
  const state = loadState()
  return state.claimedIds.includes(claimId)
}

export function tryBeginClaim(claimId) {
  if (!claimId) return false
  if (inFlightClaims.has(claimId) || isClaimCompleted(claimId)) {
    return false
  }
  inFlightClaims.add(claimId)
  return true
}

export function finalizeClaim(claimId) {
  inFlightClaims.delete(claimId)
  if (!claimId) return
  const state = loadState()
  if (!state.claimedIds.includes(claimId)) {
    state.claimedIds.push(claimId)
    if (state.claimedIds.length > MAX_STORED_CLAIMED_IDS) {
      state.claimedIds = state.claimedIds.slice(-MAX_STORED_CLAIMED_IDS)
    }
    const snapshot = writeStateAtomically(state)
    persistTetStateToCloud(snapshot).catch(() => {})
  }
}

export function releaseFailedClaim(claimId) {
  if (claimId) {
    inFlightClaims.delete(claimId)
  }
}

/**
 * Sinh mã tham chiếu Voucher giảm 10% (chỉ áp dụng website quannguyens.com)
 * hoàn toàn không ghi vào bảng SQLite vouchers hay DB của website chính.
 */
export function generateTet10VoucherDisplayCode() {
  const configured = String(process.env.TET_CAMPAIGN_VOUCHER_CODE || '').trim().toUpperCase()
  if (configured) return configured

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let rand = ''
  for (let i = 0; i < 6; i++) {
    rand += chars.charAt(crypto.randomInt(0, chars.length))
  }
  return `TET10-${rand}`
}

export function __resetTetLuckyStoreForTests() {
  if (!isTetTestEnvironment()) {
    throw new Error('__resetTetLuckyStoreForTests chỉ được phép chạy trong môi trường test.')
  }
  activeDrawLeases.clear()
  inFlightClaims.clear()
  cachedState = createFreshState()
  const filePath = resolveTetStateFilePath()
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath)
    }
  } catch (_) {}
}

export default {
  isTetTestEnvironment,
  resolveTetStateFilePath,
  persistTetStateToCloud,
  restoreTetStateFromCloud,
  isPasscodeUsed,
  getRemainingPasscodesCount,
  acquireSoftDrawLease,
  consumePasscodeAtomically,
  isClaimCompleted,
  tryBeginClaim,
  finalizeClaim,
  releaseFailedClaim,
  generateTet10VoucherDisplayCode,
  __resetTetLuckyStoreForTests,
}
