import fs from 'fs'
import path from 'path'
import os from 'os'
import { fileURLToPath } from 'url'
import { getSupabase } from './supabaseClient.js'
import { upsertOrderToDb, getOrderFromDb, deleteOrderFromDb, getDb } from './accountDb.js'
import { handleOrderDeliveredHook, handleOrderCancelledHook } from './loyalty/orderHook.js'
import { isAutomatedTestEnvironment, isNodeTestRunner } from './emailRecipientGuard.js'
import { enqueueSupabaseWrite, paginatedSupabaseSelect } from './supabaseSync.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const DEFAULT_DATA_DIR = path.resolve(__dirname, '../data')
const DATA_DIR = String(process.env.DATA_DIR || '').trim()
  ? path.resolve(String(process.env.DATA_DIR).trim())
  : DEFAULT_DATA_DIR
const isTestEnv = isNodeTestRunner() || isAutomatedTestEnvironment()

// Mã đơn tổng hợp do bộ test/smoke tạo ra: không bao giờ được đồng bộ lên hoặc khôi phục từ dữ liệu thật.
const SYNTHETIC_TEST_ORDER_ID_RE = /^(?:QNS-(?:TEST|VTTEST|ORDER-CYCLE|REV|SMOKE|E2E)-|TEST_PING_)/i
export function isSyntheticTestOrderId(orderId) {
  return SYNTHETIC_TEST_ORDER_ID_RE.test(String(orderId || '').trim())
}

function resolveTestSafeFilePath(envVarValue, defaultProdName, defaultTestName) {
  const raw = String(envVarValue || '').trim()
  if (isTestEnv) {
    if (raw) {
      const resolved = path.resolve(raw)
      const isInsideRealDataDir =
        resolved === DATA_DIR ||
        resolved.startsWith(DATA_DIR + path.sep) ||
        resolved === DEFAULT_DATA_DIR ||
        resolved.startsWith(DEFAULT_DATA_DIR + path.sep)
      if (!isInsideRealDataDir) return resolved
    }
    const isolatedDir =
      globalThis.__QNS_TEST_ISOLATION_DIR ||
      (globalThis.__QNS_TEST_ISOLATION_DIR = path.join(
        os.tmpdir(),
        `qns-test-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      ))
    return path.join(isolatedDir, defaultTestName)
  }
  return raw ? path.resolve(raw) : path.join(DATA_DIR, defaultProdName)
}

export async function syncOrderToSupabase(order, options = {}) {
  const { clientOverride = null } = options
  if (!order) return false
  if (!clientOverride && (isNodeTestRunner() || isAutomatedTestEnvironment())) return false
  try {
    const client = clientOverride || getSupabase()
    if (!client) return false
    const id = String(order.orderId || order.id || '').trim()
    if (!id) return false
    if (!isNodeTestRunner() && !isAutomatedTestEnvironment() && isSyntheticTestOrderId(id)) return false

    const shippingAddressStr =
      typeof order.shippingAddress === 'string' && order.shippingAddress.trim()
        ? order.shippingAddress.trim()
        : order.shipping?.fullAddress
          ? String(order.shipping.fullAddress).trim()
          : JSON.stringify(order.shipping || order.shippingAddress || {})

    // Không đẩy ảnh chứng từ base64 (~6.7MB/đơn) lên Supabase: tránh đầy 500MB & timeout khôi phục khởi động
    const { paymentProofBackup: _omitProofBackup, ...safeRawOrder } = order

    const payload = {
      id,
      order_id: id,
      customer_name: String(order.customer?.fullName || order.customerName || 'Khách hàng'),
      customer_phone: String(order.customer?.phone || order.customerPhone || ''),
      customer_email: order.customer?.email || order.customerEmail || null,
      shipping_address: shippingAddressStr,
      items: Array.isArray(order.items) ? order.items : [],
      subtotal: Number(order.subtotal ?? order.total ?? 0),
      discount_amount: Number(order.discount ?? order.discountAmount ?? 0),
      shipping_fee: Number(order.shippingFee ?? 0),
      total: Number(order.total ?? 0),
      payment_method: order.payment?.method || order.paymentMethod || 'COD',
      payment_status: order.payment?.status || order.paymentStatus || 'PENDING',
      order_status: order.status || 'PENDING',
      tracking_code: order.trackingCode || null,
      notes: order.note ?? order.notes ?? '',
      metadata: {
        voucherCode: order.voucherCode || null,
        deliveryOption: order.deliveryOption || 'COMBINED',
        isMixedPreOrder: Boolean(order.isMixedPreOrder),
        baseShippingFee: Number(order.baseShippingFee ?? 0),
        splitShippingFee: Number(order.splitShippingFee ?? 0),
        tierDiscountPercent: Number(order.tierDiscountPercent ?? 0),
        tierDiscountAmount: Number(order.tierDiscountAmount ?? 0),
        voucherDiscount: Number(order.voucherDiscount ?? 0),
        bankTransferDiscount: Number(order.bankTransferDiscount ?? 0),
        hasPreOrder: Boolean(order.hasPreOrder),
        paymentProofUrl: order.payment?.proofImageUrl || null,
        paymentProofUploadedAt: order.payment?.proofUploadedAt || null,
        rawOrder: safeRawOrder,
      },
      created_at: order.createdAt || order.orderDate || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    // Lưu ý: @supabase/supabase-js trả về PostgrestFilterBuilder (thenable, KHÔNG có .catch()),
    // nên bắt buộc dùng await bên trong try/catch thay vì chuỗi .upsert(...).catch(...)
    const result = await client.from('orders').upsert(payload, { onConflict: 'id' })
    if (result?.error) {
      console.warn(`⚠️ [SUPABASE SYNC] Lỗi đồng bộ đơn ${id}:`, result.error.message || result.error)
      return false
    }
    return true
  } catch (err) {
    console.warn('⚠️ [SUPABASE SYNC] Ngoại lệ khi chuẩn bị đồng bộ đơn:', err?.message || err)
    return false
  }
}

function mapSupabaseRowToOrder(row) {
  const orderId = String(row?.order_id || row?.id || '').trim()
  if (!orderId) return null

  const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {}
  const baseRaw = meta.rawOrder && typeof meta.rawOrder === 'object' ? meta.rawOrder : null

  return baseRaw
    ? {
        ...baseRaw,
        orderId,
        status: row.order_status || baseRaw.status || 'PENDING',
        trackingCode: row.tracking_code || baseRaw.trackingCode || null,
        payment: {
          ...(baseRaw.payment || {}),
          method: row.payment_method || baseRaw.payment?.method || 'COD',
          status: row.payment_status || baseRaw.payment?.status || 'PENDING',
          proofImageUrl: meta.paymentProofUrl || baseRaw.payment?.proofImageUrl || null,
          proofUploadedAt: meta.paymentProofUploadedAt || baseRaw.payment?.proofUploadedAt || null,
        },
        updatedAt: row.updated_at || baseRaw.updatedAt || new Date().toISOString(),
      }
    : {
        orderId,
        createdAt: row.created_at || new Date().toISOString(),
        orderDate: row.created_at || new Date().toISOString(),
        updatedAt: row.updated_at || row.created_at || new Date().toISOString(),
        status: row.order_status || 'PENDING',
        trackingCode: row.tracking_code || null,
        customer: {
          fullName: row.customer_name || 'Khách hàng',
          phone: row.customer_phone || '',
          email: row.customer_email || '',
        },
        shipping: {
          fullAddress: row.shipping_address || '',
          address: row.shipping_address || '',
        },
        items: Array.isArray(row.items) ? row.items : [],
        subtotal: Number(row.subtotal ?? 0),
        discount: Number(row.discount_amount ?? 0),
        shippingFee: Number(row.shipping_fee ?? 0),
        baseShippingFee: Number(meta.baseShippingFee ?? row.shipping_fee ?? 0),
        splitShippingFee: Number(meta.splitShippingFee ?? 0),
        tierDiscountPercent: Number(meta.tierDiscountPercent ?? 0),
        tierDiscountAmount: Number(meta.tierDiscountAmount ?? 0),
        voucherDiscount: Number(meta.voucherDiscount ?? 0),
        bankTransferDiscount: Number(meta.bankTransferDiscount ?? 0),
        voucherCode: meta.voucherCode || null,
        deliveryOption: meta.deliveryOption || 'COMBINED',
        isMixedPreOrder: Boolean(meta.isMixedPreOrder),
        hasPreOrder: Boolean(meta.hasPreOrder),
        total: Number(row.total ?? 0),
        note: row.notes || '',
        payment: {
          method: row.payment_method || 'COD',
          status: row.payment_status || 'PENDING',
          proofImageUrl: meta.paymentProofUrl || null,
          proofUploadedAt: meta.paymentProofUploadedAt || null,
        },
      }
}

/**
 * Tra cứu đơn hàng trực tiếp trên Supabase khi khôi phục khởi động bị degraded (chống trả 404 sai).
 */
export async function fetchOrderFromSupabaseById(orderId) {
  if (!orderId || isNodeTestRunner() || isAutomatedTestEnvironment()) {
    return { order: null, error: null }
  }
  try {
    const client = getSupabase()
    if (!client) return { order: null, error: 'supabase_unconfigured' }

    const cleanId = String(orderId).trim()
    const { data, error } = await client
      .from('orders')
      .select('*')
      .eq('order_id', cleanId)
      .maybeSingle()

    if (error) {
      return { order: null, error: error.message || 'supabase_query_error' }
    }
    if (!data) {
      return { order: null, error: null }
    }
    const order = mapSupabaseRowToOrder(data)
    if (order) {
      ordersMap.set(order.orderId, order)
      try {
        upsertOrderToDb(order)
      } catch {}
    }
    return { order, error: null }
  } catch (err) {
    return { order: null, error: err?.message || 'supabase_fetch_exception' }
  }
}

/**
 * Khôi phục toàn bộ đơn hàng từ Supabase Cloud về bộ nhớ & SQLite (phân trang .range(), sắp xếp theo updated_at).
 */
export async function syncOrdersFromSupabaseDetailed() {
  if (isNodeTestRunner() || isAutomatedTestEnvironment()) {
    return { ok: true, count: 0, skipped: true }
  }
  try {
    const client = getSupabase()
    if (!client) {
      return { ok: false, count: 0, error: 'Supabase chưa cấu hình' }
    }

    const { data, error } = await paginatedSupabaseSelect(client, 'orders', {
      orderBy: 'updated_at',
      secondaryOrderBy: 'id',
      ascending: true,
      pageSize: 100,
    })

    if (error) {
      console.warn('⚠️ [SUPABASE SYNC] Lỗi tải orders từ Supabase:', error.message)
      return { ok: false, count: 0, error: error.message || 'Supabase query failed' }
    }
    if (!Array.isArray(data) || data.length === 0) {
      return { ok: true, count: 0 }
    }

    const db = getDb()
    const toPersist = []

    for (const row of data) {
      const restoredOrder = mapSupabaseRowToOrder(row)
      if (!restoredOrder) continue
      if (!isTestEnv && isSyntheticTestOrderId(restoredOrder.orderId)) continue

      const existing = ordersMap.get(restoredOrder.orderId)
      const existingTime = existing?.updatedAt ? new Date(existing.updatedAt).getTime() : 0
      const remoteTime = restoredOrder.updatedAt ? new Date(restoredOrder.updatedAt).getTime() : 0

      if (!existing || remoteTime >= existingTime) {
        ordersMap.set(restoredOrder.orderId, restoredOrder)
        toPersist.push(restoredOrder)
      }
    }

    if (toPersist.length > 0) {
      try {
        const persistBatch = db.transaction((orders) => {
          for (const ord of orders) {
            try {
              upsertOrderToDb(ord, db)
            } catch {}
          }
        })
        persistBatch(toPersist)
      } catch {}

      for (const restoredOrder of toPersist) {
        if (restoredOrder.status === 'DELIVERED') {
          try {
            Promise.resolve(handleOrderDeliveredHook(restoredOrder)).catch(() => {})
          } catch {}
        }
      }

      try {
        saveToDisk()
      } catch {}
    }
    return { ok: true, count: toPersist.length }
  } catch (err) {
    const errMsg = err?.message || String(err)
    console.warn('⚠️ [SUPABASE SYNC] Ngoại lệ khi khôi phục orders từ Supabase:', errMsg)
    return { ok: false, count: 0, error: errMsg }
  }
}

export async function syncOrdersFromSupabase() {
  const res = await syncOrdersFromSupabaseDetailed()
  return res.count || 0
}

const STORE_FILE = resolveTestSafeFilePath(process.env.ORDER_STORE_FILE, 'orders_store.json', 'orders_store.test.json')
const TX_FILE = resolveTestSafeFilePath(process.env.TX_STORE_FILE, 'processed_tx.json', 'processed_tx.test.json')

// Ensure target directory exists (test mode luôn nằm ngoài server/data)
for (const targetDir of new Set([path.dirname(STORE_FILE), path.dirname(TX_FILE)])) {
  if (!fs.existsSync(targetDir)) {
    try {
      fs.mkdirSync(targetDir, { recursive: true })
    } catch (e) {
      console.warn('Cannot create data directory:', e.message)
    }
  }
}

// In-memory maps synced with JSON
const ordersMap = new Map()
const processedTxSet = new Set()

// Load initial data from disk
function loadFromDisk() {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const data = JSON.parse(fs.readFileSync(STORE_FILE, 'utf-8') || '[]')
      if (Array.isArray(data)) {
        const validOrders = []
        data.forEach((order) => {
          if (order && order.orderId) {
            if (!isTestEnv && isSyntheticTestOrderId(order.orderId)) return
            ordersMap.set(order.orderId, order)
            validOrders.push(order)
          }
        })
        if (validOrders.length > 0) {
          try {
            const db = getDb()
            const syncAll = db.transaction((orders) => {
              for (const ord of orders) {
                try {
                  upsertOrderToDb(ord, db)
                } catch {}
              }
            })
            syncAll(validOrders)
          } catch {}
        }
      }
      console.log(`📦 [PERSISTENCE] Đã khôi phục ${ordersMap.size} đơn hàng từ disk và đồng bộ vào Database SQLite.`)
    }
  } catch (err) {
    console.warn('⚠️ Lỗi đọc orders_store.json:', err.message)
  }

  try {
    if (fs.existsSync(TX_FILE)) {
      const txs = JSON.parse(fs.readFileSync(TX_FILE, 'utf-8') || '[]')
      if (Array.isArray(txs)) {
        txs.forEach((tx) => processedTxSet.add(tx))
      }
    }
  } catch (err) {
    console.warn('⚠️ Lỗi đọc processed_tx.json:', err.message)
  }
}

function atomicWriteFileSync(targetFile, data) {
  const tmpFile = `${targetFile}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
  try {
    fs.writeFileSync(tmpFile, data, 'utf-8')
    let renamed = false
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        fs.renameSync(tmpFile, targetFile)
        renamed = true
        break
      } catch (err) {
        if (err.code === 'EPERM' || err.code === 'EBUSY') {
          try {
            fs.copyFileSync(tmpFile, targetFile)
            fs.unlinkSync(tmpFile)
            renamed = true
            break
          } catch {}
        }
      }
    }
    if (!renamed) {
      fs.writeFileSync(targetFile, data, 'utf-8')
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile)
      } catch {}
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile)
    } catch {}
    console.error(`🚨 [CRITICAL PERSISTENCE] Lỗi ghi file ${targetFile}:`, err.message)
    throw err
  }
}

// Flush to disk atomically
function saveToDisk() {
  const ordersArray = Array.from(ordersMap.values())
  atomicWriteFileSync(STORE_FILE, JSON.stringify(ordersArray, null, 2))
}

function saveTxToDisk() {
  const txArray = Array.from(processedTxSet.values())
  atomicWriteFileSync(TX_FILE, JSON.stringify(txArray, null, 2))
}

// Initial load
loadFromDisk()

export const orderPersistence = {
  get(orderId) {
    if (!orderId) return null
    let order = ordersMap.get(orderId)
    if (!order) {
      order = getOrderFromDb(orderId)
      if (order) {
        ordersMap.set(orderId, order)
      }
    }
    return order || null
  },

  set(orderId, order) {
    if (!orderId || !order) return
    const existing = ordersMap.get(orderId)
    if (existing) {
      // BẢO VỆ NỘI DUNG ĐƠN HÀNG: Giữ lại danh sách items nếu cập nhật mới bị thiếu hoặc rỗng
      if ((!Array.isArray(order.items) || order.items.length === 0) && Array.isArray(existing.items) && existing.items.length > 0) {
        order.items = existing.items
      }
      if (!order.customer && existing.customer) order.customer = existing.customer
      if (!order.shipping && existing.shipping) order.shipping = existing.shipping
      if (existing.status === 'DELIVERED' && order.status !== 'DELIVERED') {
        // Đơn hàng đã giao thành công được bảo lưu trạng thái cuối cùng
        order.status = 'DELIVERED'
      }
    }
    ordersMap.set(orderId, order)
    saveToDisk()
    enqueueSupabaseWrite({
      key: `order:${orderId}`,
      label: orderId,
      isOrderCritical: true,
      fn: async () => ({ ok: await syncOrderToSupabase(order) }),
    })
    upsertOrderToDb(order)

    // Loyalty Order Status Hooks (Idempotent, an toàn khi tắt cờ)
    if (order.status === 'DELIVERED') {
      try {
        handleOrderDeliveredHook(order)
      } catch (err) {
        console.error('⚠️ [LOYALTY HOOK ERROR]', err.message)
      }
    } else if (order.status === 'CANCELLED') {
      try {
        handleOrderCancelledHook(order)
      } catch (err) {
        console.error('⚠️ [LOYALTY CANCEL HOOK ERROR]', err.message)
      }
    }
  },

  setBatch(orders) {
    if (!Array.isArray(orders) || orders.length === 0) return
    let changed = false
    orders.forEach((order) => {
      const id = order?.orderId || order?.id
      if (id && order) {
        const existing = ordersMap.get(id)
        if (existing) {
          if ((!Array.isArray(order.items) || order.items.length === 0) && Array.isArray(existing.items) && existing.items.length > 0) {
            order.items = existing.items
          }
          if (!order.customer && existing.customer) order.customer = existing.customer
          if (!order.shipping && existing.shipping) order.shipping = existing.shipping
          if (existing.status === 'DELIVERED' && order.status !== 'DELIVERED') {
            order.status = 'DELIVERED'
          }
        }
        ordersMap.set(id, order)
        enqueueSupabaseWrite({
          key: `order:${id}`,
          label: id,
          isOrderCritical: true,
          fn: async () => ({ ok: await syncOrderToSupabase(order) }),
        })
        upsertOrderToDb(order)

        if (order.status === 'DELIVERED') {
          try {
            handleOrderDeliveredHook(order)
          } catch (err) {
            console.error('⚠️ [LOYALTY BATCH HOOK ERROR]', err.message)
          }
        } else if (order.status === 'CANCELLED') {
          try {
            handleOrderCancelledHook(order)
          } catch (err) {
            console.error('⚠️ [LOYALTY BATCH CANCEL HOOK ERROR]', err.message)
          }
        }
        changed = true
      }
    })
    if (changed) {
      saveToDisk()
    }
  },

  has(orderId) {
    return ordersMap.has(orderId)
  },

  delete(orderId) {
    const existing = ordersMap.get(orderId)
    // CHẶN TUYỆT ĐỐI: Không cho phép xóa đơn hàng của khách khi đã giao hàng thành công hoặc đang giao
    if (existing && (existing.status === 'DELIVERED' || existing.status === 'SHIPPED')) {
      console.warn(`🚨 [BẢO VỆ ĐƠN HÀNG] Từ chối xóa đơn hàng #${orderId} (Trạng thái: ${existing.status}). Nội dung đơn hàng của khách được lưu trữ vĩnh viễn!`)
      return false
    }
    const res = ordersMap.delete(orderId)
    if (res) {
      enqueueSupabaseWrite({
        key: `order_delete:${orderId}`,
        label: `delete:${orderId}`,
        isOrderCritical: true,
        fn: async () => {
          const client = getSupabase()
          if (!client) return { ok: true, skipped: true }
          const { error } = await client.from('orders').delete().eq('order_id', String(orderId))
          return error ? { ok: false, error: error.message } : { ok: true }
        },
      })
    }
    try {
      deleteOrderFromDb(orderId)
    } catch {}
    if (res) saveToDisk()
    return res
  },

  values() {
    return ordersMap.values()
  },

  getAll() {
    return Array.from(ordersMap.values()).filter((order) => {
      const isCancelled = String(order?.status || '').toUpperCase() === 'CANCELLED'
      const isExpired = String(order?.paymentStatus || '').toUpperCase() === 'EXPIRED_TIMEOUT' ||
                        String(order?.payment?.status || '').toUpperCase() === 'EXPIRED_TIMEOUT'
      return !isCancelled && !isExpired
    })
  },

  findByQuery(query) {
    if (!query) return []
    const q = String(query).trim().toLowerCase()
    const cleanPhone = q.replace(/[^0-9]/g, '')

    return Array.from(ordersMap.values()).filter((order) => {
      const matchId = order.orderId?.toLowerCase().includes(q)
      const customerPhone = order.customer?.phone?.replace(/[^0-9]/g, '') || ''
      const matchPhone = cleanPhone && customerPhone.includes(cleanPhone)
      const matchName = order.customer?.fullName?.toLowerCase().includes(q)
      return matchId || matchPhone || matchName
    })
  },

  isTxProcessed(txId) {
    return processedTxSet.has(String(txId))
  },

  addProcessedTx(txId) {
    processedTxSet.add(String(txId))
    saveTxToDisk()
  },

  getStoreFilePath() {
    return STORE_FILE
  },

  purgeOrdersByPattern(predicate) {
    let deletedCount = 0
    for (const [id, order] of ordersMap.entries()) {
      if (predicate(order)) {
        ordersMap.delete(id)
        deletedCount++
      }
    }
    if (deletedCount > 0) {
      saveToDisk()
    }
    return deletedCount
  },
}
