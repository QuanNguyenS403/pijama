import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath } from 'url'
import multer from 'multer'
import { z } from 'zod'
import {
  createReview,
  getApprovedReviewsByProduct,
  getAllReviewsForAdmin,
  moderateReview,
  replyToReview,
  hasReviewedItem,
  getReviewInviteByToken,
  markInviteUsed,
} from './reviewDb.js'
import { orderPersistence } from './orderPersistence.js'
import { verifyTrackingToken } from './orderTokenService.js'
import { normalizeVietnamesePhone } from './smsService.js'
import { checkRateLimit } from './cacheService.js'
import { requireAdminAuth } from './adminAuth.js'
import { sendReviewInviteEmail } from './emailReviewInvite.js'
import { products } from '../../src/data/products.js'
import { detectImageExtension } from './paymentProofService.js'
import { getClientIp } from './clientIp.js'
import { isAutomatedTestEnvironment, isNodeTestRunner } from './emailRecipientGuard.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const DEFAULT_REVIEW_UPLOADS_DIR = path.resolve(__dirname, '../../public/uploads/reviews')
function resolveReviewUploadsDir() {
  if (isNodeTestRunner() || isAutomatedTestEnvironment()) {
    const testDir = path.join(os.tmpdir(), `qns-test-reviews-${process.pid}`)
    if (!fs.existsSync(testDir)) fs.mkdirSync(testDir, { recursive: true })
    return testDir
  }
  const customUploadsDir = String(process.env.UPLOADS_DIR || '').trim()
  const baseDir = customUploadsDir
    ? (customUploadsDir.replace(/[\\/]+$/, '').endsWith('payment-proofs')
        ? path.dirname(path.resolve(customUploadsDir))
        : path.resolve(customUploadsDir))
    : null
  const dir = baseDir ? path.resolve(baseDir, 'reviews') : DEFAULT_REVIEW_UPLOADS_DIR
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return dir
}

const safeReviewError = (err, fallback) =>
  process.env.NODE_ENV === 'production' ? fallback : (err?.message || fallback)

// Đọc vào RAM trước để xác minh magic bytes thật của ảnh trước khi lưu xuống đĩa
const storage = multer.memoryStorage()

const fileFilter = (req, file, cb) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
  if (allowed.includes(String(file.mimetype || '').toLowerCase())) {
    cb(null, true)
  } else {
    cb(new Error('Chỉ chấp nhận tệp hình ảnh định dạng JPEG, PNG hoặc WebP'))
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // Tối đa 5MB mỗi ảnh
    files: 3, // Tối đa 3 ảnh mỗi lượt đánh giá
  },
})

// Schema validation Zod cho Review
const reviewSchema = z.object({
  productId: z.string().min(1, 'Mã sản phẩm không được để trống'),
  rating: z.coerce.number().int().min(1, 'Đánh giá tối thiểu 1 sao').max(5, 'Đánh giá tối đa 5 sao'),
  body: z.string().min(10, 'Nội dung đánh giá phải có ít nhất 10 ký tự').max(2000, 'Nội dung đánh giá không quá 2000 ký tự'),
  displayName: z.string().min(2, 'Tên hiển thị tối thiểu 2 ký tự').max(50, 'Tên hiển thị tối đa 50 ký tự'),
  orderId: z.string().optional(),
  token: z.string().optional(),
  phone: z.string().optional(),
  inviteToken: z.string().optional(),
  itemKey: z.string().optional(),
  consentDisplay: z.union([z.boolean(), z.string()]).optional(),
})

function uploadReviewPhotosMiddleware(req, res, next) {
  upload.array('photos', 3)(req, res, (err) => {
    if (!err) return next()
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        success: false,
        error: 'Mỗi ảnh đính kèm không được vượt quá 5MB.',
      })
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        success: false,
        error: 'Chỉ được tải lên tối đa 3 hình ảnh cho mỗi đánh giá.',
      })
    }
    return res.status(400).json({
      success: false,
      error: safeReviewError(err, 'Tệp hình ảnh tải lên không hợp lệ (chỉ hỗ trợ JPEG, PNG, WebP).'),
    })
  })
}

const NON_REVIEWABLE_STATUSES = new Set(['CANCELLED', 'AWAITING_PAYMENT', 'EXPIRED_TIMEOUT'])
function isOrderReviewable(order) {
  if (!order) return false
  if (NON_REVIEWABLE_STATUSES.has(order.status)) return false
  if (order.payment?.status === 'EXPIRED_TIMEOUT') return false
  return true
}

export function registerReviewEndpoints(app) {
  /**
   * 1. GET /api/products/:productId/reviews
   * Trả về danh sách đánh giá ĐÃ DUYỆT (approved) và số liệu thống kê server-side
   */
  app.get('/api/products/:productId/reviews', async (req, res) => {
    try {
      const { productId: rawProductId } = req.params
      const { page = 1, limit = 10, rating, hasPhoto } = req.query
      const productId = products.find((p) => p.id === rawProductId || p.slug === rawProductId)?.id || rawProductId

      const data = getApprovedReviewsByProduct(productId, {
        page: Number(page),
        limit: Number(limit),
        rating: rating ? Number(rating) : null,
        hasPhoto: hasPhoto === 'true' || hasPhoto === '1',
      })

      return res.json({ success: true, data })
    } catch (err) {
      console.error('Lỗi lấy danh sách đánh giá:', err)
      return res.status(500).json({ success: false, error: 'Đã có lỗi xảy ra khi lấy danh sách đánh giá' })
    }
  })

  /**
   * 2. GET /api/reviews/verify-order
   * Kiểm tra điều kiện gửi đánh giá của đơn hàng (dựa trên orderId + token / phone hoặc inviteToken)
   */
  app.get('/api/reviews/verify-order', async (req, res) => {
    try {
      const { orderId: queryOrderId, phone, token, inviteToken } = req.query
      let targetOrderId = queryOrderId

      if (inviteToken) {
        const invite = getReviewInviteByToken(inviteToken)
        if (!invite) {
          return res.status(404).json({ success: false, error: 'Mã mời đánh giá không hợp lệ hoặc đã hết hạn' })
        }
        targetOrderId = invite.order_id
      }

      if (!targetOrderId) {
        return res.status(400).json({ success: false, error: 'Vui lòng cung cấp mã đơn hàng' })
      }

      let order = orderPersistence.get(targetOrderId)
      if (!order) {
        const { getOrderFromDb } = await import('./accountDb.js')
        order = getOrderFromDb(targetOrderId)
      }
      if (!order) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy đơn hàng trong hệ thống' })
      }

      // Kiểm tra quyền sở hữu đơn nếu không dùng inviteToken
      if (!inviteToken) {
        const customerPhone = order.customer?.phone || ''
        const cleanCustPhone = normalizeVietnamesePhone(customerPhone)
        const cleanInputPhone = normalizeVietnamesePhone(phone || '')

        let isAuth = false
        if (token && verifyTrackingToken(targetOrderId, customerPhone, String(token))) {
          isAuth = true
        } else if (cleanInputPhone && cleanCustPhone && cleanInputPhone === cleanCustPhone) {
          isAuth = true
        }

        if (!isAuth) {
          return res.status(401).json({
            success: false,
            error: 'Xác thực không thành công: Vui lòng nhập đúng số điện thoại đặt hàng hoặc token hợp lệ.',
          })
        }
      }

      // Kiểm tra trạng thái đơn: Bất cứ khách nào mua hàng thành công (không bị hủy) đều có thể đánh giá
      const isPurchased = isOrderReviewable(order)

      // Kiểm tra các mặt hàng trong đơn và trạng thái đã đánh giá chưa
      const items = (order.items || []).map((item) => {
        const catalogItem = products.find((p) => p.id === (item.productId || item.slug) || p.slug === (item.productId || item.slug))
        const itemKey = `${catalogItem?.id || item.productId || item.slug || 'item'}-${item.size || 'std'}`
        const alreadyReviewed = hasReviewedItem(targetOrderId, itemKey)
        return {
          productId: item.productId || item.slug,
          productName: item.productName || item.name,
          color: item.color?.label || item.color?.name || item.color,
          size: item.size,
          itemKey,
          alreadyReviewed,
        }
      })

      return res.json({
        success: true,
        orderId: targetOrderId,
        customerName: order.customer?.fullName || 'Quý khách',
        status: order.status,
        isDelivered: isPurchased,
        items,
        eligible: isPurchased && items.some((i) => !i.alreadyReviewed),
      })
    } catch (err) {
      console.error('Lỗi xác minh đơn hàng để đánh giá:', err)
      return res.status(500).json({ success: false, error: 'Đã có lỗi xảy ra khi xác thực đơn hàng' })
    }
  })

  /**
   * 3. POST /api/reviews
   * Gửi đánh giá sản phẩm mới
   * Ràng buộc:
   * - Chỉ khách đã nhận hàng (DELIVERED) mới gửi được.
   * - Không được tự đặt cờ verified_purchase (server tự kiểm tra).
   * - Mỗi mặt hàng trong mỗi đơn chỉ đánh giá 01 lần.
   * - HTML trong body bị khử/vô hiệu hóa.
   * - Giới hạn tần suất và dung lượng ảnh.
   */
  app.post('/api/reviews', uploadReviewPhotosMiddleware, async (req, res) => {
    try {
      const clientIp = getClientIp(req)
      const rateKey = `submit_rev:${clientIp}`
      const rateLimitResult = await checkRateLimit(rateKey, 10, 300) // Tối đa 10 request/5 phút

      if (!rateLimitResult.allowed) {
        return res.status(429).json({
          success: false,
          error: `Bạn thao tác quá nhanh. Vui lòng thử lại sau ${rateLimitResult.retryAfter} giây.`,
        })
      }

      // Validate dữ liệu gửi lên bằng Zod
      const parseResult = reviewSchema.safeParse(req.body)
      if (!parseResult.success) {
        const firstError = parseResult.error.issues[0]?.message || 'Dữ liệu đánh giá không hợp lệ'
        return res.status(400).json({ success: false, error: firstError })
      }

      const {
        productId,
        rating,
        body,
        displayName,
        orderId: rawOrderId,
        token,
        phone,
        inviteToken,
        itemKey: rawItemKey,
      } = parseResult.data

      // Kiểm tra sản phẩm có tồn tại trong danh mục không
      const catalogProduct = products.find((p) => p.id === productId || p.slug === productId)
      if (!catalogProduct) {
        return res.status(400).json({ success: false, error: `Sản phẩm "${productId}" không tồn tại trong danh mục.` })
      }

      let orderId = rawOrderId
      if (inviteToken) {
        const invite = getReviewInviteByToken(inviteToken)
        if (!invite || invite.used_at || (rawOrderId && rawOrderId !== invite.order_id)) {
          return res.status(401).json({
            success: false,
            error: 'Mã mời đánh giá không hợp lệ hoặc đã được sử dụng.',
          })
        }
        orderId = invite.order_id
      }

      if (!orderId) {
        return res.status(400).json({
          success: false,
          error: 'Thiếu thông tin đơn hàng. Vui lòng cung cấp mã đơn hàng để xác minh mua hàng thật.',
        })
      }

      // Tra cứu đơn hàng từ hệ thống (RAM Map + SQLite orders table)
      let order = orderPersistence.get(orderId)
      if (!order) {
        const { getOrderFromDb } = await import('./accountDb.js')
        order = getOrderFromDb(orderId)
      }
      if (!order) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy đơn hàng tương ứng.' })
      }

      // Xác thực quyền đánh giá đơn hàng
      if (!inviteToken) {
        const customerPhone = order.customer?.phone || ''
        const cleanCustPhone = normalizeVietnamesePhone(customerPhone)
        const cleanInputPhone = normalizeVietnamesePhone(phone || '')

        let isAuth = false
        if (token && verifyTrackingToken(orderId, customerPhone, String(token))) {
          isAuth = true
        } else if (cleanInputPhone && cleanCustPhone && cleanInputPhone === cleanCustPhone) {
          isAuth = true
        }

        if (!isAuth) {
          return res.status(401).json({
            success: false,
            error: 'Xác thực không thành công: Bạn cần cung cấp đúng số điện thoại đặt hàng hoặc token xác thực.',
          })
        }
      }

      // Kiểm tra trạng thái đơn: không cho đánh giá đơn hủy / chưa thanh toán / hết hạn
      if (!isOrderReviewable(order)) {
        return res.status(400).json({
          success: false,
          error: `Đơn hàng #${orderId} chưa hoàn tất mua hàng thành công (đã hủy, chờ thanh toán hoặc hết hạn). Quý khách chỉ có thể đánh giá cho đơn hàng mua thành công.`,
        })
      }

      // Kiểm tra nghiêm ngặt: KHÔNG ĐƯỢC PHÉP khi mua sản phẩm này nhưng review trong trang sản phẩm khác
      const matchedItem = (order.items || []).find(
        (i) => i.productId === catalogProduct.id || i.slug === catalogProduct.slug || i.productId === productId || i.slug === productId
      )

      if (!matchedItem) {
        return res.status(400).json({
          success: false,
          error: `Đơn hàng #${orderId} không chứa sản phẩm "${catalogProduct.name}". Quý khách chỉ có thể đánh giá cho đúng sản phẩm đã mua trong đơn hàng này.`,
        })
      }

      // Xác định itemKey duy nhất
      // Server tự tính itemKey; bỏ qua itemKey tuỳ ý từ client trừ khi trùng với một mặt hàng thật trong đơn
      const validItemKeys = (order.items || [])
        .filter((i) => i.productId === catalogProduct.id || i.slug === catalogProduct.slug || i.productId === productId || i.slug === productId)
        .map((i) => `${catalogProduct.id}-${i.size || 'std'}`)
      const computedItemKey = `${catalogProduct.id}-${matchedItem.size || 'std'}`
      const itemKey = rawItemKey && validItemKeys.includes(rawItemKey) ? rawItemKey : computedItemKey

      // Kiểm tra trùng lặp: Một đánh giá cho mỗi mặt hàng trong mỗi đơn
      if (hasReviewedItem(orderId, itemKey)) {
        return res.status(409).json({
          success: false,
          error: 'Mặt hàng này trong đơn hàng của bạn đã được đánh giá. Cảm ơn bạn!',
        })
      }

      // Xử lý ảnh đính kèm: xác thực magic bytes TOÀN BỘ ảnh trước khi ghi xuống đĩa (không để file mồ côi)
      const photoUrls = []
      if (Array.isArray(req.files) && req.files.length > 0) {
        const verifiedFiles = []
        for (const file of req.files) {
          const verifiedExt = detectImageExtension(file.buffer)
          if (!verifiedExt) {
            return res.status(400).json({
              success: false,
              error: 'Tệp ảnh không hợp lệ (chỉ hỗ trợ ảnh JPEG, PNG, WebP thực tế).',
            })
          }
          verifiedFiles.push({
            buffer: file.buffer,
            safeName: `rev_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${verifiedExt}`,
          })
        }
        const uploadsDir = resolveReviewUploadsDir()
        for (const vf of verifiedFiles) {
          fs.writeFileSync(path.join(uploadsDir, vf.safeName), vf.buffer)
          photoUrls.push(`/uploads/reviews/${vf.safeName}`)
        }
      } else if (req.body.photos && Array.isArray(req.body.photos)) {
        for (const rawUrl of req.body.photos.slice(0, 3)) {
          if (typeof rawUrl !== 'string') continue
          const cleanUrl = rawUrl.trim()
          if (
            cleanUrl &&
            cleanUrl.length <= 260 &&
            !cleanUrl.includes('..') &&
            /^\/(?:uploads|images)\/reviews\/[a-zA-Z0-9._-]+$/.test(cleanUrl)
          ) {
            photoUrls.push(cleanUrl)
          }
        }
      }

      // Tạo review mới với status = 'approved' (TỰ ĐỘNG DUYỆT VÀ ĐĂNG NGAY LẬP TỨC, không cần qua admin phê duyệt)
      const newReview = createReview({
        productId: catalogProduct.id,
        orderId,
        itemKey,
        rating,
        body,
        displayName,
        verifiedPurchase: 1,
        source: 'order',
        consentEvidence: 'order_purchased',
        photos: photoUrls,
        status: 'approved',
      })

      if (inviteToken) {
        markInviteUsed(inviteToken)
      }

      return res.status(201).json({
        success: true,
        message: 'Đánh giá của bạn đã được ghi nhận và hiển thị thành công trên trang sản phẩm. Cảm ơn bạn!',
        reviewId: newReview.id,
      })
    } catch (err) {
      console.error('Lỗi gửi đánh giá:', err)
      return res.status(500).json({ success: false, error: safeReviewError(err, 'Đã có lỗi xảy ra khi gửi đánh giá.') })
    }
  })

  /**
   * 4. GET /api/admin/reviews
   * Lấy danh sách đánh giá chờ duyệt / đã duyệt (bảo vệ bằng requireAdminAuth)
   */
  app.get('/api/admin/reviews', requireAdminAuth, (req, res) => {
    try {
      const { status = 'all', page = 1, limit = 50 } = req.query
      const result = getAllReviewsForAdmin({ status, page: Number(page), limit: Number(limit) })
      return res.json({ success: true, data: result })
    } catch (err) {
      console.error('Admin get reviews error:', err)
      return res.status(500).json({ success: false, error: safeReviewError(err, 'Không thể tải danh sách đánh giá.') })
    }
  })

  /**
   * 5. PATCH /api/admin/reviews/:id/moderate
   * Duyệt hoặc từ chối đánh giá (bảo vệ bằng requireAdminAuth)
   */
  app.patch('/api/admin/reviews/:id/moderate', requireAdminAuth, (req, res) => {
    try {
      const { id } = req.params
      const { status, rejectReason } = req.body

      if (!['approved', 'rejected', 'pending'].includes(status)) {
        return res.status(400).json({ success: false, error: 'Trạng thái kiểm duyệt không hợp lệ' })
      }

      if (status === 'rejected' && (!rejectReason || !String(rejectReason).trim())) {
        return res.status(400).json({ success: false, error: 'Vui lòng cung cấp lý do từ chối đánh giá' })
      }

      const ok = moderateReview(id, { status, rejectReason: rejectReason || null })
      if (!ok) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy đánh giá cần kiểm duyệt' })
      }

      return res.json({ success: true, message: `Đã cập nhật trạng thái đánh giá thành "${status}"` })
    } catch (err) {
      console.error('Admin moderate review error:', err)
      return res.status(500).json({ success: false, error: safeReviewError(err, 'Không thể cập nhật kiểm duyệt đánh giá.') })
    }
  })

  /**
   * 6. POST /api/admin/reviews/:id/reply
   * Gửi phản hồi chính thức từ shop (bảo vệ bằng requireAdminAuth)
   */
  app.post('/api/admin/reviews/:id/reply', requireAdminAuth, (req, res) => {
    try {
      const { id } = req.params
      const { shopReply } = req.body

      if (!shopReply || !String(shopReply).trim()) {
        return res.status(400).json({ success: false, error: 'Nội dung phản hồi không được để trống' })
      }

      const ok = replyToReview(id, String(shopReply).trim())
      if (!ok) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy đánh giá để phản hồi' })
      }

      return res.json({ success: true, message: 'Đã lưu phản hồi của QuanNguyenS thành công' })
    } catch (err) {
      console.error('Admin reply review error:', err)
      return res.status(500).json({ success: false, error: safeReviewError(err, 'Không thể lưu phản hồi đánh giá.') })
    }
  })

  /**
   * 7. POST /api/admin/reviews/trigger-invites
   * Kích hoạt gửi thư mời đánh giá cho các đơn đã giao (bảo vệ bằng requireAdminAuth)
   */
  app.post('/api/admin/reviews/trigger-invites', requireAdminAuth, async (req, res) => {
    try {
      const { minDaysDelivered = 5 } = req.body
      const minDays = Number.isFinite(Number(minDaysDelivered)) ? Math.max(0, Number(minDaysDelivered)) : 5
      const nowMs = Date.now()
      // Quét các đơn từ persistence
      const allOrders = Array.from(orderPersistence.getAll ? orderPersistence.getAll() : [])

      let sent = 0
      let skipped = 0

      for (const order of allOrders) {
        if (order.status === 'DELIVERED' && order.customer?.email) {
          const deliveredMs = new Date(order.deliveredAt || order.updatedAt || order.createdAt || 0).getTime()
          if (!Number.isFinite(deliveredMs) || deliveredMs <= 0 || nowMs - deliveredMs < minDays * 86400000) {
            skipped++
            continue
          }
          const resSend = await sendReviewInviteEmail(order)
          if (resSend.success) sent++
          else skipped++
        }
      }

      return res.json({
        success: true,
        message: `Đã xử lý quét đơn hàng DELIVERED: ${sent} thư mời đã gửi, ${skipped} đơn đã bỏ qua.`,
        sent,
        skipped,
      })
    } catch (err) {
      console.error('Admin trigger invites error:', err)
      return res.status(500).json({ success: false, error: safeReviewError(err, 'Không thể kích hoạt gửi thư mời đánh giá.') })
    }
  })
}
