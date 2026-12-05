// server/lib/supabaseStorage.js
// Lưu trữ đám mây riêng tư (Private Bucket) trên Supabase Storage (gói 1 GB Free)
// Dùng cho: (1) Sao lưu nén SQLite accounts.db dài hạn; (2) Lưu bền vững ảnh chứng từ chuyển khoản VietQR.

import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { getSupabase, isSupabaseConfigured } from './supabaseClient.js'
import { isNodeTestRunner, isAutomatedTestEnvironment } from './emailRecipientGuard.js'

export const PRIVATE_STORAGE_BUCKET = 'qns-private-storage'
const MAX_CLOUD_DB_BACKUPS = 7

let bucketReady = false
let bucketInitPromise = null

function isCloudStorageDisabledForTests() {
  return isNodeTestRunner() || isAutomatedTestEnvironment() || Boolean(globalThis.__QNS_NO_REAL_NETWORK_INSTALLED__)
}

/**
 * Đảm bảo bucket riêng tư `qns-private-storage` (public: false) tồn tại trên Supabase Storage.
 * Tuyệt đối không đặt public: true để bảo vệ dữ liệu khách hàng & chứng từ ngân hàng.
 */
export async function ensurePrivateStorageBucket() {
  if (isCloudStorageDisabledForTests() || !isSupabaseConfigured()) return false
  if (bucketReady) return true
  if (bucketInitPromise) return bucketInitPromise

  bucketInitPromise = (async () => {
    try {
      const supabase = getSupabase()
      if (!supabase?.storage) return false

      const { data: existing, error: getErr } = await supabase.storage.getBucket(PRIVATE_STORAGE_BUCKET)
      if (existing && !getErr) {
        bucketReady = true
        return true
      }

      const { error: createErr } = await supabase.storage.createBucket(PRIVATE_STORAGE_BUCKET, {
        public: false,
        fileSizeLimit: 15 * 1024 * 1024, // 15 MB/file
      })
      if (createErr && !/already exists|duplicate/i.test(String(createErr.message || ''))) {
        console.warn('⚠️ [SUPABASE STORAGE] Không thể tạo private bucket:', createErr.message)
        return false
      }

      bucketReady = true
      return true
    } catch (err) {
      console.warn('⚠️ [SUPABASE STORAGE] Lỗi khởi tạo private bucket:', err?.message || err)
      return false
    } finally {
      bucketInitPromise = null
    }
  })()

  return bucketInitPromise
}

/**
 * Nén gzip bản chụp SQLite và tải lên Supabase Storage (giữ tối đa 7 bản mới nhất + bản latest).
 */
export async function uploadCompressedDbBackup(localDbPath, timestampStr) {
  if (isCloudStorageDisabledForTests()) return { ok: false, skipped: 'test_env' }
  if (!isSupabaseConfigured()) return { ok: false, skipped: 'not_configured' }
  if (!localDbPath || !fs.existsSync(localDbPath)) return { ok: false, error: 'missing_local_db' }

  try {
    const ready = await ensurePrivateStorageBucket()
    if (!ready) return { ok: false, error: 'bucket_unavailable' }

    const supabase = getSupabase()
    const rawBuf = await fs.promises.readFile(localDbPath)
    const gzBuf = zlib.gzipSync(rawBuf, { level: 6 })
    const safeTs = String(timestampStr || new Date().toISOString().replace(/[:.]/g, '-'))
    const versionedPath = `db-backups/accounts_${safeTs}.db.gz`
    const latestPath = 'db-backups/accounts_latest.db.gz'

    const { error: upErr } = await supabase.storage
      .from(PRIVATE_STORAGE_BUCKET)
      .upload(versionedPath, gzBuf, { contentType: 'application/gzip', upsert: true })
    if (upErr) {
      console.warn('⚠️ [BACKUP CLOUD] Lỗi tải bản sao lưu nén lên Supabase Storage:', upErr.message)
      return { ok: false, error: upErr.message }
    }

    await supabase.storage
      .from(PRIVATE_STORAGE_BUCKET)
      .upload(latestPath, gzBuf, { contentType: 'application/gzip', upsert: true })
      .catch(() => {})

    // Dọn dẹp bản sao lưu cũ trên cloud (chỉ giữ MAX_CLOUD_DB_BACKUPS bản mới nhất)
    try {
      const { data: listed } = await supabase.storage
        .from(PRIVATE_STORAGE_BUCKET)
        .list('db-backups', { limit: 100, sortBy: { column: 'name', order: 'asc' } })
      const timestamped = (listed || [])
        .map((item) => item?.name)
        .filter((name) => typeof name === 'string' && /^accounts_2.*\.db\.gz$/i.test(name))
        .sort()
      if (timestamped.length > MAX_CLOUD_DB_BACKUPS) {
        const toDelete = timestamped
          .slice(0, timestamped.length - MAX_CLOUD_DB_BACKUPS)
          .map((name) => `db-backups/${name}`)
        if (toDelete.length > 0) {
          await supabase.storage.from(PRIVATE_STORAGE_BUCKET).remove(toDelete)
        }
      }
    } catch {
      // Không chặn luồng chính nếu dọn dẹp lỗi
    }

    return { ok: true, path: versionedPath, bytes: gzBuf.length }
  } catch (err) {
    console.warn('⚠️ [BACKUP CLOUD] Ngoại lệ tải bản sao lưu nén:', err?.message || err)
    return { ok: false, error: err?.message || 'upload_error' }
  }
}

/**
 * Lưu ảnh chứng từ chuyển khoản lên private Supabase Storage để không mất khi Render spin-down/redeploy.
 */
export async function uploadPaymentProofToCloud(fileName, buffer, contentType = 'application/octet-stream') {
  if (isCloudStorageDisabledForTests()) return { ok: false, skipped: 'test_env' }
  if (!isSupabaseConfigured() || !fileName || !Buffer.isBuffer(buffer)) return { ok: false, skipped: 'invalid' }

  const cleanName = path.basename(String(fileName))
  const storagePath = `payment-proofs/${cleanName}`
  try {
    const ready = await ensurePrivateStorageBucket()
    if (!ready) return { ok: false, error: 'bucket_unavailable' }

    const supabase = getSupabase()
    const { error } = await supabase.storage
      .from(PRIVATE_STORAGE_BUCKET)
      .upload(storagePath, buffer, { contentType, upsert: true })
    if (error) {
      console.warn(`⚠️ [PROOF CLOUD] Lỗi lưu ${storagePath} lên Supabase Storage:`, error.message)
      return { ok: false, error: error.message }
    }
    return { ok: true, path: storagePath }
  } catch (err) {
    console.warn(`⚠️ [PROOF CLOUD] Ngoại lệ lưu ${storagePath}:`, err?.message || err)
    return { ok: false, error: err?.message || 'upload_error' }
  }
}

/**
 * Xóa ảnh chứng từ cũ đã bị thay thế trên Supabase Storage (best-effort).
 */
export async function deletePaymentProofFromCloud(fileName) {
  if (isCloudStorageDisabledForTests() || !isSupabaseConfigured() || !fileName) return { ok: false, skipped: true }
  const cleanName = path.basename(String(fileName))
  const storagePath = `payment-proofs/${cleanName}`
  try {
    const ready = await ensurePrivateStorageBucket()
    if (!ready) return { ok: false }
    const supabase = getSupabase()
    await supabase.storage.from(PRIVATE_STORAGE_BUCKET).remove([storagePath])
    return { ok: true }
  } catch {
    return { ok: false }
  }
}

/**
 * Khôi phục ảnh chứng từ chuyển khoản từ private Supabase Storage khi ổ tạm Render bị làm mới.
 */
export async function downloadPaymentProofFromCloud(fileName) {
  if (isCloudStorageDisabledForTests() || !isSupabaseConfigured() || !fileName) return null
  const cleanName = path.basename(String(fileName))
  if (!/^proof_[a-f0-9]{16,64}\.(jpg|png|webp)$/i.test(cleanName)) return null
  const storagePath = `payment-proofs/${cleanName}`

  try {
    const supabase = getSupabase()
    if (!supabase?.storage) return null
    const { data, error } = await supabase.storage.from(PRIVATE_STORAGE_BUCKET).download(storagePath)
    if (error || !data) return null
    const arrayBuffer = await data.arrayBuffer()
    return Buffer.from(arrayBuffer)
  } catch (err) {
    console.warn(`⚠️ [PROOF CLOUD] Không thể tải lại ${storagePath}:`, err?.message || err)
    return null
  }
}
