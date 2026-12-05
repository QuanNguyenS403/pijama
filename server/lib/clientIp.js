// server/lib/clientIp.js
// Giải mã IP thực của khách qua Cloudflare (CF-Connecting-IP) một cách an toàn chống giả mạo,
// và middleware tùy chọn khóa origin trực tiếp trên Render khi ENFORCE_CLOUDFLARE_ORIGIN=true.
// Dải IP Cloudflare chính thức cập nhật 05/12/2026 từ https://www.cloudflare.com/ips/

import crypto from 'crypto'
import net from 'net'

export const CLOUDFLARE_IPV4_CIDRS = [
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '108.162.192.0/18',
  '131.0.72.0/22',
  '141.101.64.0/18',
  '162.158.0.0/15',
  '172.64.0.0/13',
  '173.245.48.0/20',
  '188.114.96.0/20',
  '190.93.240.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
]

export const CLOUDFLARE_IPV6_CIDRS = [
  '2400:cb00::/32',
  '2405:8100::/32',
  '2405:b500::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
]

function normalizeIp(raw) {
  let ip = String(raw || '').trim()
  if (!ip) return ''
  if (ip.toLowerCase().startsWith('::ffff:')) {
    const v4 = ip.slice(7)
    if (net.isIPv4(v4)) return v4
  }
  return ip
}

function ipv4ToInt(ip) {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10))
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return null
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
}

function parseIpv6ToBigInt(ip) {
  const clean = ip.split('%')[0].toLowerCase()
  const halves = clean.split('::')
  if (halves.length > 2) return null

  const parseGroups = (segment) => (segment ? segment.split(':').filter((x) => x.length > 0) : [])
  const left = parseGroups(halves[0])
  const right = halves.length === 2 ? parseGroups(halves[1]) : []
  const missing = 8 - (left.length + right.length)
  if ((halves.length === 1 && missing !== 0) || missing < 0) return null

  const fullGroups = [...left, ...Array(missing).fill('0'), ...right]
  if (fullGroups.length !== 8) return null

  let result = 0n
  for (const grp of fullGroups) {
    const val = Number.parseInt(grp, 16)
    if (!Number.isFinite(val) || val < 0 || val > 0xffff) return null
    result = (result << 16n) + BigInt(val)
  }
  return result
}

const PARSED_V4_CIDRS = CLOUDFLARE_IPV4_CIDRS.map((cidr) => {
  const [netIp, prefixStr] = cidr.split('/')
  const prefix = Number.parseInt(prefixStr, 10)
  const base = ipv4ToInt(netIp)
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0
  return { base: base & mask, mask }
})

const PARSED_V6_CIDRS = CLOUDFLARE_IPV6_CIDRS.map((cidr) => {
  const [netIp, prefixStr] = cidr.split('/')
  const prefix = BigInt(Number.parseInt(prefixStr, 10))
  const base = parseIpv6ToBigInt(netIp)
  const shift = 128n - prefix
  return { netPrefix: base >> shift, shift }
})

export function isCloudflareIp(rawIp) {
  const ip = normalizeIp(rawIp)
  if (!ip) return false
  if (net.isIPv4(ip)) {
    const intIp = ipv4ToInt(ip)
    if (intIp === null) return false
    return PARSED_V4_CIDRS.some(({ base, mask }) => ((intIp & mask) >>> 0) === base)
  }
  if (net.isIPv6(ip)) {
    const bigIp = parseIpv6ToBigInt(ip)
    if (bigIp === null) return false
    return PARSED_V6_CIDRS.some(({ netPrefix, shift }) => (bigIp >> shift) === netPrefix)
  }
  return false
}

function isPrivateOrLoopbackIp(rawIp) {
  const ip = normalizeIp(rawIp)
  if (!ip) return true
  if (net.isIPv4(ip)) {
    if (ip.startsWith('10.') || ip.startsWith('127.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) {
      return true
    }
    const octets = ip.split('.').map((n) => Number.parseInt(n, 10))
    if (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) return true
    if (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127) return true
    return false
  }
  const lower = ip.toLowerCase()
  return lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')
}

function isRequestFromCloudflare(req) {
  const remoteIp = normalizeIp(req?.socket?.remoteAddress || req?.ip || '')
  if (isCloudflareIp(remoteIp)) {
    return true
  }

  // Nếu peer kết nối trực tiếp là IP public không thuộc Cloudflare -> từ chối tin X-Forwarded-For / CF-Connecting-IP
  if (remoteIp && !isPrivateOrLoopbackIp(remoteIp)) {
    return false
  }

  // Trên Render: Cloudflare -> Render Load Balancer (IP nội bộ/loopback) -> Node.
  // X-Forwarded-For thường kết thúc bằng <CF_EDGE_IP> (hoặc <CF_EDGE_IP>, <INTERNAL_LB_IP>).
  const xffRaw = req?.headers?.['x-forwarded-for']
  if (typeof xffRaw === 'string' && xffRaw.trim()) {
    const hops = xffRaw
      .split(',')
      .map((s) => normalizeIp(s))
      .filter((s) => s && net.isIP(s))
    for (let i = hops.length - 1; i >= 0; i--) {
      if (isPrivateOrLoopbackIp(hops[i])) continue
      return isCloudflareIp(hops[i])
    }
  }
  return false
}

/**
 * Lấy IP thực của khách truy cập:
 * - Khi TRUST_CLOUDFLARE=true và request thực sự đi qua dải IP chính thức của Cloudflare,
 *   ưu tiên CF-Connecting-IP (đã xác thực net.isIP).
 * - Khi đi trực tiếp (hoặc TRUST_CLOUDFLARE=false), bỏ qua CF-Connecting-IP để chống giả mạo IP rate-limit.
 */
export function getClientIp(req) {
  const trustCf = String(process.env.TRUST_CLOUDFLARE || '').trim().toLowerCase() === 'true'
  if (
    process.env.NODE_ENV !== 'production' &&
    !trustCf &&
    req?.headers?.['x-forwarded-for'] &&
    !req?.app?.get?.('trust proxy')
  ) {
    const devXff = String(req.headers['x-forwarded-for']).split(',')[0].trim()
    if (devXff) {
      return devXff
    }
  }
  if (trustCf && req?.headers?.['cf-connecting-ip']) {
    const cfIp = normalizeIp(req.headers['cf-connecting-ip'])
    if (cfIp && net.isIP(cfIp) && isRequestFromCloudflare(req)) {
      return cfIp
    }
  }

  const reqIp = normalizeIp(req?.ip || '')
  if (!trustCf && reqIp) {
    return reqIp
  }
  if (reqIp && !isPrivateOrLoopbackIp(reqIp) && !isCloudflareIp(reqIp)) {
    return reqIp
  }

  if (trustCf) {
    const xffRaw = req?.headers?.['x-forwarded-for']
    if (typeof xffRaw === 'string' && xffRaw.trim()) {
      const hops = xffRaw
        .split(',')
        .map((s) => normalizeIp(s))
        .filter((s) => s && net.isIP(s))
      for (let i = hops.length - 1; i >= 0; i--) {
        if (!isPrivateOrLoopbackIp(hops[i]) && !isCloudflareIp(hops[i])) {
          return hops[i]
        }
      }
    }
  }

  return normalizeIp(req?.ip || req?.socket?.remoteAddress || '') || 'unknown'
}

function sha256Digest(val) {
  return crypto.createHash('sha256').update(String(val || ''), 'utf8').digest()
}

/**
 * Middleware tùy chọn chặn truy cập trực tiếp vào *.onrender.com vượt mặt Cloudflare WAF.
 * Chỉ kích hoạt khi ENFORCE_CLOUDFLARE_ORIGIN=true VÀ có CLOUDFLARE_ORIGIN_SECRET.
 * Bỏ qua /livez, /readyz, /robots.txt để không làm hỏng Render health probe.
 */
export function verifyCloudflareOriginMiddleware(req, res, next) {
  if (String(process.env.ENFORCE_CLOUDFLARE_ORIGIN || '').trim().toLowerCase() !== 'true') {
    return next()
  }
  const expectedSecret = String(process.env.CLOUDFLARE_ORIGIN_SECRET || '').trim()
  if (!expectedSecret) {
    return next()
  }

  const pathname = String(req?.path || req?.originalUrl || '').split('?')[0]
  if (pathname === '/livez' || pathname === '/readyz' || pathname === '/robots.txt') {
    return next()
  }
  // Dev local (npm run dev): cho phép kết nối loopback khi không phải production
  if (
    process.env.NODE_ENV !== 'production' &&
    ['127.0.0.1', '::1'].includes(normalizeIp(req?.socket?.remoteAddress || ''))
  ) {
    return next()
  }

  const provided = String(req?.headers?.['x-origin-secret'] || '').trim()
  if (!provided || !crypto.timingSafeEqual(sha256Digest(provided), sha256Digest(expectedSecret))) {
    return res.status(403).json({
      success: false,
      code: 'DIRECT_ORIGIN_DENIED',
      error: 'Truy cập trực tiếp tới origin không được phép. Vui lòng truy cập qua tên miền chính thức.',
    })
  }

  return next()
}
