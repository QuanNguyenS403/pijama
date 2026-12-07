import { saveCustomerOrderLocally } from './orderSync'

/**
 * Service gửi thông tin đơn hàng lên Backend API
 */
export async function submitOrder(orderPayload) {
  try {
    const response = await fetch('/api/orders/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify(orderPayload),
    })

    const data = await response.json()

    if (!response.ok || !data.success) {
      // If server returned an explicit error
      throw new Error(data.error || data.message || 'Lỗi xử lý đơn hàng từ máy chủ')
    }

    const serverOrderId = data.orderId || orderPayload.orderId
    const resolvedCreatedAt =
      data.createdAt || orderPayload.createdAt || orderPayload.orderDate || new Date().toISOString()
    const resolvedStatus = data.status || orderPayload.status || 'PENDING'
    const resolvedPaymentStatus = data.paymentStatus || orderPayload.payment?.status

    const enrichedOrder = {
      ...orderPayload,
      orderId: serverOrderId,
      id: serverOrderId,
      status: resolvedStatus,
      createdAt: resolvedCreatedAt,
      orderDate: orderPayload.orderDate || resolvedCreatedAt,
      orderDateVN: data.orderDateVN || orderPayload.orderDateVN || '',
      placedOnThisDevice: true,
      customer: {
        ...(orderPayload.customer || {}),
        accountId: data.accountId !== undefined ? data.accountId : (orderPayload.customer?.accountId ?? null),
      },
      paymentStatus: resolvedPaymentStatus,
      payment: orderPayload.payment
        ? {
            ...orderPayload.payment,
            ...(resolvedPaymentStatus ? { status: resolvedPaymentStatus } : {}),
            transferContent: serverOrderId,
          }
        : orderPayload.payment,
      ...(data.trackingToken ? { trackingToken: data.trackingToken } : {}),
    }

    // Persist to local storage & permanent archive via single source of truth
    const persistedOrder = saveCustomerOrderLocally(enrichedOrder) || enrichedOrder

    return {
      success: true,
      orderId: data.orderId || orderPayload.orderId,
      trackingToken: data.trackingToken || orderPayload.trackingToken || '',
      message: data.message || 'Đơn hàng đã được ghi nhận thành công',
      order: persistedOrder,
    }
  } catch (error) {
    console.warn('Backend API submission failed:', error.message)

    return {
      success: false,
      orderId: orderPayload.orderId,
      error: error.message || 'Không thể kết nối đến máy chủ xử lý đơn hàng.',
      message:
        error.message ||
        'Không thể kết nối đến máy chủ xử lý đơn hàng. Vui lòng thử lại hoặc gọi Hotline 0973 486 218.',
      order: null,
      isOfflineFallback: false,
    }
  }
}
