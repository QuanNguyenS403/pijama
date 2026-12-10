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

describe('MARY SET: Catalog, Pre-Order, Size Guide, Pricing, Stock, Reviews & Chatbot', () => {
  it('Catalog định nghĩa đúng MARY SET (698k, Pre-order, Size S/M khớp 100% thông số Feliz Set, đủ 5 ảnh)', () => {
    const feliz = products.find((p) => p.id === 'the-classic-set')
    const mary = products.find((p) => p.id === 'mary-set')

    assert.ok(feliz, 'Phải có FELIZ SET trong catalog')
    assert.ok(mary, 'Phải có MARY SET trong catalog')

    assert.equal(mary.slug, 'mary-set')
    assert.equal(mary.name, 'MARY SET')
    assert.equal(mary.price, 698000)

    // Danh sách sản phẩm sắp xếp tăng dần theo giá (498k -> 698k -> 698k -> 989k)
    assert.deepEqual(
      products.map((p) => p.slug),
      ['galaxia-set', 'feliz-set', 'mary-set', 'blanca-set']
    )
    for (let i = 1; i < products.length; i++) {
      assert.ok(products[i - 1].price <= products[i].price, 'Sản phẩm phải được sắp xếp từ giá thấp đến cao')
    }
    assert.equal(mary.preOrder?.enabled, true)
    assert.deepEqual(mary.preOrder?.leadTimeDays, [7, 10])
    assert.deepEqual(mary.sizes, ['S', 'M'])
    assert.deepEqual(mary.sizeGuide, feliz.sizeGuide, 'Thông số bảng size của MARY SET phải khớp 100% FELIZ SET')

    const maryImages = mary.images['Xanh Matcha Sọc Hồng']
    assert.equal(maryImages.length, 5, 'MARY SET phải có đủ 5 ảnh trưng bày')
    for (const relPath of maryImages) {
      const fullPath = path.join(publicDir, relPath.replace(/^\//, ''))
      assert.equal(fs.existsSync(fullPath), true, `Tệp ảnh phải tồn tại trên đĩa: ${relPath}`)
      assert.ok(fs.statSync(fullPath).size > 100_000, `Tệp ảnh không được rỗng: ${relPath}`)
    }
  })

  it('Pre-order & Mixed Cart detection hoạt động chính xác cho MARY SET', () => {
    const mary = products.find((p) => p.id === 'mary-set')
    const feliz = products.find((p) => p.id === 'the-classic-set')

    assert.equal(resolveCanonicalProductSlug('the-mary-set'), 'mary-set')
    assert.equal(isPreOrderItem(mary), true)
    assert.equal(isPreOrderItem({ slug: 'mary-set' }), true)
    assert.equal(isPreOrderItem({ productId: 'the-mary-set' }), true)

    const mixed = analyzeCartFulfillment([feliz, mary])
    assert.equal(mixed.hasPreOrder, true)
    assert.equal(mixed.hasInStock, true)
    assert.equal(mixed.isMixed, true)
  })

  it('PricingValidator & StockValidator xác thực đúng đơn MARY SET (COD, VietQR, Mixed Split Shipping)', () => {
    // 1. COD freeship 698.000đ
    const codRes = validateOrderPricing({
      orderId: 'QNS-MARY-COD',
      payment: { method: 'COD' },
      items: [{ productId: 'mary-set', productName: 'MARY SET', quantity: 1, unitPrice: 698000 }],
      subtotal: 698000,
      shippingFee: 0,
      discount: 0,
      total: 698000,
    })
    assert.equal(codRes.isValid, true)
    assert.equal(codRes.summary.total, 698000)

    // 2. VietQR giảm 10% -> 628.200đ
    const qrRes = validateOrderPricing({
      orderId: 'QNS-MARY-QR',
      payment: { method: 'BANK_TRANSFER' },
      items: [{ productId: 'mary-set', productName: 'MARY SET', quantity: 1, unitPrice: 698000 }],
      subtotal: 698000,
      shippingFee: 0,
      discount: 69800,
      total: 628200,
    })
    assert.equal(qrRes.isValid, true)
    assert.equal(qrRes.summary.bankTransferDiscount, 69800)
    assert.equal(qrRes.summary.total, 628200)

    // 3. Mixed Feliz + Mary với SPLIT_SHIPPING -> phụ thu 30.000đ tách giao
    const splitRes = validateOrderPricing({
      orderId: 'QNS-MARY-SPLIT',
      payment: { method: 'COD' },
      deliveryOption: 'SPLIT_SHIPPING',
      items: [
        { productId: 'the-classic-set', productName: 'FELIZ SET', quantity: 1, unitPrice: 698000 },
        { productId: 'mary-set', productName: 'MARY SET', quantity: 1, unitPrice: 698000 },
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
        items: [{ productId: 'mary-set', color: 'Xanh Matcha Sọc Hồng', size: 'S', quantity: 1 }],
      }).isValid,
      true
    )
    assert.equal(
      validateOrderStock({
        items: [{ productId: 'mary-set', color: 'Matcha Pink Stripe', size: 'M', quantity: 2 }],
      }).isValid,
      true
    )
    assert.equal(
      validateOrderStock({
        items: [{ productId: 'mary-set', color: 'Xanh Matcha Sọc Hồng', size: 'L', quantity: 1 }],
      }).isValid,
      false
    )
  })

  it('HTTP 301 Redirect từ /san-pham/the-mary-set sang /san-pham/mary-set', async () => {
    const { app } = await import('../server/index.js')
    const server = http.createServer(app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address()
    try {
      const res = await fetch(`http://127.0.0.1:${port}/san-pham/the-mary-set`, { redirect: 'manual' })
      assert.equal(res.status, 301)
      assert.equal(res.headers.get('location'), '/san-pham/mary-set')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  it('Seed SQLite và client fallback reviewsData đều có đủ 18 đánh giá (12x5★, 6x4★, 4.7★) cho MARY SET', () => {
    const db = new Database(':memory:')
    initReviewSchema(db)
    seedInitialReviews(db)

    const dbRes = getApprovedReviewsByProduct('mary-set', { page: 1, limit: 20 }, db)
    assert.equal(dbRes.summary.totalReviews, 18)
    assert.equal(dbRes.summary.ratingDistribution[5], 12)
    assert.equal(dbRes.summary.ratingDistribution[4], 6)
    assert.equal(dbRes.summary.averageRating, 4.7)

    const clientRes = getSampleReviewsByProduct('mary-set', { page: 1, limit: 20 })
    assert.equal(clientRes.summary.totalReviews, 18)
    assert.equal(clientRes.summary.ratingDistribution[5], 12)
    assert.equal(clientRes.summary.ratingDistribution[4], 6)
    assert.equal(clientRes.summary.averageRating, 4.7)
  })

  it('Chatbot knowledgeBase, localAdvisor và outputGuard tư vấn chuẩn cho MARY SET', () => {
    const chunks = retrieveKnowledge('Tư vấn bộ Mary Set xanh matcha sọc hồng', 2)
    assert.ok(chunks.length > 0)
    assert.equal(chunks[0].slug, 'mary-set')

    const adv = generateLocalAdvisorResponse('Tư vấn mẫu Mary Set giá 698k')
    assert.match(adv.reply, /MARY SET/)
    assert.match(adv.reply, /698\.000đ/)
    assert.match(adv.reply, /7–10 ngày/)
    assert.match(adv.reply, /103,7 cm/)
    assert.equal(adv.product?.slug, 'mary-set')
    assert.equal(adv.product?.preOrder, true)

    const guarded = guardOutput(adv.reply, { activeVoucherCodes: ['QNS10'] })
    assert.equal(guarded.isValid, true, `OutputGuard violations: ${guarded.violations.join(', ')}`)
  })

  it('PDP truyền preserveAspectRatio cho MARY SET và ProductImageGallery giữ nguyên tỷ lệ ảnh gốc không cắt góc', () => {
    const pdpSource = fs.readFileSync(path.resolve(__dirname, '../src/pages/ProductDetailPage.jsx'), 'utf8')
    const gallerySource = fs.readFileSync(
      path.resolve(__dirname, '../src/components/product/ProductImageGallery.jsx'),
      'utf8'
    )

    assert.match(
      pdpSource,
      /preserveAspectRatio=\{product\.slug === 'mary-set' \|\| product\.id === 'mary-set'\}/,
      'ProductDetailPage phải bật preserveAspectRatio riêng cho MARY SET'
    )
    assert.match(gallerySource, /preserveAspectRatio = false/, 'ProductImageGallery phải hỗ trợ prop preserveAspectRatio')
    assert.match(
      gallerySource,
      /w-fit max-w-full/,
      'Khung ảnh trưng bày chế độ preserveAspectRatio phải dùng w-fit max-w-full để khung khớp sát ảnh'
    )
    assert.match(
      gallerySource,
      /block w-auto h-auto max-w-full/,
      'Ảnh chính chế độ preserveAspectRatio phải co giãn theo đúng tỷ lệ gốc không dùng object-cover'
    )
    assert.match(
      gallerySource,
      /w-full h-full object-cover/,
      'Các mẫu sản phẩm khác vẫn phải giữ nguyên hành vi aspect-[4/5] + object-cover mặc định'
    )
  })

  it('Khối 3 đặc điểm cam kết trong ProductInfo là nội dung tĩnh (không liên kết) và không còn 3 dòng chữ phụ', () => {
    const infoSource = fs.readFileSync(
      path.resolve(__dirname, '../src/components/product/ProductInfo.jsx'),
      'utf8'
    )

    assert.doesNotMatch(infoSource, /Theo tạm tính trước giảm/)
    assert.doesNotMatch(infoSource, /Xem chính sách đổi\/trả/)
    assert.doesNotMatch(infoSource, /100k = 1 điểm khi giao xong/)
    assert.doesNotMatch(infoSource, /<Link[\s>]/)
    assert.match(infoSource, /Freeship từ \$\{formattedFreeShip\}/)
    assert.match(infoSource, /Đổi 07 ngày · Trả 03 ngày/)
    assert.match(infoSource, /Tích điểm hội viên/)
  })
})
