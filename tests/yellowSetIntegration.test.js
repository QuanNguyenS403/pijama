process.env.NO_AUTO_LISTEN = 'true'

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

import { products } from '../src/data/products.js'
import { getSampleReviewsByProduct } from '../src/data/reviewsData.js'
import { isPreOrderItem, analyzeCartFulfillment, resolveCanonicalProductSlug } from '../src/lib/productUtils.js'
import { validateOrderPricing } from '../server/lib/pricingValidator.js'
import { validateOrderStock } from '../server/lib/stockValidator.js'
import { initReviewSchema, getApprovedReviewsByProduct } from '../server/lib/reviewDb.js'
import { seedInitialReviews } from '../server/lib/seedReviews.js'
import { retrieveKnowledge } from '../server/lib/chat/knowledgeBase.js'
import { generateLocalAdvisorResponse } from '../server/lib/chat/localAdvisor.js'
import { guardOutput } from '../server/lib/chat/outputGuard.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const publicDir = path.resolve(__dirname, '../public')

describe('YELLOW SET: Catalog, Pre-Order, Size Guide, Pricing, Stock, Reviews & Chatbot', () => {
  it('Catalog định nghĩa đúng YELLOW SET (698k, Pre-order, Size S/M khớp 100% thông số Feliz Set, đủ 5 ảnh)', () => {
    const feliz = products.find((p) => p.id === 'the-classic-set')
    const yellow = products.find((p) => p.id === 'yellow-set')

    assert.ok(feliz, 'Phải có FELIZ SET trong catalog')
    assert.ok(yellow, 'Phải có YELLOW SET trong catalog')

    assert.equal(yellow.slug, 'yellow-set')
    assert.equal(yellow.name, 'YELLOW SET')
    assert.equal(yellow.price, 698000)

    // Danh sách sản phẩm sắp xếp tăng dần theo giá (498k -> 698k -> 698k -> 698k -> 698k -> 989k)
    assert.deepEqual(
      products.map((p) => p.slug),
      ['galaxia-set', 'feliz-set', 'mary-set', 'yellow-set', 'pink-set', 'blanca-set']
    )
    for (let i = 1; i < products.length; i++) {
      assert.ok(products[i - 1].price <= products[i].price, 'Sản phẩm phải được sắp xếp từ giá thấp đến cao')
    }

    assert.equal(yellow.preOrder?.enabled, true)
    assert.deepEqual(yellow.preOrder?.leadTimeDays, [7, 10])
    assert.deepEqual(yellow.sizes, ['S', 'M'])
    assert.deepEqual(yellow.sizeGuide, feliz.sizeGuide, 'Thông số bảng size của YELLOW SET phải khớp 100% FELIZ SET')

    const yellowImages = yellow.images['Vàng Bơ Hoa Nhí']
    assert.equal(yellowImages.length, 5, 'YELLOW SET phải có đủ 5 ảnh trưng bày')
    for (const relPath of yellowImages) {
      const fullPath = path.join(publicDir, relPath.replace(/^\//, ''))
      assert.equal(fs.existsSync(fullPath), true, `Tệp ảnh phải tồn tại trên đĩa: ${relPath}`)
      assert.ok(fs.statSync(fullPath).size > 100_000, `Tệp ảnh không được rỗng: ${relPath}`)
    }
  })

  it('Pre-order & Mixed Cart detection hoạt động chính xác cho YELLOW SET', () => {
    const yellow = products.find((p) => p.id === 'yellow-set')
    const feliz = products.find((p) => p.id === 'the-classic-set')

    assert.equal(resolveCanonicalProductSlug('the-yellow-set'), 'yellow-set')
    assert.equal(isPreOrderItem(yellow), true)
    assert.equal(isPreOrderItem({ slug: 'yellow-set' }), true)
    assert.equal(isPreOrderItem({ productId: 'the-yellow-set' }), true)

    const mixed = analyzeCartFulfillment([feliz, yellow])
    assert.equal(mixed.hasPreOrder, true)
    assert.equal(mixed.hasInStock, true)
    assert.equal(mixed.isMixed, true)
  })

  it('PricingValidator & StockValidator xác thực đúng đơn YELLOW SET (COD, VietQR, Mixed Split Shipping)', () => {
    // 1. COD freeship 698.000đ
    const codRes = validateOrderPricing({
      orderId: 'QNS-YELLOW-COD',
      payment: { method: 'COD' },
      items: [{ productId: 'yellow-set', productName: 'YELLOW SET', quantity: 1, unitPrice: 698000 }],
      subtotal: 698000,
      shippingFee: 0,
      discount: 0,
      total: 698000,
    })
    assert.equal(codRes.isValid, true)
    assert.equal(codRes.summary.total, 698000)

    // 2. VietQR giảm 10% -> 628.200đ
    const qrRes = validateOrderPricing({
      orderId: 'QNS-YELLOW-QR',
      payment: { method: 'BANK_TRANSFER' },
      items: [{ productId: 'yellow-set', productName: 'YELLOW SET', quantity: 1, unitPrice: 698000 }],
      subtotal: 698000,
      shippingFee: 0,
      discount: 69800,
      total: 628200,
    })
    assert.equal(qrRes.isValid, true)
    assert.equal(qrRes.summary.bankTransferDiscount, 69800)
    assert.equal(qrRes.summary.total, 628200)

    // 3. Mixed Feliz + Yellow với SPLIT_SHIPPING -> phụ thu 30.000đ tách giao
    const splitRes = validateOrderPricing({
      orderId: 'QNS-YELLOW-SPLIT',
      payment: { method: 'COD' },
      deliveryOption: 'SPLIT_SHIPPING',
      items: [
        { productId: 'the-classic-set', productName: 'FELIZ SET', quantity: 1, unitPrice: 698000 },
        { productId: 'yellow-set', productName: 'YELLOW SET', quantity: 1, unitPrice: 698000 },
      ],
      subtotal: 1396000,
      total: 1426000,
    })
    assert.equal(splitRes.isValid, true)
    assert.equal(splitRes.summary.isMixedPreOrder, true)
    assert.equal(splitRes.summary.splitShippingFee, 30000)
    assert.equal(splitRes.summary.total, 1426000)

    // 4. Stock validation cho S/M và từ chối size L
    assert.equal(
      validateOrderStock({
        items: [{ productId: 'yellow-set', color: 'Vàng Bơ Hoa Nhí', size: 'S', quantity: 1 }],
      }).isValid,
      true
    )
    assert.equal(
      validateOrderStock({
        items: [{ productId: 'yellow-set', color: 'Butter Yellow Floral', size: 'M', quantity: 2 }],
      }).isValid,
      true
    )
    assert.equal(
      validateOrderStock({
        items: [{ productId: 'yellow-set', color: 'Vàng Bơ Hoa Nhí', size: 'L', quantity: 1 }],
      }).isValid,
      false
    )
  })

  it('HTTP 301 Redirect từ /san-pham/the-yellow-set sang /san-pham/yellow-set', async () => {
    const { app } = await import('../server/index.js')
    const server = http.createServer(app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address()
    try {
      const res = await fetch(`http://127.0.0.1:${port}/san-pham/the-yellow-set`, { redirect: 'manual' })
      assert.equal(res.status, 301)
      assert.equal(res.headers.get('location'), '/san-pham/yellow-set')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('Seed SQLite và client fallback reviewsData đều có đủ 18 đánh giá (12x5★, 6x4★, 4.7★) cho YELLOW SET', () => {
    const db = new Database(':memory:')
    initReviewSchema(db)
    seedInitialReviews(db)

    const dbRes = getApprovedReviewsByProduct('yellow-set', { page: 1, limit: 20 }, db)
    assert.equal(dbRes.summary.totalReviews, 18)
    assert.equal(dbRes.summary.ratingDistribution[5], 12)
    assert.equal(dbRes.summary.ratingDistribution[4], 6)
    assert.equal(dbRes.summary.averageRating, 4.7)

    const clientRes = getSampleReviewsByProduct('yellow-set', { page: 1, limit: 20 })
    assert.equal(clientRes.summary.totalReviews, 18)
    assert.equal(clientRes.summary.ratingDistribution[5], 12)
    assert.equal(clientRes.summary.ratingDistribution[4], 6)
    assert.equal(clientRes.summary.averageRating, 4.7)
  })

  it('Chatbot knowledgeBase, localAdvisor và outputGuard tư vấn chuẩn cho YELLOW SET', () => {
    const chunks = retrieveKnowledge('Tư vấn bộ Yellow Set vàng bơ hoa nhí', 2)
    assert.ok(chunks.length > 0)
    assert.equal(chunks[0].slug, 'yellow-set')

    const adv = generateLocalAdvisorResponse('Tư vấn mẫu Yellow Set giá 698k')
    assert.match(adv.reply, /YELLOW SET/)
    assert.match(adv.reply, /698\.000đ/)
    assert.match(adv.reply, /7–10 ngày/)
    assert.match(adv.reply, /103,7 cm/)
    assert.equal(adv.product?.slug, 'yellow-set')
    assert.equal(adv.product?.preOrder, true)

    const guarded = guardOutput(adv.reply, { activeVoucherCodes: ['QNS10'] })
    assert.equal(guarded.isValid, true, `OutputGuard violations: ${guarded.violations.join(', ')}`)
  })

  it('PDP truyền preserveAspectRatio cho YELLOW SET', () => {
    const pdpSource = fs.readFileSync(path.resolve(__dirname, '../src/pages/ProductDetailPage.jsx'), 'utf8')
    assert.match(
      pdpSource,
      /preserveAspectRatio=\{.*yellow-set.*\}/,
      'ProductDetailPage phải bật preserveAspectRatio riêng cho YELLOW SET'
    )
  })
})
