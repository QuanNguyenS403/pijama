import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { runEnterpriseMigrations } from '../server/lib/schemaMigration.js'
import { registerEnterpriseAuthEndpoints } from '../server/lib/enterpriseAuthEndpoints.js'
import { registerAuthEndpoints } from '../server/lib/authEndpoints.js'
import { customerSessionMiddleware } from '../server/lib/customerSessionMiddleware.js'
import { getDb } from '../server/lib/accountDb.js'
import { orderPersistence } from '../server/lib/orderPersistence.js'
import { handleOrderSubmit } from '../server/apiHandler.js'
import {
  formatAdminOrder,
  handleAdminOrderAction,
  handleSyncBatchOrders,
} from '../server/lib/adminOrdersHandler.js'
import { getOrderPaymentStatus } from '../server/lib/paymentWebhook.js'

function createMemoryStorage() {
  const store = new Map()
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(String(k), String(v)),
    removeItem: (k) => store.delete(String(k)),
    clear: () => store.clear(),
  }
}

function createEventTargetWindow() {
  const listeners = new Map()
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(fn)
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn)
    },
    dispatchEvent(evt) {
      const set = listeners.get(evt?.type)
      if (set) {
        for (const fn of Array.from(set)) {
          try {
            fn(evt)
          } catch {}
        }
      }
      return true
    },
  }
}

class MockCustomEvent {
  constructor(type, init = {}) {
    this.type = type
    this.detail = init.detail ?? null
  }
}

function buildValidOrderPayload({
  orderId,
  fullName = 'Quân Nguyễn',
  phone = '0981753082',
  email = 'quan.sync.test@example.com',
  paymentMethod = 'COD',
} = {}) {
  const nowIso = new Date().toISOString()
  const unitPrice = 498000
  const shippingFee = 10000
  const isBank = paymentMethod === 'BANK_TRANSFER'
  const bankDiscount = isBank ? Math.round(unitPrice * 0.1) : 0
  const total = unitPrice - bankDiscount + shippingFee

  return {
    orderId,
    createdAt: nowIso,
    orderDate: nowIso,
    orderDateVN: '11:53 06/12/2026',
    status: isBank ? 'AWAITING_PAYMENT' : 'PENDING',
    customer: { fullName, phone, email },
    shipping: {
      address: '622 Minh Khai',
      ward: 'Phường Vĩnh Tuy',
      district: 'Hai Bà Trưng',
      city: 'Hà Nội',
      fullAddress: '622 Minh Khai, Phường Vĩnh Tuy, Hai Bà Trưng, Hà Nội',
    },
    items: [
      {
        productId: 'galaxia-set',
        slug: 'galaxia-set',
        productName: 'GALAXIA SET',
        variant: 'Caro Navy | Size S',
        color: 'Caro Navy',
        size: 'S',
        quantity: 1,
        unitPrice,
        totalPrice: unitPrice,
        image: '/images/galaxia-navy.jpg',
      },
    ],
    subtotal: unitPrice,
    shippingFee,
    baseShippingFee: shippingFee,
    splitShippingFee: 0,
    discount: bankDiscount,
    bankTransferDiscount: bankDiscount,
    voucherDiscount: 0,
    tierDiscountPercent: 0,
    tierDiscountAmount: 0,
    total,
    payment: {
      method: paymentMethod,
      methodLabel: isBank ? 'Chuyển khoản' : 'Thanh toán khi nhận hàng (COD)',
      status: isBank ? 'AWAITING_PAYMENT' : 'UNPAID',
    },
    carrier: 'Viettel Post',
    note: '',
  }
}

describe('Order History Retention, Count Consistency & Admin Status Sync Suite', () => {
  let app
  let server
  let baseUrl
  let orderSync
  let apiClientMod
  let originalFetch
  let originalWindow
  let originalLocalStorage
  let originalSessionStorage
  let originalCustomEvent
  const createdOrderIds = []

  before(async () => {
    process.env.AUTH_TEST_MODE = 'true'
    const db = getDb()
    runEnterpriseMigrations(db)

    app = express()
    app.use(express.json())
    app.use(customerSessionMiddleware)
    registerEnterpriseAuthEndpoints(app)
    registerAuthEndpoints(app)

    app.post('/api/orders/sync-batch', async (req, res) => {
      const result = await handleSyncBatchOrders(req.body?.orderIds)
      const { status: st, ...payload } = result || {}
      return res.status(Number(st) || 200).json(payload)
    })

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`
        resolve()
      })
    })

    originalFetch = global.fetch
    originalWindow = global.window
    originalLocalStorage = global.localStorage
    originalSessionStorage = global.sessionStorage
    originalCustomEvent = global.CustomEvent

    global.window = createEventTargetWindow()
    global.localStorage = createMemoryStorage()
    global.sessionStorage = createMemoryStorage()
    global.CustomEvent = MockCustomEvent

    orderSync = await import('../src/lib/orderSync.js')
    apiClientMod = await import('../src/lib/apiClient.js')
  })

  beforeEach(() => {
    global.localStorage.clear()
    global.sessionStorage.clear()
    apiClientMod.clearAccessToken()
    global.fetch = (input, init) => {
      const urlStr = typeof input === 'string' ? input : input?.url || ''
      if (urlStr.startsWith('/')) {
        return originalFetch(`${baseUrl}${urlStr}`, init)
      }
      return originalFetch(input, init)
    }
  })

  after(async () => {
    for (const id of createdOrderIds) {
      try {
        orderPersistence.purgeOrdersByPattern((o) => (o?.orderId || o?.id) === id)
      } catch {}
    }
    global.fetch = originalFetch
    global.window = originalWindow
    global.localStorage = originalLocalStorage
    global.sessionStorage = originalSessionStorage
    global.CustomEvent = originalCustomEvent
    if (server) {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('1. Đơn COD khách đặt -> Admin xác nhận -> đóng gói -> giao shipper -> giao thành công: KHÔNG mất đơn, đồng bộ trạng thái & số lượng Header === Drawer', async () => {
    const orderId = `QNS-COD-SYNC-${Date.now()}`
    createdOrderIds.push(orderId)

    const payload = buildValidOrderPayload({ orderId, paymentMethod: 'COD' })
    const submitRes = await handleOrderSubmit(payload, { fromHttpRequest: true })
    assert.equal(submitRes.status, 200)
    assert.equal(submitRes.data.success, true)
    assert.equal(submitRes.data.status, 'PENDING')
    assert.ok(submitRes.data.createdAt)

    // Client lưu đơn mới đặt
    orderSync.saveCustomerOrderLocally({
      ...payload,
      orderId,
      trackingToken: submitRes.data.trackingToken,
      createdAt: submitRes.data.createdAt,
      status: submitRes.data.status,
      paymentStatus: submitRes.data.paymentStatus,
      customer: { ...payload.customer, accountId: submitRes.data.accountId },
    })

    // Kiểm tra ban đầu: Header count === Drawer count === 1
    assert.equal(orderSync.getVisibleCustomerOrdersSync().length, 1)
    let drawerOrders = await orderSync.fetchAndSyncCustomerOrders({ forceBatchSync: true })
    assert.equal(drawerOrders.length, 1)
    assert.equal(drawerOrders[0].status, 'PENDING')

    // Admin xác nhận (CONFIRM)
    const confirmRes = await handleAdminOrderAction(orderId, { action: 'CONFIRM' })
    assert.equal(confirmRes.status, 200)
    assert.equal(confirmRes.data.order.status, 'CONFIRMED')
    orderSync.broadcastOrderUpdateClient(confirmRes.data.order)

    // Lập tức đồng bộ & không bao giờ bị trắng thông tin
    assert.equal(orderSync.getVisibleCustomerOrdersSync().length, 1)
    drawerOrders = await orderSync.fetchAndSyncCustomerOrders({ forceBatchSync: true })
    assert.equal(drawerOrders.length, 1)
    assert.equal(drawerOrders[0].status, 'CONFIRMED')
    assert.equal(drawerOrders[0].items.length, 1)
    assert.equal(drawerOrders[0].items[0].productName, 'GALAXIA SET')
    assert.equal(drawerOrders[0].customer.fullName, 'Quân Nguyễn')
    assert.equal(drawerOrders[0].shipping.fullAddress, payload.shipping.fullAddress)

    // /api/orders/status trả về orderStatus = CONFIRMED cho OrderSuccessPage COD
    const codStatusPoll = getOrderPaymentStatus(orderId)
    assert.equal(codStatusPoll.orderStatus, 'CONFIRMED')

    // Admin đóng gói (PROCESSING)
    const packRes = await handleAdminOrderAction(orderId, { action: 'PROCESSING' })
    assert.equal(packRes.status, 200)
    drawerOrders = await orderSync.fetchAndSyncCustomerOrders({ forceBatchSync: true })
    assert.equal(drawerOrders.length, 1)
    assert.equal(drawerOrders[0].status, 'PROCESSING')

    // Admin giao shipper (SHIP)
    const shipRes = await handleAdminOrderAction(orderId, {
      action: 'SHIP',
      trackingNumber: 'VTP999888777',
      carrier: 'Viettel Post',
    })
    assert.equal(shipRes.status, 200)
    drawerOrders = await orderSync.fetchAndSyncCustomerOrders({ forceBatchSync: true })
    assert.equal(drawerOrders.length, 1)
    assert.equal(drawerOrders[0].status, 'SHIPPED')
    assert.equal(drawerOrders[0].trackingCode, 'VTP999888777')

    // Admin hoàn tất giao hàng (DELIVER)
    const deliverRes = await handleAdminOrderAction(orderId, { action: 'DELIVER' })
    assert.equal(deliverRes.status, 200)
    drawerOrders = await orderSync.fetchAndSyncCustomerOrders({ forceBatchSync: true })
    assert.equal(drawerOrders.length, 1)
    assert.equal(drawerOrders[0].status, 'DELIVERED')
    assert.equal(drawerOrders[0].isDelivered, true)
    assert.equal(drawerOrders[0].items[0].productName, 'GALAXIA SET')
    assert.equal(orderSync.getVisibleCustomerOrdersSync().length, 1)
  })

  it('2. Mô phỏng lỗi 3 ảnh: Admin duyệt đơn khách lạ (QNS E2E Audit) không làm đội badge Header & Admin duyệt đơn của khách không làm trắng Drawer ngay cả khi phiên hết hạn (401)', async () => {
    const ts = Date.now()
    const email = `quan.sync.${ts}@example.com`

    // Tạo tài khoản thật cho khách hàng
    const regRes = await originalFetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.9.1.1' },
      body: JSON.stringify({ email, password: 'PasswordQNS@123', fullName: 'Quân Nguyễn' }),
    })
    const regData = await regRes.json()
    assert.equal(regRes.status, 201)
    const account = regData.user

    // Lưu tài khoản vào localStorage (giống trình duyệt khách đã đăng nhập)
    global.localStorage.setItem('qns_customer_account', JSON.stringify(account))
    apiClientMod.setAccessToken(regData.accessToken)

    // 1) Khách đặt 2 đơn COD + 1 đơn VietQR trên trình duyệt của mình
    const codId1 = `QNS-COD1-${ts}`
    const codId2 = `QNS-COD2-${ts}`
    const qrId = `QNS-QR1-${ts}`
    const foreignId = `QNS-FOREIGN-E2E-${ts}`
    createdOrderIds.push(codId1, codId2, qrId, foreignId)

    for (const [id, method] of [
      [codId1, 'COD'],
      [codId2, 'COD'],
      [qrId, 'BANK_TRANSFER'],
    ]) {
      const p = buildValidOrderPayload({ orderId: id, email, paymentMethod: method })
      const res = await handleOrderSubmit(p, {
        customerAccount: account,
        accountId: account.id,
        fromHttpRequest: true,
      })
      assert.equal(res.status, 200)
      orderSync.saveCustomerOrderLocally({
        ...p,
        orderId: id,
        trackingToken: res.data.trackingToken,
        createdAt: res.data.createdAt,
        status: res.data.status,
        paymentStatus: res.data.paymentStatus,
        customer: { ...p.customer, accountId: res.data.accountId },
      })
    }

    // 2) Một khách khác / kịch bản E2E đặt đơn trên server (KHÔNG đặt trên trình duyệt này)
    const foreignPayload = buildValidOrderPayload({
      orderId: foreignId,
      fullName: 'QNS E2E Audit',
      phone: '0973486218',
      email: `e2e.audit.${ts}@example.com`,
      paymentMethod: 'BANK_TRANSFER',
    })
    const foreignRes = await handleOrderSubmit(foreignPayload, { fromHttpRequest: true })
    assert.equal(foreignRes.status, 200)

    // 3) Admin duyệt thanh toán đơn lạ QNS E2E Audit trong cùng trình duyệt
    const foreignMarkPaid = await handleAdminOrderAction(foreignId, {
      action: 'MARK_PAID',
      note: 'Đã đối soát giao dịch chuyển khoản cho đơn E2E audit',
    })
    assert.equal(foreignMarkPaid.status, 200)
    orderSync.broadcastOrderUpdateClient(foreignMarkPaid.data.order)

    // Kiểm tra: Đơn lạ TUYỆT ĐỐI KHÔNG bị chèn vào localStorage -> Header badge = 3 (KHÔNG bị đội lên 4!)
    assert.equal(orderSync.getVisibleCustomerOrdersSync().length, 3)

    // 4) Admin duyệt thanh toán đơn VietQR của Quân & duyệt xác nhận cả 2 đơn COD của Quân
    const qrApprove = await handleAdminOrderAction(qrId, {
      action: 'MARK_PAID',
      note: 'Đã kiểm tra ảnh chuyển khoản khách gửi và nhận đủ tiền',
    })
    assert.equal(qrApprove.status, 200)
    orderSync.broadcastOrderUpdateClient(qrApprove.data.order)

    const cod1Confirm = await handleAdminOrderAction(codId1, { action: 'CONFIRM' })
    const cod2Confirm = await handleAdminOrderAction(codId2, { action: 'CONFIRM' })
    assert.equal(cod1Confirm.status, 200)
    assert.equal(cod2Confirm.status, 200)
    orderSync.broadcastOrderUpdateClient(cod1Confirm.data.order)
    orderSync.broadcastOrderUpdateClient(cod2Confirm.data.order)

    // Khi đang có phiên hợp lệ: Header === Drawer === 3 và cả 3 đều CONFIRMED
    const syncedAuthed = await orderSync.fetchAndSyncCustomerOrders({ forceBatchSync: true })
    assert.equal(syncedAuthed.length, 3)
    assert.equal(orderSync.getVisibleCustomerOrdersSync().length, 3)
    assert.ok(syncedAuthed.every((o) => o.status === 'CONFIRMED'))
    assert.ok(!syncedAuthed.some((o) => o.orderId === foreignId))

    // 5) Mô phỏng trường hợp phiên máy chủ hết hạn (/api/auth/my-orders trả 401) khi khách CHƯA đăng xuất
    apiClientMod.clearAccessToken()
    const origLocalFetch = global.fetch
    global.fetch = async (input, init) => {
      const urlStr = typeof input === 'string' ? input : input?.url || ''
      if (urlStr.includes('/api/auth/my-orders') || urlStr.includes('/api/auth/refresh')) {
        return new Response(JSON.stringify({ success: false, error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return origLocalFetch(input, init)
    }

    const syncedAfter401 = await orderSync.fetchAndSyncCustomerOrders({ forceBatchSync: true })
    // TUYỆT ĐỐI KHÔNG trắng thông tin! Vẫn giữ nguyên đủ 3 đơn CONFIRMED và Header === Drawer === 3
    assert.equal(syncedAfter401.length, 3)
    assert.equal(orderSync.getVisibleCustomerOrdersSync().length, 3)
    assert.ok(syncedAfter401.every((o) => o.status === 'CONFIRMED'))

    // 6) Khi khách chủ động Đăng xuất -> clearLocalOrders xóa sạch dữ liệu cục bộ (SEC-ISOLATION)
    orderSync.clearLocalOrders()
    global.localStorage.removeItem('qns_customer_account')
    assert.equal(orderSync.getVisibleCustomerOrdersSync().length, 0)
  })

  it('3. syncBatchOrders KHÔNG được tự ý xóa đơn lưu trong localStorage khi server tạm trả thiếu ID (cold-start / restart)', async () => {
    const orderId = `QNS-COLDSTART-${Date.now()}`
    const payload = buildValidOrderPayload({ orderId, paymentMethod: 'COD' })
    orderSync.saveCustomerOrderLocally({
      ...payload,
      orderId,
      status: 'CONFIRMED',
      trackingToken: 'tok-local-keep',
    })

    assert.equal(orderSync.getVisibleCustomerOrdersSync().length, 1)

    // Giả lập /api/orders/sync-batch trả về mảng rỗng (ví dụ server vừa restart chưa khôi phục xong)
    global.fetch = async (input) => {
      const urlStr = typeof input === 'string' ? input : input?.url || ''
      if (urlStr.includes('/api/orders/sync-batch')) {
        return new Response(JSON.stringify({ success: true, orders: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return originalFetch(input)
    }

    await orderSync.syncBatchOrders([orderId], { force: true })
    const remaining = orderSync.getVisibleCustomerOrdersSync()
    assert.equal(remaining.length, 1)
    assert.equal(remaining[0].orderId, orderId)
    assert.equal(remaining[0].status, 'CONFIRMED')
  })

  it('4. Tự động dọn đơn lạ từng bị Admin chèn nhầm trước bản sửa (có .raw, không có trackingToken/placedOnThisDevice)', () => {
    const pollutedForeign = formatAdminOrder({
      orderId: 'QNS-POLLUTED-OLD-1',
      status: 'CONFIRMED',
      createdAt: new Date().toISOString(),
      customer: { fullName: 'QNS E2E Audit', phone: '0973486218', email: 'e2e@example.com' },
      items: [{ productName: 'FELIZ SET', quantity: 1, unitPrice: 698000 }],
      total: 698000,
    })
    const realGuestOrder = {
      ...buildValidOrderPayload({ orderId: 'QNS-REAL-GUEST-1' }),
      trackingToken: 'tok-real-123',
      placedOnThisDevice: true,
    }

    global.localStorage.setItem(
      orderSync.ACTIVE_ORDERS_KEY,
      JSON.stringify([pollutedForeign, realGuestOrder])
    )
    global.localStorage.setItem(
      orderSync.PERMANENT_ORDERS_KEY,
      JSON.stringify([pollutedForeign, realGuestOrder])
    )

    const visible = orderSync.getVisibleCustomerOrdersSync()
    assert.equal(visible.length, 1)
    assert.equal(visible[0].orderId, 'QNS-REAL-GUEST-1')
  })
})
