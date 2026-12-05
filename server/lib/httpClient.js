// server/lib/httpClient.js
// HTTP Client chuẩn hóa cho toàn bộ lời gọi dịch vụ bên thứ ba:
// - Timeout bắt buộc (AbortSignal.timeout)
// - Che bí mật khỏi URL/log (/bot..., ?key=..., access_token=..., secret=...)
// - Retry có giới hạn (chỉ cho GET/HEAD idempotent hoặc request có idempotency)
// - Circuit breaker nhẹ trong RAM cho từng provider

import { notifyOwnerCriticalIssue } from './ownerAlertService.js'
import { isAutomatedTestEnvironment, isNodeTestRunner } from './emailRecipientGuard.js'

const circuits = new Map()

/**
 * Che token/khóa nhạy cảm khỏi URL hoặc thông báo lỗi trước khi ghi log/trả về.
 */
export function redactSecretsInText(input) {
  return String(input || '')
    .replace(/\/bot[0-9]{6,}:[A-Za-z0-9_-]+/g, '/bot[REDACTED]')
    .replace(/([?&](?:[a-z0-9_]*_)?(?:key|apikey|token|secret)=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
}

function getOrCreateCircuit(provider) {
  const key = String(provider || 'default').trim().toLowerCase()
  if (!circuits.has(key)) {
    circuits.set(key, {
      provider: key,
      state: 'CLOSED',
      failures: 0,
      lastFailureAt: null,
      lastSuccessAt: null,
      openedUntil: 0,
      lastError: null,
      probeInFlight: false,
    })
  }
  return circuits.get(key)
}

export function getProviderCircuitsSnapshot() {
  const now = Date.now()
  const out = {}
  for (const [k, c] of circuits.entries()) {
    const isOpen = c.state === 'OPEN' && c.openedUntil > now
    out[k] = {
      state: c.state === 'OPEN' && !isOpen ? 'HALF_OPEN' : c.state,
      failures: c.failures,
      lastFailureAt: c.lastFailureAt,
      lastSuccessAt: c.lastSuccessAt,
      lastError: c.lastError,
    }
  }
  return out
}

function classifyHttpStatus(status) {
  if (status === 429) return 'rate_limit'
  if (status >= 500) return 'server_error'
  if (status >= 400) return 'client_error'
  return 'ok'
}

function classifyFetchError(err) {
  if (!err) return 'network'
  if (err.name === 'TimeoutError' || err.name === 'AbortError' || err.code === 'ABORT_ERR') {
    return 'timeout'
  }
  return 'network'
}

function computeBackoffMs(attempt, retryAfterHeader = null) {
  if (retryAfterHeader) {
    const sec = Number.parseInt(String(retryAfterHeader).trim(), 10)
    if (Number.isFinite(sec) && sec > 0) {
      return Math.min(5000, sec * 1000)
    }
  }
  const base = Math.min(5000, 400 * Math.pow(2, attempt))
  const jitter = Math.floor(Math.random() * 250)
  return base + jitter
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Thực thi fetch có timeout, phân loại lỗi, circuit breaker và retry có kiểm soát.
 * Không tự retry nếu method là POST/PUT/DELETE trừ khi caller bật tường minh retryable=true.
 */
export async function fetchWithResilience(url, options = {}) {
  const {
    provider = 'external',
    timeoutMs = 5000,
    retries = 0,
    retryable = null,
    circuitThreshold = 5,
    circuitCooldownMs = 60 * 1000,
    useCircuitBreaker = true,
    ...fetchOptions
  } = options

  const method = String(fetchOptions.method || 'GET').toUpperCase()
  const inTest = isNodeTestRunner() || isAutomatedTestEnvironment()
  const allowRetry = inTest
    ? false
    : (typeof retryable === 'boolean' ? retryable : method === 'GET' || method === 'HEAD')
  const effectiveCircuitBreaker = inTest ? false : useCircuitBreaker
  const maxAttempts = allowRetry ? Math.max(1, Number(retries) + 1) : 1
  const circuit = getOrCreateCircuit(provider)
  const now = Date.now()

  if (effectiveCircuitBreaker && circuit.state === 'HALF_OPEN' && circuit.probeInFlight) {
    const err = new Error(`Circuit breaker đang thử phục hồi cho ${provider} (chỉ cho 1 request thử)`)
    err.code = 'CIRCUIT_OPEN'
    err.provider = provider
    throw err
  }

  if (effectiveCircuitBreaker && circuit.state === 'OPEN') {
    if (circuit.openedUntil > now) {
      const err = new Error(`Circuit breaker đang mở cho ${provider} (tạm ngưng gọi trong ${Math.ceil((circuit.openedUntil - now) / 1000)}s)`)
      err.code = 'CIRCUIT_OPEN'
      err.provider = provider
      throw err
    }
    circuit.state = 'HALF_OPEN'
  }

  let lastErr = null
  let isProbe = false
  if (effectiveCircuitBreaker && circuit.state === 'HALF_OPEN') {
    circuit.probeInFlight = true
    isProbe = true
  }

  try {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        ...fetchOptions,
        signal: fetchOptions.signal || AbortSignal.timeout(timeoutMs),
      })

      const kind = classifyHttpStatus(res.status)
      if (res.ok || kind === 'client_error') {
        if (res.ok || circuit.state === 'HALF_OPEN') {
          circuit.state = 'CLOSED'
          circuit.failures = 0
          circuit.openedUntil = 0
          if (res.ok) {
            circuit.lastSuccessAt = new Date().toISOString()
            circuit.lastError = null
          }
        }
        return res
      }

      // 429 hoặc 5xx
      const retryAfter = res.headers?.get ? res.headers.get('retry-after') : null
      lastErr = new Error(`HTTP ${res.status} từ ${provider}`)
      lastErr.status = res.status
      lastErr.errorType = kind
      lastErr.response = res

      if (attempt < maxAttempts - 1) {
        await waitMs(computeBackoffMs(attempt, retryAfter))
        continue
      }

      if (effectiveCircuitBreaker) {
        circuit.failures += 1
        circuit.lastFailureAt = new Date().toISOString()
        circuit.lastError = redactSecretsInText(lastErr.message)
        if (circuit.failures >= circuitThreshold && circuit.state !== 'OPEN') {
          circuit.state = 'OPEN'
          circuit.openedUntil = Date.now() + circuitCooldownMs
          notifyOwnerCriticalIssue({
            key: `circuit:${provider}`,
            title: `Mạch bảo vệ mở cho dịch vụ ${provider}`,
            message: `Dịch vụ ${provider} lỗi liên tiếp ${circuit.failures} lần (${circuit.lastError}). Tạm ngắt ${Math.round(circuitCooldownMs / 1000)}s.`,
            severity: 'MEDIUM',
          }).catch(() => {})
        }
      }

      return res
    } catch (err) {
      const errorType = classifyFetchError(err)
      const safeErr = new Error(redactSecretsInText(err?.message || `Lỗi kết nối ${provider}`))
      safeErr.name = err?.name || 'FetchError'
      safeErr.code = err?.code || errorType.toUpperCase()
      safeErr.errorType = errorType
      lastErr = safeErr

      if (attempt < maxAttempts - 1) {
        await waitMs(computeBackoffMs(attempt))
        continue
      }

      if (effectiveCircuitBreaker) {
        circuit.failures += 1
        circuit.lastFailureAt = new Date().toISOString()
        circuit.lastError = redactSecretsInText(safeErr.message)
        if (circuit.failures >= circuitThreshold && circuit.state !== 'OPEN') {
          circuit.state = 'OPEN'
          circuit.openedUntil = Date.now() + circuitCooldownMs
          notifyOwnerCriticalIssue({
            key: `circuit:${provider}`,
            title: `Mạch bảo vệ mở cho dịch vụ ${provider}`,
            message: `Lỗi kết nối ${provider} liên tiếp ${circuit.failures} lần: ${circuit.lastError}`,
            severity: 'MEDIUM',
          }).catch(() => {})
        }
      }

      throw safeErr
    }
  }

  throw lastErr || new Error(`Lỗi gọi ${provider}`)
  } finally {
    if (isProbe) circuit.probeInFlight = false
  }
}
