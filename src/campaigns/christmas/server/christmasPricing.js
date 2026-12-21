/**
 * [SEASONAL CAMPAIGN: CHRISTMAS] — Server-side Pricing Validator cho chiến dịch Giáng Sinh (-30%)
 * Thực thi độc lập bên ngoài `server/lib/pricingValidator.js` (file khóa PROTECTED-DATA.md).
 * Đảm bảo giá sản phẩm từ trang chi tiết -> giỏ hàng -> checkout -> VietQR -> webhook -> lưu đơn khớp 0đ.
 */

import { products as baseCatalogProducts } from '../../../data/products.js'
import { validateVoucher } from '../../../../server/lib/voucherValidator.js'
import { calculateOrderTotals } from '../../../lib/pricingCalculator.js'
import { analyzeCartFulfillment, resolveCanonicalProductSlug } from '../../../lib/productUtils.js'
import { LOYALTY_TIERS } from '../../../../server/lib/loyalty/loyaltyConfig.js'
import { getChristmasProducts } from '../shared/christmasCatalog.js'
import { isChristmasCampaignEnabled } from '../shared/christmasConfig.js'

export function validateChristmasOrderPricing(order, options = {}) {
  if (!order || !Array.isArray(order.items) || order.items.length === 0) {
    return {
      isValid: false,
      error: 'Đơn hàng không có sản phẩm nào',
    }
  }

  // Giới hạn tối đa 01 mã giảm giá / đơn hàng
  if (
    (Array.isArray(order.voucherCodes) && order.voucherCodes.length > 1) ||
    (Array.isArray(order.voucherCode) && order.voucherCode.length > 1)
  ) {
    return {
      isValid: false,
      error: 'Mỗi đơn hàng chỉ được áp dụng tối đa 01 mã giảm giá (Voucher).',
    }
  }
  const rawVoucherCode = Array.isArray(order.voucherCode)
    ? String(order.voucherCode[0] || '').trim()
    : String(order.voucherCode || '').trim()
  if (rawVoucherCode.includes(',') || rawVoucherCode.includes(';')) {
    return {
      isValid: false,
      error: 'Mỗi đơn hàng chỉ được áp dụng tối đa 01 mã giảm giá (Voucher).',
    }
  }

  const activeCatalog = getChristmasProducts(baseCatalogProducts, {
    force: options.forceChristmas === true || isChristmasCampaignEnabled(),
  })

  let calculatedSubtotal = 0
  const validatedItems = []
  const matchedProducts = []

  for (const item of order.items) {
    const rawIdOrSlug = String(item.productId || item.slug || '').trim()
    const canonicalSlug = resolveCanonicalProductSlug(rawIdOrSlug)
    const catalogProduct = activeCatalog.find(
      (p) =>
        p.id === rawIdOrSlug ||
        p.slug === rawIdOrSlug ||
        p.slug === canonicalSlug ||
        p.name?.toLowerCase() === item.productName?.toLowerCase()
    )

    if (!catalogProduct) {
      return {
        isValid: false,
        error: `Sản phẩm "${item.productName || item.productId}" không tồn tại trong danh mục`,
      }
    }

    const rawQty = Number(item.quantity)
    if (!Number.isInteger(rawQty) || rawQty <= 0) {
      return {
        isValid: false,
        error: `Số lượng sản phẩm "${catalogProduct.name}" không hợp lệ (yêu cầu số nguyên dương, nhận: ${item.quantity})`,
      }
    }
    const quantity = rawQty

    const officialUnitPrice = catalogProduct.price
    const officialTotalPrice = officialUnitPrice * quantity
    calculatedSubtotal += officialTotalPrice

    if (item.unitPrice !== undefined && Number(item.unitPrice) !== officialUnitPrice) {
      return {
        isValid: false,
        error: `Đơn giá của "${catalogProduct.name}" không khớp (Server: ${officialUnitPrice}đ, Client: ${item.unitPrice}đ)`,
      }
    }

    matchedProducts.push(catalogProduct)
    validatedItems.push({
      ...item,
      productId: catalogProduct.id,
      slug: catalogProduct.slug,
      productName: catalogProduct.name,
      unitPrice: officialUnitPrice,
      originalPrice: catalogProduct.originalPrice ?? null,
      totalPrice: officialTotalPrice,
      quantity,
    })
  }

  const { isMixed } = analyzeCartFulfillment(matchedProducts)
  const normalizedDeliveryOption =
    isMixed && order.deliveryOption === 'SPLIT_SHIPPING' ? 'SPLIT_SHIPPING' : 'COMBINED'

  const verifiedMember = options?.loyaltyMember || null
  const verifiedStatus = verifiedMember?.status ?? verifiedMember?.member_status
  const verifiedMemberId = verifiedMember?.member_id || verifiedMember?.id || null
  const tierConfig =
    verifiedMember && verifiedStatus === 'active'
      ? LOYALTY_TIERS[verifiedMember.tier || 'MEMBER'] || LOYALTY_TIERS.MEMBER
      : null
  const tierDiscountPercent = tierConfig?.discountPercent || 0

  let validatedVoucherData = null
  if (rawVoucherCode) {
    const voucherRes = validateVoucher(rawVoucherCode, {
      accountId: options?.accountId || order.customer?.accountId || null,
      memberId: verifiedMemberId,
      subtotal: calculatedSubtotal,
    })

    if (!voucherRes.isValid) {
      return {
        isValid: false,
        error: voucherRes.error || 'Mã ưu đãi không hợp lệ hoặc đã được sử dụng',
      }
    }

    validatedVoucherData = voucherRes.voucher
  }

  const paymentMethod = order.payment?.method
  if (!paymentMethod || !['COD', 'BANK_TRANSFER'].includes(paymentMethod)) {
    return {
      isValid: false,
      error: `Phương thức thanh toán không hợp lệ ("${paymentMethod}"). Chỉ chấp nhận COD hoặc BANK_TRANSFER.`,
    }
  }

  const totals = calculateOrderTotals({
    subtotal: calculatedSubtotal,
    tierDiscountPercent,
    voucher: validatedVoucherData,
    paymentMethod,
    isMixedPreOrder: isMixed,
    deliveryOption: normalizedDeliveryOption,
  })

  const clientSubtotal = Number(order.subtotal)
  const clientTotal = Number(order.total)

  if (!isNaN(clientSubtotal) && clientSubtotal !== totals.subtotal) {
    return {
      isValid: false,
      error: `Tạm tính không hợp lệ (Server: ${totals.subtotal}đ, Client: ${clientSubtotal}đ)`,
    }
  }

  if (!isNaN(clientTotal) && clientTotal !== totals.total) {
    return {
      isValid: false,
      error: `Tổng thanh toán không hợp lệ (Server: ${totals.total}đ, Client: ${clientTotal}đ)`,
    }
  }

  return {
    isValid: true,
    summary: {
      subtotal: totals.subtotal,
      tierDiscountPercent: totals.tierDiscountPercent,
      tierDiscountAmount: Math.min(totals.tierDiscountAmount, totals.subtotal),
      baseShippingFee: totals.baseShippingFee,
      splitShippingFee: totals.splitShippingFee,
      shippingFee: totals.shippingFee,
      deliveryOption: totals.deliveryOption,
      isMixedPreOrder: isMixed,
      discount: totals.totalDiscount,
      bankTransferDiscount: totals.bankTransferDiscount,
      voucherDiscount: totals.voucherDiscount,
      voucherCode: validatedVoucherData ? validatedVoucherData.code : null,
      total: totals.total,
      items: validatedItems,
    },
  }
}
