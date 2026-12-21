/**
 * [SEASONAL CAMPAIGN: CHRISTMAS] — Bộ kiểm thử độc lập & toàn diện (Isolation + E2E Pricing Parity)
 */

process.env.NO_AUTO_LISTEN = 'true'

import { describe, it, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { products as baseProducts } from '../src/data/products.js'
import { calculateOrderTotals } from '../src/lib/pricingCalculator.js'
import { previewCheckoutBenefits } from '../server/lib/loyalty/benefits.js'
import { handleOrderSubmit } from '../server/apiHandler.js'
import { getPaymentQrData } from '../server/lib/paymentQrService.js'
import { handlePaymentWebhook } from '../server/lib/paymentWebhook.js'
import { orderPersistence } from '../server/lib/orderPersistence.js'
import { getDb } from '../server/lib/accountDb.js'
import { retrieveKnowledge, getAllProductsSummary } from '../server/lib/chat/knowledgeBase.js'
import { generateLocalAdvisorResponse } from '../server/lib/chat/localAdvisor.js'
import { guardOutput } from '../server/lib/chat/outputGuard.js'
import { buildLiveFacts } from '../server/lib/chat/liveFacts.js'
import { buildSystemPrompt } from '../server/lib/chat/persona.js'
import {
  CHRISTMAS_CAMPAIGN_CONFIG,
  isChristmasCampaignEnabled,
} from '../src/campaigns/christmas/shared/christmasConfig.js'
import {
  getChristmasProducts,
  getChristmasProductBySlugOrId,
  reconcileChristmasCartItem,
  getChristmasValidPriceNumbers,
} from '../src/campaigns/christmas/shared/christmasCatalog.js'
import { validateChristmasOrderPricing } from '../src/campaigns/christmas/server/christmasPricing.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.resolve(__dirname, '..')

describe('Seasonal Campaign: Christmas Collection — Isolation, Banner, 30% Pricing & E2E Parity', () => {
  let prevCampaignFlag
  let prevWebhookSecret
  const cleanupOrderIds = []

  before(() => {
    prevCampaignFlag = process.env.CHRISTMAS_CAMPAIGN_ENABLED
    prevWebhookSecret = process.env.SEPAY_WEBHOOK_API_KEY
    process.env.SEPAY_WEBHOOK_API_KEY = 'test-christmas-webhook-secret'
  })

  after(() => {
    if (prevCampaignFlag === undefined) delete process.env.CHRISTMAS_CAMPAIGN_ENABLED
    else process.env.CHRISTMAS_CAMPAIGN_ENABLED = prevCampaignFlag

    if (prevWebhookSecret === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY
    else process.env.SEPAY_WEBHOOK_API_KEY = prevWebhookSecret

    for (const id of cleanupOrderIds) {
      try {
        orderPersistence.delete(id)
      } catch {
        // ignore cleanup errors
      }
    }
  })

  beforeEach(() => {
    process.env.CHRISTMAS_CAMPAIGN_ENABLED = 'true'
  })

  afterEach(() => {
    if (prevCampaignFlag === undefined) delete process.env.CHRISTMAS_CAMPAIGN_ENABLED
    else process.env.CHRISTMAS_CAMPAIGN_ENABLED = prevCampaignFlag
  })

  it('1. Cô lập kiến trúc: src/data/products.js (PROTECTED-DATA) nguyên vẹn và toàn bộ video/asset nằm riêng trong christmas/', () => {
    // Catalog gốc trong src/data/products.js giữ nguyên 100% giá khóa
    assert.equal(baseProducts.length, 6)
    const galaxiaBase = baseProducts.find((p) => p.slug === 'galaxia-set')
    const felizBase = baseProducts.find((p) => p.slug === 'feliz-set')
    const blancaBase = baseProducts.find((p) => p.slug === 'blanca-set')

    assert.equal(galaxiaBase.price, 498000)
    assert.equal(galaxiaBase.originalPrice, null)
    assert.equal(galaxiaBase.discount, 0)

    assert.equal(felizBase.price, 698000)
    assert.equal(felizBase.originalPrice, null)
    assert.equal(felizBase.discount, 0)

    assert.equal(blancaBase.price, 989000)
    assert.equal(blancaBase.originalPrice, null)
    assert.equal(blancaBase.discount, 0)

    // Media chiến dịch nằm gọn trong public/campaigns/christmas/
    const assetDir = path.join(ROOT_DIR, 'public/campaigns/christmas')
    for (const file of [
      'qns-hero-desktop.mp4',
      'qns-hero-desktop-poster.jpg',
      'qns-hero-mobile.mp4',
      'qns-hero-mobile-poster.jpg',
    ]) {
      const fullPath = path.join(assetDir, file)
      assert.equal(fs.existsSync(fullPath), true, `Thiếu file media chiến dịch: ${file}`)
      assert.ok(fs.statSync(fullPath).size > 10_000, `File media chiến dịch bị rỗng: ${file}`)
    }
    assert.equal(fs.existsSync(path.join(ROOT_DIR, 'public/videos')), false, 'Không để sót thư mục public/videos ngoài campaign')

    // Hero component chiến dịch cấu hình đúng 5s auto-loop, desktop/mobile video và chiều cao gọn
    const heroSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src/campaigns/christmas/client/ChristmasHeroBanner.jsx'),
      'utf8'
    )
    assert.match(heroSource, /aspect-\[9\/10\]/)
    assert.match(heroSource, /md:aspect-\[16\/8\.2\]/)
    assert.match(heroSource, /setTimeout\(next, INTERVAL_MS\)/)
    assert.equal(CHRISTMAS_CAMPAIGN_CONFIG.heroIntervalMs, 5000)

    // Section2Hero không vi phạm Rules of Hooks (early return trước hooks) và StickyMobileAtc hiển thị giá gốc
    const section2HeroSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/sections/Section2Hero.jsx'),
      'utf8'
    )
    assert.match(section2HeroSource, /return <DefaultHeroSlideshow \/>/)

    const stickyAtcSource = fs.readFileSync(
      path.join(ROOT_DIR, 'src/components/product/StickyMobileAtc.jsx'),
      'utf8'
    )
    assert.match(stickyAtcSource, /product\.originalPrice\s*>\s*product\.price/)
  })

  it('2. Công tắc bật/tắt (Kill-Switch) hoạt động chuẩn xác trên Production, Dev và Test', () => {
    assert.equal(isChristmasCampaignEnabled({ NODE_ENV: 'production' }, []), true)
    assert.equal(isChristmasCampaignEnabled({ NODE_ENV: 'development' }, []), true)
    assert.equal(isChristmasCampaignEnabled({}, []), true)
    assert.equal(isChristmasCampaignEnabled({ NODE_ENV: 'production', CHRISTMAS_CAMPAIGN_ENABLED: 'false' }, []), false)
    assert.equal(isChristmasCampaignEnabled({ NODE_ENV: 'production', VITE_CHRISTMAS_CAMPAIGN_ENABLED: 'false' }, []), false)
    assert.equal(isChristmasCampaignEnabled({ NODE_ENV: 'test' }, []), false)
    assert.equal(isChristmasCampaignEnabled({ NODE_ENV: 'test', CHRISTMAS_CAMPAIGN_ENABLED: 'true' }, []), true)
  })

  it('3. Lớp phủ giá giảm 30% giữ nguyên originalPrice và hoàn nguyên 100% khi tắt chiến dịch', () => {
    const campaignProducts = getChristmasProducts(baseProducts)
    assert.equal(campaignProducts.length, 6)
    assert.deepEqual(
      campaignProducts.map((p) => p.slug),
      ['galaxia-set', 'feliz-set', 'mary-set', 'yellow-set', 'pink-set', 'blanca-set']
    )

    for (const p of campaignProducts) {
      assert.equal(p.discount, 30)
      assert.ok(p.originalPrice > p.price)
      assert.equal(p.price, Math.round(p.originalPrice * 0.7))
      assert.equal(p.sectionLabel, 'BST Giáng Sinh - Christmas Collection')
    }

    // Dữ liệu gốc vẫn bất biến
    assert.equal(baseProducts.find((p) => p.slug === 'feliz-set').price, 698000)

    // Đối soát giỏ hàng khi bật chiến dịch (nâng cấp từ giá cũ -> giá Christmas)
    const upgradedCartItem = reconcileChristmasCartItem(
      { id: 'the-classic-set-Đỏ-S', productId: 'the-classic-set', slug: 'feliz-set', price: 698000, quantity: 1 },
      baseProducts
    )
    assert.equal(upgradedCartItem.price, 488600)
    assert.equal(upgradedCartItem.originalPrice, 698000)

    // Khi tắt chiến dịch -> tự động hoàn nguyên về giá gốc
    process.env.CHRISTMAS_CAMPAIGN_ENABLED = 'false'
    const revertedProducts = getChristmasProducts(baseProducts)
    assert.equal(revertedProducts.find((p) => p.slug === 'feliz-set').price, 698000)
    assert.equal(revertedProducts.find((p) => p.slug === 'feliz-set').originalPrice, null)

    const revertedCartItem = reconcileChristmasCartItem(upgradedCartItem, baseProducts)
    assert.equal(revertedCartItem.price, 698000)
    assert.equal(revertedCartItem.originalPrice, null)
  })

  it('4. E2E Pricing Parity: Khớp 0đ từ Catalog -> Checkout Preview -> Server Validator -> VietQR -> Webhook -> Lưu DB', async () => {
    const campaignProducts = getChristmasProducts(baseProducts)

    for (const product of campaignProducts) {
      for (const paymentMethod of ['COD', 'BANK_TRANSFER']) {
        const clientTotals = calculateOrderTotals({
          subtotal: product.price,
          paymentMethod,
        })
        const preview = previewCheckoutBenefits({
          subtotal: product.price,
          paymentMethod,
        })

        assert.equal(preview.pricingPreview.subtotal, clientTotals.subtotal)
        assert.equal(preview.pricingPreview.shippingFee, clientTotals.shippingFee)
        assert.equal(preview.pricingPreview.totalDiscount, clientTotals.totalDiscount)
        assert.equal(preview.pricingPreview.expectedTotal, clientTotals.total)

        const validated = validateChristmasOrderPricing({
          items: [{ productId: product.id, productName: product.name, quantity: 1, unitPrice: product.price }],
          payment: { method: paymentMethod },
          subtotal: clientTotals.subtotal,
          total: clientTotals.total,
        })
        assert.equal(validated.isValid, true, `${product.name} (${paymentMethod}) lỗi: ${validated.error}`)
        assert.equal(validated.summary.total, clientTotals.total)
      }

      // Từ chối giá niêm yết cũ khi chiến dịch Christmas đang chạy
      const staleRes = validateChristmasOrderPricing({
        items: [{ productId: product.id, productName: product.name, quantity: 1, unitPrice: product.originalPrice }],
        payment: { method: 'COD' },
        subtotal: product.originalPrice,
        total: product.originalPrice,
      })
      assert.equal(staleRes.isValid, false, `Phải từ chối giá cũ của ${product.name} khi đang chạy chiến dịch`)
    }

    // Kiểm tra đơn kết hợp Gold (10%) + QNS10 (10%) + VietQR (10%) + Split Shipping (+30k)
    const mixedSplitRes = validateChristmasOrderPricing(
      {
        items: [
          { productId: 'the-classic-set', quantity: 1, unitPrice: 488600 },
          { productId: 'the-evening-edit', quantity: 1, unitPrice: 692300 },
        ],
        payment: { method: 'BANK_TRANSFER' },
        deliveryOption: 'SPLIT_SHIPPING',
        voucherCode: 'QNS10',
        subtotal: 1180900,
        total: 890876,
      },
      { loyaltyMember: { id: 'mem_xmas_gold', tier: 'GOLD', status: 'active' } }
    )
    assert.equal(mixedSplitRes.isValid, true)
    assert.equal(mixedSplitRes.summary.total, 890876)

    // Luồng đầy đủ: Submit đơn VietQR -> Tạo mã VietQR -> Webhook từ chối thiếu tiền -> Webhook khớp đủ tiền -> PAID
    const feliz = getChristmasProductBySlugOrId('feliz-set')
    const felizQrTotals = calculateOrderTotals({ subtotal: feliz.price, paymentMethod: 'BANK_TRANSFER' })
    assert.equal(felizQrTotals.total, 449740)

    const orderId = `QNS-XMAS-QR-${Date.now()}`
    cleanupOrderIds.push(orderId)

    const submitRes = await handleOrderSubmit({
      orderId,
      customer: { fullName: 'Khách Giáng Sinh', phone: '0912345678', email: 'christmas.test@example.com' },
      shipping: { address: '12 Phố Huế', ward: 'Phường Phố Huế', district: 'Hai Bà Trưng', city: 'Hà Nội' },
      items: [
        {
          productId: feliz.id,
          slug: feliz.slug,
          productName: feliz.name,
          color: 'Đỏ',
          size: 'S',
          quantity: 1,
          unitPrice: feliz.price,
          totalPrice: feliz.price,
        },
      ],
      subtotal: felizQrTotals.subtotal,
      shippingFee: felizQrTotals.shippingFee,
      discount: felizQrTotals.totalDiscount,
      total: felizQrTotals.total,
      payment: { method: 'BANK_TRANSFER', methodLabel: 'Chuyển khoản VietQR' },
    })
    assert.equal(submitRes.status, 200, JSON.stringify(submitRes.data))

    const qrRes = await getPaymentQrData(orderId)
    assert.equal(qrRes.ok, true)
    assert.equal(qrRes.data.total, 449740)
    assert.match(qrRes.data.vietQrUrl, /amount=449740/)

    // Webhook chuyển thiếu tiền -> AMOUNT_MISMATCH, không đổi PAID
    const mismatchWebhook = await handlePaymentWebhook({
      headers: { authorization: `Apikey ${process.env.SEPAY_WEBHOOK_API_KEY}` },
      body: {
        id: `tx-xmas-bad-${Date.now()}`,
        transferAmount: 400000,
        content: `Thanh toan ${orderId}`,
        gateway: 'Vietcombank',
      },
    })
    assert.equal(mismatchWebhook.status, 200)
    assert.equal(mismatchWebhook.data.outcome, 'AMOUNT_MISMATCH')
    assert.equal(orderPersistence.get(orderId).payment.status, 'AWAITING_PAYMENT')

    // Webhook chuyển chính xác 449.740đ -> PAID & lưu SQLite chuẩn
    const validWebhook = await handlePaymentWebhook({
      headers: { authorization: `Apikey ${process.env.SEPAY_WEBHOOK_API_KEY}` },
      body: {
        id: `tx-xmas-ok-${Date.now()}`,
        transferAmount: 449740,
        content: `Thanh toan ${orderId}`,
        gateway: 'Vietcombank',
      },
    })
    assert.equal(validWebhook.status, 200)
    assert.equal(validWebhook.data.outcome, 'MATCHED_PAID')
    const savedOrder = orderPersistence.get(orderId)
    assert.equal(savedOrder.payment.status, 'PAID')
    assert.equal(savedOrder.total, 449740)

    const dbRow = getDb().prepare('SELECT total, subtotal, discount, shipping_fee, payment_status FROM orders WHERE order_id = ?').get(orderId)
    assert.equal(dbRow.total, 449740)
    assert.equal(dbRow.subtotal, 488600)
    assert.equal(dbRow.discount, 48860)
    assert.equal(dbRow.shipping_fee, 10000)
    assert.equal(dbRow.payment_status, 'PAID')
  })

  it('5. Chatbot (knowledgeBase, localAdvisor, outputGuard, persona) đồng bộ giá -30% khi bật và hoàn nguyên khi tắt', () => {
    const summary = getAllProductsSummary()
    assert.equal(summary.find((p) => p.slug === 'galaxia-set').price, 348600)

    const chunks = retrieveKnowledge('Tư vấn mẫu Mary Set', 2)
    assert.match(chunks[0].text, /488\.600đ/)
    assert.match(chunks[0].text, /698\.000đ/)

    const adv = generateLocalAdvisorResponse('Tư vấn mẫu Feliz Set')
    assert.match(adv.reply, /488\.600đ/)
    assert.match(adv.reply, /698\.000đ/)
    assert.equal(adv.product.price, 488600)
    assert.equal(adv.product.originalPrice, 698000)

    const guarded = guardOutput(adv.reply, { activeVoucherCodes: ['QNS10'] })
    assert.equal(guarded.isValid, true, `OutputGuard chặn nhầm: ${guarded.violations.join(', ')}`)

    // Cho phép mức giá sau Voucher QNS10 + VietQR + ship trên giá Christmas
    const comboGuard = guardOutput(
      'Dạ mẫu FELIZ SET áp dụng QNS10 + VietQR và phí ship 10.000 VND tổng còn 405.766 VND (tiền hàng 395.766 VND) ạ.',
      { activeVoucherCodes: ['QNS10'] }
    )
    assert.equal(comboGuard.isValid, true, `OutputGuard chặn nhầm combo Christmas: ${comboGuard.violations.join(', ')}`)

    const liveFacts = buildLiveFacts()
    for (const num of getChristmasValidPriceNumbers(baseProducts)) {
      assert.equal(liveFacts.validPriceNumbers.includes(num), true)
    }

    const prompt = buildSystemPrompt({ liveFacts, relevantChunks: chunks })
    assert.match(prompt, /488\.600đ/)
    assert.match(prompt, /348\.600đ/)
    assert.match(prompt, /692\.300đ/)

    // Tắt chiến dịch -> Chatbot quay về giá gốc
    process.env.CHRISTMAS_CAMPAIGN_ENABLED = 'false'
    const baseAdv = generateLocalAdvisorResponse('Tư vấn mẫu Feliz Set')
    assert.match(baseAdv.reply, /698\.000đ/)
    assert.doesNotMatch(baseAdv.reply, /488\.600đ/)
    assert.equal(baseAdv.product.price, 698000)
    assert.equal(baseAdv.product.originalPrice, null)
  })

  it('6. Giả lập xóa vật lý thư mục christmas/ & các khối [START/END]: Website hoạt động nguyên vẹn 100%, 0 lỗi ReferenceError/Build', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qns-xmas-strip-'))
    const hookFiles = [
      'src/components/sections/Section2Hero.jsx',
      'src/components/sections/Section3FeaturedProducts.jsx',
      'src/hooks/useProduct.js',
      'src/components/ui/WishlistDrawer.jsx',
      'src/store/cartStore.js',
      'server/apiHandler.js',
      'server/lib/chat/knowledgeBase.js',
      'server/lib/chat/liveFacts.js',
      'server/lib/chat/localAdvisor.js',
      'server/lib/chat/outputGuard.js',
    ]

    try {
      for (const item of ['package.json', 'index.html', 'vite.config.js', 'tailwind.config.js', 'postcss.config.js', 'src', 'server']) {
        const srcPath = path.join(ROOT_DIR, item)
        if (!fs.existsSync(srcPath)) continue
        const destPath = path.join(tempDir, item)
        fs.cpSync(srcPath, destPath, {
          recursive: true,
          filter: (src) => !src.includes(`${path.sep}campaigns${path.sep}christmas`),
        })
      }

      const nodeModulesLink = path.join(tempDir, 'node_modules')
      fs.symlinkSync(path.join(ROOT_DIR, 'node_modules'), nodeModulesLink, 'junction')

      const stripBlockRegex = /[^\S\r\n]*\/\/\s*──\s*\[START SEASONAL CAMPAIGN: CHRISTMAS\][\s\S]*?\[END SEASONAL CAMPAIGN: CHRISTMAS\][^\r\n]*(?:\r?\n)?/g

      for (const relPath of hookFiles) {
        const fullPath = path.join(tempDir, relPath)
        const original = fs.readFileSync(fullPath, 'utf8')
        assert.match(original, /\[START SEASONAL CAMPAIGN: CHRISTMAS\]/, `Thiếu marker trong ${relPath}`)
        const stripped = original.replace(stripBlockRegex, '')
        assert.doesNotMatch(stripped, /christmas/i, `Vẫn còn tham chiếu christmas sau khi gỡ ở ${relPath}`)
        fs.writeFileSync(fullPath, stripped, 'utf8')
      }

      // 1. Kiểm tra backend modules chạy thật sau khi xóa sạch chiến dịch Christmas
      const verifyScript = `
        import assert from 'node:assert/strict';
        import { handleOrderSubmit } from './server/apiHandler.js';
        import { retrieveKnowledge, getAllProductsSummary, buildWebsiteSizeGuideReply } from './server/lib/chat/knowledgeBase.js';
        import { buildLiveFacts } from './server/lib/chat/liveFacts.js';
        import { generateLocalAdvisorResponse } from './server/lib/chat/localAdvisor.js';
        import { guardOutput } from './server/lib/chat/outputGuard.js';
        import { buildSystemPrompt } from './server/lib/chat/persona.js';

        assert.equal(getAllProductsSummary().find((p) => p.slug === 'feliz-set').price, 698000);
        assert.match(retrieveKnowledge('Feliz Set', 1)[0].text, /698\\.000đ/);
        assert.match(buildWebsiteSizeGuideReply(), /FELIZ SET/);
        const adv = generateLocalAdvisorResponse('Tư vấn mẫu Feliz Set');
        assert.equal(adv.product.price, 698000);
        assert.equal(adv.product.originalPrice, null);
        assert.equal(guardOutput(adv.reply).isValid, true);
        assert.equal(guardOutput('Giá 488.600 VND').isValid, false);
        const prompt = buildSystemPrompt({ liveFacts: buildLiveFacts(), relevantChunks: [] });
        assert.match(prompt, /698\\.000đ/);

        const xmasOrderRejected = await handleOrderSubmit({
          orderId: 'QNS-STRIP-BAD-' + Date.now(),
          customer: { fullName: 'Test Strip', phone: '0912345678', email: 'strip@example.com' },
          items: [{ productId: 'the-classic-set', productName: 'FELIZ SET', quantity: 1, unitPrice: 488600 }],
          subtotal: 488600,
          total: 498600,
          payment: { method: 'COD' },
        });
        assert.equal(xmasOrderRejected.status, 400);

        const baseOrderOk = await handleOrderSubmit({
          orderId: 'QNS-STRIP-OK-' + Date.now(),
          customer: { fullName: 'Test Strip', phone: '0912345678', email: 'strip@example.com' },
          shipping: { address: '12 Phố Huế', ward: 'Phố Huế', district: 'Hai Bà Trưng', city: 'Hà Nội' },
          items: [{ productId: 'the-classic-set', productName: 'FELIZ SET', color: 'Đỏ', size: 'S', quantity: 1, unitPrice: 698000 }],
          subtotal: 698000,
          shippingFee: 0,
          discount: 0,
          total: 698000,
          payment: { method: 'COD', methodLabel: 'COD' },
        });
        assert.equal(baseOrderOk.status, 200);
        console.log('STRIP_BACKEND_OK');
      `
      const verifyScriptPath = path.join(tempDir, 'verify-stripped.mjs')
      fs.writeFileSync(verifyScriptPath, verifyScript, 'utf8')

      const backendOut = execFileSync(
        process.execPath,
        ['--import', pathToFileURL(path.join(ROOT_DIR, 'tests/setup/no-real-network.mjs')).href, verifyScriptPath],
        {
          cwd: tempDir,
          env: { ...process.env, NODE_ENV: 'test', NO_AUTO_LISTEN: 'true' },
          encoding: 'utf8',
        }
      )
      assert.match(backendOut, /STRIP_BACKEND_OK/)

      // 2. Kiểm tra Vite build thành công 100% khi không còn thư mục src/campaigns/christmas
      const viteBin = path.join(ROOT_DIR, 'node_modules/vite/bin/vite.js')
      execFileSync(process.execPath, [viteBin, 'build'], {
        cwd: tempDir,
        env: { ...process.env, NODE_ENV: 'production' },
        encoding: 'utf8',
      })
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
