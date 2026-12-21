/**
 * [SEASONAL CAMPAIGN: CHRISTMAS] — Lớp phủ danh mục & giá khuyến mãi 30%
 * Đọc từ src/data/products.js (chỉ đọc, KHÔNG chỉnh sửa file khóa PROTECTED-DATA.md).
 * Khi tắt hoặc gỡ bỏ chiến dịch, toàn bộ sản phẩm tự động trả về nguyên giá gốc.
 */

import { products as baseCatalogProducts } from '../../../data/products.js'
import { resolveCanonicalProductSlug } from '../../../lib/productUtils.js'
import { CHRISTMAS_CAMPAIGN_CONFIG, isChristmasCampaignEnabled } from './christmasConfig.js'

const MAX_CART_ITEM_QTY = 20

export function calculateChristmasDiscountedPrice(basePrice, discountPercent = CHRISTMAS_CAMPAIGN_CONFIG.discountPercent) {
  const numericBase = Math.max(0, Math.round(Number(basePrice) || 0))
  const validDiscount = Math.max(0, Math.min(100, Number(discountPercent) || 0))
  return Math.round(numericBase * ((100 - validDiscount) / 100))
}

export function applyChristmasDiscountToProduct(product, options = {}) {
  if (!product || typeof product !== 'object') return product
  const forceEnabled = options.force === true
  if (!forceEnabled && !isChristmasCampaignEnabled()) {
    return product
  }

  const basePrice = Number(product.originalPrice && product.originalPrice > product.price ? product.originalPrice : product.price) || 0
  const discountedPrice = calculateChristmasDiscountedPrice(basePrice, CHRISTMAS_CAMPAIGN_CONFIG.discountPercent)

  return {
    ...product,
    price: discountedPrice,
    originalPrice: basePrice,
    discount: CHRISTMAS_CAMPAIGN_CONFIG.discountPercent,
    sectionLabel: CHRISTMAS_CAMPAIGN_CONFIG.sectionLabel,
  }
}

export function getChristmasProducts(baseProducts = baseCatalogProducts, options = {}) {
  const list = Array.isArray(baseProducts) ? baseProducts : baseCatalogProducts
  if (options.force !== true && !isChristmasCampaignEnabled()) {
    return list
  }
  return list
    .map((product) => applyChristmasDiscountToProduct(product, options))
    .sort((a, b) => a.price - b.price)
}

export function getChristmasProductBySlugOrId(slugOrId, baseProducts = baseCatalogProducts, options = {}) {
  if (!slugOrId) return null
  const activeList = getChristmasProducts(baseProducts, options)
  const raw = String(slugOrId).trim()
  const canonical = resolveCanonicalProductSlug(raw)
  return (
    activeList.find(
      (p) =>
        p.id === raw ||
        p.slug === raw ||
        p.slug === canonical ||
        p.id === canonical ||
        p.name?.toLowerCase() === raw.toLowerCase()
    ) || null
  )
}

export function reconcileChristmasCartItem(item, baseProducts = baseCatalogProducts, options = {}) {
  if (!item || typeof item !== 'object') return item
  const activeList = getChristmasProducts(baseProducts, options)
  const rawSlug = String(item.slug || item.productId || '').trim()
  const canonicalSlug = resolveCanonicalProductSlug(rawSlug)
  const matched = activeList.find(
    (p) =>
      p.id === item.productId ||
      p.slug === rawSlug ||
      p.slug === canonicalSlug ||
      (item.name && p.name?.toLowerCase() === String(item.name).toLowerCase())
  )
  const qty = Math.max(1, Math.min(MAX_CART_ITEM_QTY, Math.floor(Number(item.quantity) || 1)))
  if (!matched) {
    return { ...item, quantity: qty }
  }
  return {
    ...item,
    price: matched.price,
    originalPrice: matched.originalPrice ?? null,
    quantity: qty,
  }
}

export function getChristmasValidPriceNumbers(baseProducts = baseCatalogProducts) {
  const discountedProducts = getChristmasProducts(baseProducts, { force: true })
  const values = new Set()

  for (const p of discountedProducts) {
    const unit = Number(p.price) || 0
    const orig = Number(p.originalPrice) || 0
    if (unit > 0) {
      values.add(unit)
      values.add(unit + 10000) // COD < 500k + ship 10k
      const qr = Math.round(unit * 0.9)
      values.add(qr) // VietQR -10% (hoặc QNS10 -10%)
      values.add(qr + 10000) // VietQR -10% + ship 10k
      const qns10AndQr = Math.round(qr * 0.9)
      values.add(qns10AndQr) // QNS10 (-10%) + VietQR (-10%)
      values.add(qns10AndQr + 10000) // QNS10 + VietQR + ship 10k
      values.add(unit * 2) // 2 sản phẩm cùng mẫu
      values.add(unit * 2 + 30000) // + phụ phí tách giao 30k
      values.add(Math.round(unit * 2 * 0.9))
      values.add(Math.round(unit * 2 * 0.9) + 30000)
    }
    if (orig > 0) {
      values.add(orig)
    }
  }

  // Các tổ hợp phổ biến (ví dụ Feliz + Blanca)
  const feliz = discountedProducts.find((p) => p.slug === 'feliz-set')?.price || 488600
  const galaxia = discountedProducts.find((p) => p.slug === 'galaxia-set')?.price || 348600
  const blanca = discountedProducts.find((p) => p.slug === 'blanca-set')?.price || 692300
  for (const pairTotal of [feliz + blanca, galaxia + feliz, galaxia + blanca]) {
    values.add(pairTotal)
    values.add(pairTotal + 30000)
    values.add(Math.round(pairTotal * 0.9))
    values.add(Math.round(pairTotal * 0.9) + 30000)
  }

  return Array.from(values)
}
