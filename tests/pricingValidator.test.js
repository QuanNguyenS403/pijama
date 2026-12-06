import test from 'node:test'
import assert from 'node:assert/strict'
import { validateOrderPricing } from '../server/lib/pricingValidator.js'

test('PricingValidator: Tính đúng giá đơn hàng COD trên 500k (Freeship toàn quốc)', () => {
  const order = {
    orderId: 'QNS-TEST-001',
    customer: { email: 'test@example.com' },
    payment: { method: 'COD' },
    items: [
      {
        productId: 'the-classic-set',
        productName: 'Feliz',
        unitPrice: 698000,
        quantity: 1,
        totalPrice: 698000,
      },
    ],
    subtotal: 698000,
    shippingFee: 0,
    discount: 0,
    total: 698000,
  }

  const result = validateOrderPricing(order)
  assert.equal(result.isValid, true)
  assert.equal(result.summary.subtotal, 698000)
  assert.equal(result.summary.shippingFee, 0)
  assert.equal(result.summary.discount, 0)
  assert.equal(result.summary.total, 698000)
})

test('PricingValidator: Tính đúng đơn hàng Bank Transfer trên 500k (Freeship + Giảm 10%)', () => {
  const order = {
    orderId: 'QNS-TEST-002',
    customer: { email: 'test@example.com' },
    payment: { method: 'BANK_TRANSFER' },
    items: [
      {
        productId: 'the-evening-edit',
        productName: 'BLANCA SET',
        unitPrice: 989000,
        quantity: 1,
        totalPrice: 989000,
      },
    ],
    subtotal: 989000,
    shippingFee: 0,
    discount: 98900, // 10% của 989.000đ
    total: 890100,   // 989.000 - 98.900
  }

  const result = validateOrderPricing(order)
  assert.equal(result.isValid, true)
  assert.equal(result.summary.subtotal, 989000)
  assert.equal(result.summary.shippingFee, 0)
  assert.equal(result.summary.discount, 98900)
  assert.equal(result.summary.total, 890100)
})

test('PricingValidator: Từ chối đơn hàng khi client cố tình sửa giảm đơn giá (P0-1 Security)', () => {
  const tamperedOrder = {
    orderId: 'QNS-TAMPER-001',
    customer: { email: 'hacker@example.com' },
    payment: { method: 'COD' },
    items: [
      {
        productId: 'the-evening-edit', // Giá thật là 989.000đ
        productName: 'BLANCA SET',
        unitPrice: 1000, // Hack giá thành 1.000đ
        quantity: 1,
        totalPrice: 1000,
      },
    ],
    subtotal: 1000,
    shippingFee: 10000,
    discount: 0,
    total: 11000,
  }

  const result = validateOrderPricing(tamperedOrder)
  assert.equal(result.isValid, false)
  assert.match(result.error, /không khớp/i)
})

test('PricingValidator: Từ chối đơn hàng khi client cố tình sửa tổng tiền thanh toán', () => {
  const tamperedOrder = {
    orderId: 'QNS-TAMPER-002',
    customer: { email: 'hacker@example.com' },
    payment: { method: 'COD' },
    items: [
      {
        productId: 'the-classic-set',
        productName: 'Feliz',
        unitPrice: 698000,
        quantity: 1,
        totalPrice: 698000,
      },
    ],
    subtotal: 698000,
    shippingFee: 0,
    discount: 0,
    total: 50000, // Giá đúng là 698.000đ nhưng client gửi 50.000đ
  }

  const result = validateOrderPricing(tamperedOrder)
  assert.equal(result.isValid, false)
  assert.match(result.error, /Tổng thanh toán không hợp lệ/i)
})

test('PricingValidator: Từ chối đơn hàng với mã sản phẩm không tồn tại', () => {
  const fakeOrder = {
    orderId: 'QNS-FAKE-001',
    customer: { email: 'fake@example.com' },
    payment: { method: 'COD' },
    items: [
      {
        productId: 'fake-product-999',
        productName: 'Fake Product',
        unitPrice: 100000,
        quantity: 1,
        totalPrice: 100000,
      },
    ],
    subtotal: 100000,
    total: 110000,
  }

  const result = validateOrderPricing(fakeOrder)
  assert.equal(result.isValid, false)
  assert.match(result.error, /không tồn tại/i)
})

test('PricingValidator: Tính đúng đơn hàng COD dưới 500k (Ship đồng giá 10.000đ)', () => {
  const order = {
    orderId: 'QNS-TEST-COD-UNDER-500K',
    customer: { email: 'test@example.com' },
    payment: { method: 'COD' },
    items: [
      {
        productId: 'the-cafe-look',
        productName: 'GALAXIA SET',
        unitPrice: 498000,
        quantity: 1,
        totalPrice: 498000,
      },
    ],
    subtotal: 498000,
    shippingFee: 10000,
    discount: 0,
    total: 508000,
  }

  const result = validateOrderPricing(order)
  assert.equal(result.isValid, true)
  assert.equal(result.summary.subtotal, 498000)
  assert.equal(result.summary.baseShippingFee, 10000)
  assert.equal(result.summary.shippingFee, 10000)
  assert.equal(result.summary.discount, 0)
  assert.equal(result.summary.total, 508000)
})

test('PricingValidator: Tính đúng đơn hàng Bank Transfer dưới 500k (Giảm 10% + Ship 10.000đ)', () => {
  const order = {
    orderId: 'QNS-TEST-QR-UNDER-500K',
    customer: { email: 'test@example.com' },
    payment: { method: 'BANK_TRANSFER' },
    items: [
      {
        productId: 'the-cafe-look',
        productName: 'GALAXIA SET',
        unitPrice: 498000,
        quantity: 1,
        totalPrice: 498000,
      },
    ],
    subtotal: 498000,
    shippingFee: 10000,
    discount: 49800,
    total: 458200,
  }

  const result = validateOrderPricing(order)
  assert.equal(result.isValid, true)
  assert.equal(result.summary.subtotal, 498000)
  assert.equal(result.summary.shippingFee, 10000)
  assert.equal(result.summary.discount, 49800)
  assert.equal(result.summary.total, 458200)
})

test('PricingValidator: Từ chối đơn dưới 500k nếu client gửi mức ship cũ 30.000đ', () => {
  const oldShipOrder = {
    orderId: 'QNS-TEST-OLD-SHIP-30K',
    customer: { email: 'test@example.com' },
    payment: { method: 'COD' },
    items: [
      {
        productId: 'the-cafe-look',
        productName: 'GALAXIA SET',
        unitPrice: 498000,
        quantity: 1,
        totalPrice: 498000,
      },
    ],
    subtotal: 498000,
    shippingFee: 30000,
    discount: 0,
    total: 528000,
  }

  const result = validateOrderPricing(oldShipOrder)
  assert.equal(result.isValid, false)
  assert.match(result.error, /Tổng thanh toán không hợp lệ/i)
})
