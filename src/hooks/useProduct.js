import { products as baseProducts } from '../data/products'
// ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
import { getChristmasProducts } from '../campaigns/christmas/shared/christmasCatalog'
// ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
import { LEGACY_PRODUCT_SLUG_REDIRECTS, resolveCanonicalProductSlug } from '../lib/productUtils'

export function useProduct(slug) {
  let products = baseProducts
  // ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
  products = getChristmasProducts(baseProducts)
  // ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
  const canonicalSlug = resolveCanonicalProductSlug(slug)
  const isLegacySlug = Boolean(slug && LEGACY_PRODUCT_SLUG_REDIRECTS[String(slug).toLowerCase()])
  const product = products.find(
    (p) => p.slug === canonicalSlug || p.id === canonicalSlug || p.slug === slug || p.id === slug
  )
  const related = product
    ? products
        .filter((p) => product.relatedProducts?.includes(p.slug) || product.relatedProducts?.includes(p.id))
        .sort((a, b) => a.price - b.price)
    : []
  return { product: product || null, related, isLegacySlug }
}
