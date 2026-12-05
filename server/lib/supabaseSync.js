// server/lib/supabaseSync.js
// Hàng đợi đồng bộ Supabase có kiểm tra lỗi, thử lại có backoff, phân trang .range()
// và theo dõi trạng thái khôi phục khởi động (idle | restoring | ready | degraded | disabled).

import { isAutomatedTestEnvironment, isNodeTestRunner } from './emailRecipientGuard.js'
import { notifyOwnerCriticalIssue } from './ownerAlertService.js'
import { isSupabaseConfigured } from './supabaseClient.js'
import { redactSecretsInText } from './httpClient.js'

const MAX_QUEUE_SIZE = 500
const MAX_RETRY_ATTEMPTS = 3
const MAX_BACKOFF_MS = 15000

const syncState = {
  restoreStatus: 'idle', // idle | restoring | ready | degraded | disabled
  tableRestoreStatus: {
    users: 'pending',
    orders: 'pending',
    vouchers: 'pending',
    extended: 'disabled',
  },
  lastRestoreAt: null,
  lastRestoreError: null,
  restoreDegradedSince: null,
  restoreAttempts: 0,
  lastRestoredCounts: { users: 0, vouchers: 0, orders: 0, extended: 0 },
  metrics: {
    enqueuedTotal: 0,
    succeededTotal: 0,
    failedTotal: 0,
    retriedTotal: 0,
    droppedOverflowTotal: 0,
    consecutiveFailures: 0,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastError: null,
    totalLatencyMs: 0,
    completedLatencyCount: 0,
  },
}

const pendingQueue = []
const queuedKeys = new Set()
let workerPromise = null
let retryTimer = null
let activeRunPromise = null

export function setSupabaseRestoreState(patch = {}) {
  Object.assign(syncState, patch)
  if (patch.tableRestoreStatus) {
    syncState.tableRestoreStatus = { ...syncState.tableRestoreStatus, ...patch.tableRestoreStatus }
  }
}

export function isSupabaseRestoreDegraded() {
  return syncState.restoreStatus === 'degraded' || syncState.restoreStatus === 'restoring'
}

export function getSupabaseSyncStatus() {
  const avgLatencyMs =
    syncState.metrics.completedLatencyCount > 0
      ? Math.round(syncState.metrics.totalLatencyMs / syncState.metrics.completedLatencyCount)
      : 0

  return {
    restoreStatus: syncState.restoreStatus,
    tableRestoreStatus: { ...syncState.tableRestoreStatus },
    lastRestoreAt: syncState.lastRestoreAt,
    lastRestoreError: syncState.lastRestoreError,
    restoreDegradedSince: syncState.restoreDegradedSince,
    restoreAttempts: syncState.restoreAttempts,
    lastRestoredCounts: { ...syncState.lastRestoredCounts },
    queueDepth: pendingQueue.length,
    metrics: {
      enqueuedTotal: syncState.metrics.enqueuedTotal,
      succeededTotal: syncState.metrics.succeededTotal,
      failedTotal: syncState.metrics.failedTotal,
      retriedTotal: syncState.metrics.retriedTotal,
      droppedOverflowTotal: syncState.metrics.droppedOverflowTotal,
      consecutiveFailures: syncState.metrics.consecutiveFailures,
      lastSuccessAt: syncState.metrics.lastSuccessAt,
      lastFailureAt: syncState.metrics.lastFailureAt,
      lastError: syncState.metrics.lastError,
      avgLatencyMs,
    },
  }
}

function recordSyncSuccess(durationMs) {
  syncState.metrics.succeededTotal += 1
  syncState.metrics.consecutiveFailures = 0
  syncState.metrics.lastSuccessAt = new Date().toISOString()
  syncState.metrics.totalLatencyMs += Math.max(0, durationMs)
  syncState.metrics.completedLatencyCount += 1
}

function recordSyncFailure(errMsg, durationMs, { isOrderCritical = false, label = 'supabase' } = {}) {
  const cleanErr = redactSecretsInText(String(errMsg || 'Unknown Supabase error')).slice(0, 300)
  syncState.metrics.failedTotal += 1
  syncState.metrics.consecutiveFailures += 1
  syncState.metrics.lastFailureAt = new Date().toISOString()
  syncState.metrics.lastError = cleanErr
  syncState.metrics.totalLatencyMs += Math.max(0, durationMs)
  syncState.metrics.completedLatencyCount += 1

  if (isOrderCritical || syncState.metrics.consecutiveFailures >= 3) {
    notifyOwnerCriticalIssue({
      key: isOrderCritical ? `supabase_order_${label}` : 'supabase_consecutive_fail',
      title: isOrderCritical
        ? `Đồng bộ đơn lên Supabase thất bại (${label})`
        : `Supabase lỗi đồng bộ liên tiếp (${syncState.metrics.consecutiveFailures} lần)`,
      message: `Lỗi gần nhất: ${cleanErr}. Hãy kiểm tra trạng thái Supabase project hoặc quota 500MB.`,
      severity: 'HIGH',
    }).catch(() => {})
  }
}

function computeSyncDelayMs(attempt) {
  const exp = Math.min(MAX_BACKOFF_MS, 1000 * Math.pow(2, attempt))
  const jitter = Math.floor(Math.random() * 500)
  return Math.min(MAX_BACKOFF_MS, exp + jitter)
}

function scheduleNextRetry(delayMs) {
  if (retryTimer) clearTimeout(retryTimer)
  retryTimer = setTimeout(() => {
    retryTimer = null
    startWorkerIfNeeded()
  }, Math.max(100, delayMs))
  if (retryTimer.unref) retryTimer.unref()
}

function startWorkerIfNeeded() {
  if (workerPromise || pendingQueue.length === 0) return
  if (isNodeTestRunner() || isAutomatedTestEnvironment()) {
    pendingQueue.length = 0
    queuedKeys.clear()
    return
  }

  workerPromise = (async () => {
    while (pendingQueue.length > 0) {
      const now = Date.now()
      const idx = pendingQueue.findIndex((item) => item.nextRunAt <= now)
      if (idx === -1) {
        const soonest = Math.min(...pendingQueue.map((i) => i.nextRunAt))
        scheduleNextRetry(soonest - now)
        break
      }

      const [task] = pendingQueue.splice(idx, 1)
      queuedKeys.delete(task.key)
      const started = Date.now()

      try {
        activeRunPromise = Promise.resolve(task.fn())
        const res = await activeRunPromise
        activeRunPromise = null
        const duration = Date.now() - started

        if (res === true || res?.ok === true || res?.skipped === true) {
          if (res?.skipped !== true) recordSyncSuccess(duration)
          continue
        }

        const errMsg = res?.error || 'Supabase write returned false'
        if (task.attempts + 1 < MAX_RETRY_ATTEMPTS) {
          task.attempts += 1
          task.nextRunAt = Date.now() + computeSyncDelayMs(task.attempts)
          syncState.metrics.retriedTotal += 1
          if (!queuedKeys.has(task.key) && pendingQueue.length < MAX_QUEUE_SIZE) {
            pendingQueue.push(task)
            queuedKeys.add(task.key)
          }
        } else {
          recordSyncFailure(errMsg, duration, {
            isOrderCritical: task.isOrderCritical,
            label: task.label,
          })
        }
      } catch (err) {
        activeRunPromise = null
        const duration = Date.now() - started
        const errMsg = err?.message || String(err)
        if (task.attempts + 1 < MAX_RETRY_ATTEMPTS) {
          task.attempts += 1
          task.nextRunAt = Date.now() + computeSyncDelayMs(task.attempts)
          syncState.metrics.retriedTotal += 1
          if (!queuedKeys.has(task.key) && pendingQueue.length < MAX_QUEUE_SIZE) {
            pendingQueue.push(task)
            queuedKeys.add(task.key)
          }
        } else {
          recordSyncFailure(errMsg, duration, {
            isOrderCritical: task.isOrderCritical,
            label: task.label,
          })
        }
      }
    }
  })().finally(() => {
    workerPromise = null
  })
}

/**
 * Đưa tác vụ ghi Supabase vào hàng đợi có khử trùng theo khóa và retry giới hạn.
 */
export function enqueueSupabaseWrite({ key, label = 'supabase', isOrderCritical = false, fn, allowInTest = false }) {
  if (typeof fn !== 'function') return false
  const inTest = isNodeTestRunner() || isAutomatedTestEnvironment()
  // allowInTest chỉ dùng cho bài test hồi quy hàng đợi: xếp hàng nhưng KHÔNG chạy worker/mạng thật
  if (inTest && !allowInTest) return false
  if (!inTest && !isSupabaseConfigured()) return false
  const holdOnly = inTest && allowInTest

  const dedupKey = String(key || `${label}_${Date.now()}`)
  if (queuedKeys.has(dedupKey)) {
    const existing = pendingQueue.find((item) => item.key === dedupKey)
    if (existing) {
      existing.fn = fn
      existing.attempts = 0
      existing.nextRunAt = Date.now()
      if (!holdOnly) startWorkerIfNeeded()
    }
    return true
  }

  if (pendingQueue.length >= MAX_QUEUE_SIZE) {
    // Ưu tiên loại tác vụ phụ (không phải đơn hàng) cũ nhất; chỉ loại đơn hàng khi toàn bộ hàng đợi đều là đơn hàng.
    let evictIdx = pendingQueue.findIndex((item) => !item.isOrderCritical)
    const evictingCritical = evictIdx === -1
    if (evictIdx === -1) evictIdx = 0
    const [evicted] = pendingQueue.splice(evictIdx, 1)
    if (evicted) queuedKeys.delete(evicted.key)
    syncState.metrics.droppedOverflowTotal += 1
    if (evictingCritical && evicted) {
      notifyOwnerCriticalIssue({
        key: 'supabase_queue_overflow',
        title: 'Hàng đợi đồng bộ Supabase bị tràn',
        message: `Đã buộc loại bỏ tác vụ đồng bộ đơn hàng "${evicted.label}" do hàng đợi đầy (${MAX_QUEUE_SIZE}). Cần kiểm tra kết nối Supabase.`,
        severity: 'HIGH',
      }).catch(() => {})
    }
  }

  queuedKeys.add(dedupKey)
  pendingQueue.push({
    key: dedupKey,
    label,
    isOrderCritical,
    fn,
    attempts: 0,
    nextRunAt: Date.now(),
    firstEnqueuedAt: Date.now(),
  })
  syncState.metrics.enqueuedTotal += 1
  if (!holdOnly) startWorkerIfNeeded()
  return true
}

/** Chỉ dùng cho test: xem trạng thái hàng đợi. */
export function __getSupabaseQueueSnapshotForTests() {
  return { length: pendingQueue.length, keys: [...queuedKeys], pendingKeys: pendingQueue.map((i) => i.key) }
}

/** Chỉ dùng cho test: xóa sạch hàng đợi. */
export function __resetSupabaseQueueForTests() {
  pendingQueue.length = 0
  queuedKeys.clear()
}

/**
 * Đợi xả hàng đợi ghi Supabase khi server nhận SIGTERM/SIGINT.
 */
export async function flushSupabaseSyncQueue(timeoutMs = 12000) {
  if (retryTimer) {
    clearTimeout(retryTimer)
    retryTimer = null
  }
  const deadline = Date.now() + timeoutMs
  for (const item of pendingQueue) {
    item.nextRunAt = Date.now()
  }
  startWorkerIfNeeded()

  while ((workerPromise || activeRunPromise || pendingQueue.length > 0) && Date.now() < deadline) {
    if (workerPromise) {
      await Promise.race([
        workerPromise,
        new Promise((resolve) => setTimeout(resolve, Math.max(50, deadline - Date.now()))),
      ])
    } else if (pendingQueue.length > 0) {
      for (const item of pendingQueue) {
        item.nextRunAt = Date.now()
      }
      startWorkerIfNeeded()
      await new Promise((resolve) => setTimeout(resolve, 100))
    } else {
      break
    }
  }
  return { remainingQueue: pendingQueue.length }
}

/**
 * Đọc toàn bộ dữ liệu từ bảng Supabase bằng phân trang .range() để tránh cắt cụt 1000 dòng của PostgREST.
 */
export async function paginatedSupabaseSelect(
  client,
  table,
  { select = '*', orderBy = 'updated_at', secondaryOrderBy = null, ascending = true, pageSize = 500, eqFilters = null } = {}
) {
  const rows = []
  let from = 0

  while (true) {
    let query = client.from(table).select(select)
    if (eqFilters && typeof eqFilters === 'object') {
      for (const [col, val] of Object.entries(eqFilters)) {
        query = query.eq(col, val)
      }
    }
    if (orderBy) {
      query = query.order(orderBy, { ascending })
    }
    if (secondaryOrderBy) {
      query = query.order(secondaryOrderBy, { ascending: true })
    }
    const { data, error } = await query.range(from, from + pageSize - 1)
    if (error) {
      return { data: rows, error }
    }
    if (!Array.isArray(data) || data.length === 0) {
      break
    }
    rows.push(...data)
    if (data.length < pageSize) {
      break
    }
    from += pageSize
  }

  return { data: rows, error: null }
}
