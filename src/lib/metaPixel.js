/**
 * Meta Pixel (Facebook Pixel) E-commerce Standard Events Helper
 * Pixel ID: 2357982348292801
 */

function safeFbq(...args) {
  try {
    if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
      window.fbq(...args)
    }
  } catch {
    // Ignore client tracking blocks (e.g. AdBlock / privacy extensions)
  }
}

export function trackPixelPageView() {
  safeFbq('track', 'PageView')
}

export function trackPixelViewContent(product) {
  if (!product) return
  const price = Number(product.price) || 0
  const productId = String(product.id || product.slug || product.name || '')
  safeFbq('track', 'ViewContent', {
    content_name: product.name || '',
    content_category: 'Sleepwear',
    content_ids: productId ? [productId] : [],
    content_type: 'product',
    value: price,
    currency: 'VND',
  })
}

export function trackPixelAddToCart(item, addedQuantity = 1) {
  if (!item) return
  const qty = Math.max(1, Number(addedQuantity ?? item.quantity) || 1)
  const unitPrice = Number(item.price || item.unitPrice) || 0
  const productId = String(item.productId || item.id || item.slug || item.name || '')
  safeFbq('track', 'AddToCart', {
    content_name: item.name || item.productName || '',
    content_category: 'Sleepwear',
    content_ids: productId ? [productId] : [],
    contents: [
      {
        id: productId,
        quantity: qty,
        item_price: unitPrice,
      },
    ],
    content_type: 'product',
    value: unitPrice * qty,
    currency: 'VND',
  })
}

export function trackPixelInitiateCheckout(items = [], totalValue = 0) {
  if (!Array.isArray(items) || items.length === 0) return
  const contentIds = []
  const contents = []
  let numItems = 0

  for (const item of items) {
    const id = String(item.productId || item.id || item.slug || item.name || '')
    const qty = Math.max(1, Number(item.quantity) || 1)
    const unitPrice = Number(item.price || item.unitPrice) || 0
    if (id && !contentIds.includes(id)) contentIds.push(id)
    contents.push({ id, quantity: qty, item_price: unitPrice })
    numItems += qty
  }

  const computedTotal =
    Number(totalValue) > 0
      ? Number(totalValue)
      : items.reduce((sum, i) => sum + (Number(i.price || i.unitPrice) || 0) * (Number(i.quantity) || 1), 0)

  safeFbq('track', 'InitiateCheckout', {
    content_ids: contentIds,
    contents,
    content_type: 'product',
    num_items: numItems,
    value: computedTotal,
    currency: 'VND',
  })
}

export function trackPixelPurchase(order) {
  if (!order) return
  const orderId = String(order.orderId || order.id || '').trim()
  if (!orderId) return

  // Chống gửi trùng sự kiện Purchase khi khách F5 hoặc chuyển qua lại giữa các trang trạng thái đơn
  const dedupKey = `qns_fb_pixel_purchased_${orderId}`
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(dedupKey)) {
      return
    }
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(dedupKey)) {
      return
    }
  } catch {}

  const items = Array.isArray(order.items) ? order.items : []
  const contentIds = []
  const contents = []
  let numItems = 0

  for (const item of items) {
    const id = String(item.productId || item.id || item.productName || item.name || '')
    const qty = Math.max(1, Number(item.quantity) || 1)
    const unitPrice = Number(item.unitPrice || item.price) || 0
    if (id && !contentIds.includes(id)) contentIds.push(id)
    contents.push({ id, quantity: qty, item_price: unitPrice })
    numItems += qty
  }

  const totalValue = Number(order.total) || 0

  safeFbq(
    'track',
    'Purchase',
    {
      content_ids: contentIds,
      contents,
      content_type: 'product',
      num_items: numItems || 1,
      value: totalValue,
      currency: 'VND',
      order_id: orderId,
    },
    { eventID: `purchase_${orderId}` }
  )

  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(dedupKey, '1')
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(dedupKey, '1')
  } catch {}
}
