process.env.NO_AUTO_LISTEN = 'true'
﻿// tests/preGoliveFinalAudit.test.js
// Hồi quy cho đợt rà soát cuối trước khi golive (bảo mật admin, hàng đợi Supabase, địa chỉ, COD toàn quốc 10k ship, đánh giá).
import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { getShopConfig } from '../server/lib/shopConfig.js'
import { handleOrderSubmit } from '../server/apiHandler.js'
import {
  enqueueSupabaseWrite,
  __getSupabaseQueueSnapshotForTests,
  __resetSupabaseQueueForTests,
} from '../server/lib/supabaseSync.js'
import { generateAdminSessionToken } from '../server/lib/adminAuth.js'
import { createFeedbackSubmission } from '../server/lib/chat/feedback.js'
import { getDb } from '../server/lib/accountDb.js'
import { orderPersistence } from '../server/lib/orderPersistence.js'
import { generateTrackingToken } from '../server/lib/orderTokenService.js'
import { createMember, createLoyaltySession } from '../server/lib/loyalty/loyaltyDb.js'
import { sendLoyaltyOtp } from '../server/lib/loyalty/phoneVerifier.js'
import { initReviewSchema } from '../server/lib/reviewDb.js'

// checkoutConfig.js import theo kiểu Vite (không đuôi .js) nên nạp riêng hàm thuần buildFormattedFullAddress từ mã nguồn
const checkoutSrc = readFileSync(new URL('../src/data/checkoutConfig.js', import.meta.url), 'utf8')
const fnMatch = checkoutSrc.match(/export function buildFormattedFullAddress[\s\S]*?\n}\r?\n/)
if (!fnMatch) throw new Error('Không tìm thấy buildFormattedFullAddress trong checkoutConfig.js')
const buildFormattedFullAddress = new Function(`${fnMatch[0].replace('export function', 'function')}; return buildFormattedFullAddress`)()

function startServer(expressApp) {
  return new Promise((resolve) => {
    const server = http.createServer(expressApp)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` })
    })
  })
}

function stopServer(server) {
  return new Promise((resolve) => {
    if (!server) return resolve()
    server.close(() => resolve())
  })
}

const cleanupOrderIds = []
const cleanupMemberPhones = []
const cleanupPhoneVerifPhones = []

after(() => {
  __resetSupabaseQueueForTests()
  try {
    const db = getDb()
    db.prepare("DELETE FROM customer_feedbacks WHERE customer_name = 'Khách kiểm thử cuối'").run()
    for (const oid of cleanupOrderIds) {
      db.prepare('DELETE FROM product_reviews WHERE order_id = ?').run(oid)
      db.prepare('DELETE FROM orders WHERE order_id = ?').run(oid)
    }
    for (const phone of cleanupMemberPhones) {
      const m = db.prepare('SELECT id FROM loyalty_members WHERE phone = ?').get(phone)
      if (m) {
        db.prepare('DELETE FROM loyalty_sessions WHERE member_id = ?').run(m.id)
        db.prepare('DELETE FROM loyalty_members WHERE id = ?').run(m.id)
      }
    }
    for (const phone of cleanupPhoneVerifPhones) {
      db.prepare('DELETE FROM loyalty_phone_verifications WHERE phone = ?').run(phone)
    }
  } catch {}
})

describe('Pre-golive: địa chỉ giao hàng', () => {
  it('buildFormattedFullAddress giữ Phường & Thành phố dù tên đường trùng từ khóa', () => {
    const a = buildFormattedFullAddress({
      address: 'Số 12 Đường Vĩnh Tuy',
      ward: 'Phường Vĩnh Tuy',
      district: '',
      city: 'Hà Nội',
    })
    assert.match(a, /Phường Vĩnh Tuy/)
    assert.match(a, /Hà Nội$/)

    const b = buildFormattedFullAddress({
      address: 'Chung cư Hà Nội Center Point',
      ward: 'Phường Nhân Chính',
      district: 'Thanh Xuân',
      city: 'Hà Nội',
    })
    assert.match(b, /Phường Nhân Chính/)
    assert.match(b, /Thanh Xuân/)
    assert.match(b, /, Hà Nội$/)
  })
})

describe('Pre-golive: COD toàn quốc không tính khoảng cách & đồng nhất phí ship 10.000đ dưới 500k', () => {
  it('Endpoint /api/shipping/check-cod (GET & POST) đã được loại bỏ hoàn toàn (404)', async () => {
    const { app } = await import('../server/index.js')
    const { server, baseUrl } = await startServer(app)
    try {
      const getRes = await fetch(`${baseUrl}/api/shipping/check-cod?city=${encodeURIComponent('TP Hồ Chí Minh')}`)
      assert.equal(getRes.status, 404)
      const postRes = await fetch(`${baseUrl}/api/shipping/check-cod`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: 'Quận 1', city: 'TP Hồ Chí Minh' }),
      })
      assert.equal(postRes.status, 404)
    } finally {
      await stopServer(server)
    }
  })

  it('Đặt đơn COD tại TP. Hồ Chí Minh dưới 500k (498.000đ) thành công với ship 10.000đ và lưu DB đồng nhất', async () => {
    const orderId = `QNS-TEST-PGCOD1-${Date.now()}`
    cleanupOrderIds.push(orderId)
    const res = await handleOrderSubmit({
      orderId,
      customer: { fullName: 'Khách TP HCM', phone: '0912345678', email: 'hcm.cod@example.com' },
      shipping: { address: '100 Nguyễn Huệ', ward: 'Phường Bến Nghé', district: 'Quận 1', city: 'TP Hồ Chí Minh' },
      items: [{ productId: 'the-cafe-look', color: 'Caro Navy', size: 'S', quantity: 1, unitPrice: 498000 }],
      payment: { method: 'COD', methodLabel: 'Thanh toán khi nhận hàng (COD)' },
      subtotal: 498000,
      shippingFee: 10000,
      discount: 0,
      total: 508000,
    })
    assert.equal(res.status, 200)
    assert.equal(res.data.success, true)

    const db = getDb()
    const row = db.prepare('SELECT shipping_fee, total, payment_method FROM orders WHERE order_id = ?').get(orderId)
    assert.equal(row.shipping_fee, 10000)
    assert.equal(row.total, 508000)
    assert.equal(row.payment_method, 'COD')
    orderPersistence.delete(orderId)
  })

  it('Đặt đơn COD tại tỉnh xa (Đà Nẵng) từ 500k trở lên (698.000đ) thành công và miễn phí vận chuyển', async () => {
    const orderId = `QNS-TEST-PGCOD2-${Date.now()}`
    cleanupOrderIds.push(orderId)
    const res = await handleOrderSubmit({
      orderId,
      customer: { fullName: 'Khách Đà Nẵng', phone: '0912345678', email: 'dn.cod@example.com' },
      shipping: { address: '50 Bạch Đằng', ward: 'Phường Hải Châu 1', district: 'Hải Châu', city: 'Đà Nẵng' },
      items: [{ productId: 'the-classic-set', color: 'Đỏ', size: 'M', quantity: 1, unitPrice: 698000 }],
      payment: { method: 'COD', methodLabel: 'Thanh toán khi nhận hàng (COD)' },
      subtotal: 698000,
      shippingFee: 0,
      discount: 0,
      total: 698000,
    })
    assert.equal(res.status, 200)
    assert.equal(res.data.success, true)

    const db = getDb()
    const row = db.prepare('SELECT shipping_fee, total FROM orders WHERE order_id = ?').get(orderId)
    assert.equal(row.shipping_fee, 0)
    assert.equal(row.total, 698000)
    orderPersistence.delete(orderId)
  })

  it('Đặt đơn BANK_TRANSFER dưới 500k (498.000đ) tính đúng giảm 10% (49.800đ) + ship 10.000đ = 458.200đ', async () => {
    const orderId = `QNS-TEST-PGQR1-${Date.now()}`
    cleanupOrderIds.push(orderId)
    const res = await handleOrderSubmit({
      orderId,
      customer: { fullName: 'Khách VietQR', phone: '0912345678', email: 'qr.under500@example.com' },
      shipping: { address: '12 Trần Phú', ward: 'Phường Lộc Thọ', district: 'Nha Trang', city: 'Khánh Hòa' },
      items: [{ productId: 'the-cafe-look', color: 'Caro Navy', size: 'M', quantity: 1, unitPrice: 498000 }],
      payment: { method: 'BANK_TRANSFER', methodLabel: 'Chuyển khoản' },
      subtotal: 498000,
      shippingFee: 10000,
      discount: 49800,
      total: 458200,
    })
    assert.equal(res.status, 200)
    assert.equal(res.data.success, true)

    const db = getDb()
    const row = db.prepare('SELECT shipping_fee, total FROM orders WHERE order_id = ?').get(orderId)
    assert.equal(row.shipping_fee, 10000)
    assert.equal(row.total, 458200)
    orderPersistence.delete(orderId)
  })

  it('API /api/loyalty/checkout-preview đồng nhất ship 10.000đ dưới 500k và 0đ từ 500k trở lên', async () => {
    const { app } = await import('../server/index.js')
    const { server, baseUrl } = await startServer(app)
    try {
      const underRes = await fetch(`${baseUrl}/api/loyalty/checkout-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subtotal: 498000, paymentMethod: 'COD' }),
      })
      assert.equal(underRes.status, 200)
      const underData = await underRes.json()
      assert.equal(underData.pricingPreview.baseShippingFee, 10000)
      assert.equal(underData.pricingPreview.shippingFee, 10000)
      assert.equal(underData.pricingPreview.expectedTotal, 508000)

      const overRes = await fetch(`${baseUrl}/api/loyalty/checkout-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subtotal: 500000, paymentMethod: 'COD' }),
      })
      assert.equal(overRes.status, 200)
      const overData = await overRes.json()
      assert.equal(overData.pricingPreview.baseShippingFee, 0)
      assert.equal(overData.pricingPreview.shippingFee, 0)
      assert.equal(overData.pricingPreview.expectedTotal, 500000)
    } finally {
      await stopServer(server)
    }
  })

  it('getShopConfig trả standardShippingFee=10000, freeShipThreshold=500000 và không còn maxCodRadiusKm', () => {
    const cfg = getShopConfig({})
    assert.equal(cfg.freeShipThreshold, 500000)
    assert.equal(cfg.standardShippingFee, 10000)
    assert.equal(cfg.maxCodRadiusKm, undefined)
  })
})

describe('Pre-golive: hàng đợi Supabase', () => {
  it('khi đầy hàng đợi, đẩy mục không quan trọng ra trước và giải phóng khóa dedup', () => {
    __resetSupabaseQueueForTests()
    const fn = async () => {}
    for (let i = 0; i < 500; i++) {
      enqueueSupabaseWrite({ key: `audit:k${i}`, label: 'audit', fn, allowInTest: true })
    }
    assert.equal(__getSupabaseQueueSnapshotForTests().length, 500)

    // Mục quan trọng mới phải chen vào được bằng cách loại 1 mục không quan trọng
    enqueueSupabaseWrite({ key: 'audit:critical', label: 'audit', isOrderCritical: true, fn, allowInTest: true })
    const snap = __getSupabaseQueueSnapshotForTests()
    assert.ok(snap.pendingKeys.includes('audit:critical'), 'mục critical phải nằm trong hàng đợi')
    assert.equal(snap.length, 500)
    assert.equal(snap.keys.length, 500, 'queuedKeys phải đồng bộ với hàng đợi (không rò khóa)')

    // Khóa bị loại phải enqueue lại được (không bị kẹt trong queuedKeys)
    const evictedKey = 'audit:k0'
    assert.ok(!snap.pendingKeys.includes(evictedKey), 'mục cũ nhất không quan trọng phải bị loại')
    assert.ok(!snap.keys.includes(evictedKey), 'khóa bị loại phải được giải phóng')
    enqueueSupabaseWrite({ key: evictedKey, label: 'audit', isOrderCritical: true, fn, allowInTest: true })
    const snap2 = __getSupabaseQueueSnapshotForTests()
    assert.ok(snap2.pendingKeys.includes(evictedKey), 'khóa đã bị loại phải enqueue lại được')
    __resetSupabaseQueueForTests()
  })
})

describe('Pre-golive: API quản trị & đánh giá', () => {
  it('GET/PATCH /api/admin/feedbacks yêu cầu Bearer admin và cập nhật được trạng thái', async () => {
    const { app } = await import('../server/index.js')
    const { server, baseUrl } = await startServer(app)
    try {
      const unauth = await fetch(`${baseUrl}/api/admin/feedbacks`)
      assert.equal(unauth.status, 401)
      const unauthPatch = await fetch(`${baseUrl}/api/admin/feedbacks/FB-NOPE`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'reviewed' }),
      })
      assert.equal(unauthPatch.status, 401)

      const created = await createFeedbackSubmission({
        feedbackType: 'suggestion',
        name: 'Khách kiểm thử cuối',
        content: 'Nội dung góp ý kiểm thử hồi quy trước golive',
        phone: '',
        email: '',
      })
      assert.equal(created.success, true)

      const token = generateAdminSessionToken()
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      const list = await fetch(`${baseUrl}/api/admin/feedbacks`, { headers })
      assert.equal(list.status, 200)
      const listData = await list.json()
      assert.equal(listData.success, true)

      const patch = await fetch(`${baseUrl}/api/admin/feedbacks/${created.feedbackId}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: 'reviewed' }),
      })
      assert.equal(patch.status, 200)
      const patched = await patch.json()
      assert.equal(patched.success, true)
    } finally {
      await stopServer(server)
    }
  })

  it('POST /api/reviews từ chối inviteToken giả bằng 401', async () => {
    const { app } = await import('../server/index.js')
    const { server, baseUrl } = await startServer(app)
    try {
      const res = await fetch(`${baseUrl}/api/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: 'the-classic-set',
          rating: 5,
          body: 'Chất vải mềm mại, đường may tỉ mỉ, mình rất hài lòng với bộ đồ này.',
          inviteToken: 'INVITE-FAKE-TOKEN-0000',
          displayName: 'Khách thử',
        }),
      })
      assert.equal(res.status, 401)
    } finally {
      await stopServer(server)
    }
  })
})

describe('Pre-golive: Loyalty step-up OTP & rò rỉ verificationId', () => {
  it('redeem-points KHÔNG tin stepUpVerified do client gửi; phone/status không lộ id theo SĐT', async () => {
    const { app } = await import('../server/index.js')
    const { server, baseUrl } = await startServer(app)
    try {
      const suffix = String(Date.now()).slice(-7)
      const phone = `097${suffix}`
      cleanupMemberPhones.push(phone)
      cleanupPhoneVerifPhones.push(phone)
      const member = createMember({ fullName: 'Hội viên kiểm thử cuối', phone, birthDay: 1, birthMonth: 1 })
      const token = `loy_pre_${suffix}`
      createLoyaltySession({ memberId: member.id, token })

      const res = await fetch(`${baseUrl}/api/loyalty/redeem-points`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ points: 10, stepUpVerified: true }),
      })
      assert.equal(res.status, 400)
      const data = await res.json()
      assert.equal(data.success, false)
      assert.equal(data.requiresOtp, true, 'Phải yêu cầu OTP dù client gửi stepUpVerified=true')

      const sendRes = await sendLoyaltyOtp({ phone, fullName: 'Hội viên kiểm thử cuối', purpose: 'enrollment' })
      assert.ok(sendRes.verificationId)
      const byPhone = await (await fetch(`${baseUrl}/api/loyalty/phone/status?phone=${phone}`)).json()
      assert.equal(byPhone.id, undefined, 'Tra theo SĐT không được trả verificationId')
      const byV = await (await fetch(`${baseUrl}/api/loyalty/phone/status?v=${sendRes.verificationId}`)).json()
      assert.equal(byV.success, true)
    } finally {
      await stopServer(server)
    }
  })
})

describe('Pre-golive: Đánh giá chỉ cho đơn đã thanh toán', () => {
  it('chặn đơn AWAITING_PAYMENT (400) và itemKey client giả không lách được trùng lặp', async () => {
    const express = (await import('express')).default
    const { registerReviewEndpoints } = await import('../server/lib/reviewEndpoints.js')
    const app = express()
    app.use(express.json())
    registerReviewEndpoints(app)
    const { server, baseUrl } = await startServer(app)
    try {
      initReviewSchema(getDb())
      const phone = '0973486218'
      const base = {
        status: 'CONFIRMED',
        customer: { fullName: 'Khách kiểm thử cuối', phone, email: 'pregolive_review@example.com' },
        items: [{ productId: 'the-classic-set', productName: 'THE DAYBREAK SET', size: 'M', unitPrice: 698000, quantity: 1 }],
        total: 698000,
      }

      const awaitingId = `QNS-PRE-AWAIT-${Date.now()}`
      cleanupOrderIds.push(awaitingId)
      orderPersistence.set(awaitingId, { ...base, orderId: awaitingId, status: 'AWAITING_PAYMENT' })
      const awaitingRes = await fetch(`${baseUrl}/api/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: 'the-classic-set', orderId: awaitingId, phone, rating: 5,
          displayName: 'Khách kiểm thử', body: 'Đơn chưa thanh toán không được phép đánh giá sản phẩm.',
        }),
      })
      assert.equal(awaitingRes.status, 400)

      const paidId = `QNS-PRE-PAID-${Date.now()}`
      cleanupOrderIds.push(paidId)
      orderPersistence.set(paidId, { ...base, orderId: paidId })
      const payload = (itemKey) => JSON.stringify({
        productId: 'the-classic-set', orderId: paidId, phone,
        token: generateTrackingToken(paidId, phone), rating: 5,
        displayName: 'Khách kiểm thử', body: 'Bộ đồ mặc rất thoải mái, đường may đẹp và chất vải mềm mại.',
        ...(itemKey ? { itemKey } : {}),
      })
      const first = await fetch(`${baseUrl}/api/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload() })
      assert.ok([200, 201].includes(first.status), 'Lần đầu phải thành công')
      const second = await fetch(`${baseUrl}/api/reviews`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload('khoa-tuy-y-do-client') })
      assert.ok(![200, 201].includes(second.status), 'itemKey tùy ý của client không được tạo review trùng')
    } finally {
      await stopServer(server)
    }
  })
})

describe('Pre-golive: Giỏ hàng khách vãng lai bền vững sau tải lại trang (Zustand v5 persist)', () => {
  it('cartStore.js không chứa JS getter gây lỗi hydrate và giữ nguyên items sau tải lại', async () => {
    const cartSrc = readFileSync(new URL('../src/store/cartStore.js', import.meta.url), 'utf8')
    assert.equal(/\bget\s+(totalItems|subtotal|freeShippingProgress|remainingForFreeShipping)\s*\(/.test(cartSrc), false)
    assert.match(cartSrc, /partialize\s*:/)

    const { create } = await import('zustand')
    const { persist, createJSONStorage } = await import('zustand/middleware')
    const mem = new Map()
    const storage = createJSONStorage(() => ({
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => mem.set(k, v),
      removeItem: (k) => mem.delete(k),
    }))
    const makeStore = () =>
      create(
        persist(
          (set) => ({
            items: [],
            freeShippingThreshold: 500000,
            appliedVoucher: null,
            deliveryOption: 'COMBINED',
            addItem: (item) => set((state) => ({ items: [...state.items, item] })),
          }),
          {
            name: 'quannguyens-cart',
            version: 2,
            storage,
            partialize: (s) => ({
              items: s.items,
              freeShippingThreshold: s.freeShippingThreshold,
              appliedVoucher: s.appliedVoucher,
              deliveryOption: s.deliveryOption,
            }),
          }
        )
      )

    const s1 = makeStore()
    s1.getState().addItem({ id: 'the-classic-set-red-M', price: 698000, quantity: 1 })
    const s2 = makeStore()
    assert.equal(s2.getState().items.length, 1, 'Giỏ hàng khách vãng lai phải giữ nguyên sau khi tải lại trang')
    assert.equal(s2.getState().items[0].id, 'the-classic-set-red-M')
  })
})

describe('Pre-golive: Loại bỏ sạch FACEBOOK_APP_* & Supabase Storage an toàn trong test', () => {
  it('envCheck không liệt kê FACEBOOK_APP_ID / FACEBOOK_APP_SECRET và /api/auth/config tắt Facebook', async () => {
    const { validateEnvironment } = await import('../server/lib/envCheck.js')
    const envRes = validateEnvironment(process.env)
    const serializedEnv = JSON.stringify(envRes)
    assert.equal(serializedEnv.includes('FACEBOOK_APP_ID'), false)
    assert.equal(serializedEnv.includes('FACEBOOK_APP_SECRET'), false)

    const { uploadCompressedDbBackup, uploadPaymentProofToCloud, downloadPaymentProofFromCloud } = await import('../server/lib/supabaseStorage.js')
    const upDb = await uploadCompressedDbBackup('nonexistent.db', 'test')
    assert.equal(upDb.skipped, 'test_env')
    const upProof = await uploadPaymentProofToCloud('proof_aaaaaaaaaaaaaaaa.jpg', Buffer.from('abc'), 'image/jpeg')
    assert.equal(upProof.skipped, 'test_env')
    const dlProof = await downloadPaymentProofFromCloud('proof_aaaaaaaaaaaaaaaa.jpg')
    assert.equal(dlProof, null)

    const { app } = await import('../server/index.js')
    const { server, baseUrl } = await startServer(app)
    try {
      const cfg = await (await fetch(`${baseUrl}/api/auth/config`)).json()
      assert.equal(cfg.facebookEnabled, false)
      assert.equal(cfg.facebookAppId, undefined)
      const fbRes = await fetch(`${baseUrl}/api/auth/facebook`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      assert.equal(fbRes.status, 410)
    } finally {
      await stopServer(server)
    }
  })
})

describe('Pre-golive: Ô nhập SĐT/OTP luôn hiển thị chữ tối rõ nét & chỉ nhận chữ số', () => {
  it('sanitizePhoneInput và sanitizeDigitsInput lọc sạch chữ cái/ký tự lạ và giữ đúng SĐT 10 số', async () => {
    const { sanitizePhoneInput, sanitizeDigitsInput } = await import('../src/lib/phoneInput.js')
    assert.equal(sanitizePhoneInput('0901abc234XYZ567'), '0901234567')
    assert.equal(sanitizePhoneInput('+84 901 234 567'), '0901234567')
    assert.equal(sanitizePhoneInput('0901 234 567'), '0901234567')
    assert.equal(sanitizePhoneInput('abcdef!@#'), '')
    assert.equal(sanitizeDigitsInput('12a3b45c678', 6), '123456')

    const modalSrc = readFileSync(new URL('../src/components/loyalty/LoyaltyRegisterModal.jsx', import.meta.url), 'utf8')
    assert.ok(modalSrc.includes('text-[#2C201A]'))
    assert.ok(modalSrc.includes('text-[#1A1614]'))
    assert.ok(modalSrc.includes('sanitizePhoneInput'))

    const cssSrc = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
    assert.match(cssSrc, /input:not\(\[type='checkbox'\]\):not\(\[type='radio'\]\)[\s\S]*?color:\s*#1A1614/i)
  })
})
