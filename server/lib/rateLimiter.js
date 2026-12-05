/**
 * Lightweight IP-based Sliding Window Rate Limiter Middleware
 * Sử dụng getClientIp(req) hỗ trợ Cloudflare (khi TRUST_CLOUDFLARE=true) & giới hạn kích thước Map chống OOM.
 */
import { getClientIp } from './clientIp.js'

const requestRecords = new Map()
const MAX_RATE_LIMIT_KEYS = 10000

// Dọn dẹp cache IP cũ định kỳ mỗi 5 phút
const cleanupInterval = setInterval(() => {
  const now = Date.now()
  for (const [key, records] of requestRecords.entries()) {
    const validRecords = records.filter((timestamp) => now - timestamp < 3600000)
    if (validRecords.length === 0) {
      requestRecords.delete(key)
    } else {
      requestRecords.set(key, validRecords)
    }
  }
}, 300000)

if (cleanupInterval.unref) {
  cleanupInterval.unref()
}

/**
 * Tạo middleware rate limiter
 * @param {Object} options
 * @param {number} options.windowMs - Khoảng thời gian tính (ms), mặc định 60s
 * @param {number} options.max - Số request tối đa trong khoảng thời gian, mặc định 30
 * @param {string} options.message - Thông báo lỗi khi vượt quá giới hạn
 * @param {Function} [options.keyGenerator] - Tùy biến hàm sinh key nhận diện
 */
export function createRateLimiter({
  windowMs = 60 * 1000,
  max = 30,
  message = 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau giây lát.',
  keyGenerator = null,
} = {}) {
  return (req, res, next) => {
    const ip = getClientIp(req)
    const identifier = typeof keyGenerator === 'function' ? keyGenerator(req) : ip
    const key = `${req.baseUrl || req.path}:${identifier}`
    const now = Date.now()

    let timestamps = requestRecords.get(key) || []
    // Lọc các timestamps nằm trong windowMs
    timestamps = timestamps.filter((t) => now - t < windowMs)

    if (timestamps.length >= max) {
      const retryAfterSec = Math.ceil((timestamps[0] + windowMs - now) / 1000)
      res.setHeader('Retry-After', retryAfterSec)
      if (typeof res.status === 'function') {
        return res.status(429).json({
          success: false,
          error: message,
          retryAfter: retryAfterSec,
        })
      } else {
        res.statusCode = 429
        res.setHeader('Content-Type', 'application/json')
        return res.end(
          JSON.stringify({
            success: false,
            error: message,
            retryAfter: retryAfterSec,
          })
        )
      }
    }

    timestamps.push(now)
    if (!requestRecords.has(key) && requestRecords.size >= MAX_RATE_LIMIT_KEYS) {
      const oldestKey = requestRecords.keys().next().value
      if (oldestKey !== undefined) requestRecords.delete(oldestKey)
    }
    requestRecords.set(key, timestamps)
    if (typeof next === 'function') {
      next()
    }
  }
}
