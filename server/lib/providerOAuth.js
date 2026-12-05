/**
 * Xác thực Google Identity Services ID Token chính thức qua googleapis
 * Kiểm tra chữ ký số mật mã, audience (Client ID), issuer, expiry và email_verified
 * Tuyệt đối không fallback, không tin access token thiếu audience, không tin payload tự khai
 */
export async function verifyGoogleIdToken(idToken, { clientIdOverride = null } = {}) {
  const isProduction = process.env.NODE_ENV === 'production'
  const isTestMode = process.env.AUTH_TEST_MODE === 'true' && !isProduction

  const clientId = (clientIdOverride || process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '').trim()

  if (!clientId && isProduction) {
    throw new Error('GOOGLE_CLIENT_ID chưa được cấu hình trên máy chủ')
  }

  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Xác thực Google ID token thất bại: Mã Google ID token không hợp lệ')
  }

  // 1. Chế độ test double chuyên biệt (TUYỆT ĐỐI CẤM Ở PRODUCTION)
  const isMockToken = idToken.startsWith('mock-google-token:') || idToken.startsWith('dev-google-token:')
  if (isMockToken) {
    if (isProduction || !isTestMode) {
      throw new Error('Chế độ mock token Google bị từ chối hoàn toàn')
    }
    const parts = idToken.split(':')
    const sub = parts[1] || 'google-sub-mock-123'
    const email = (parts[2] || '').toLowerCase().trim()
    if (!email) {
      throw new Error('Mock token thiếu địa chỉ email')
    }
    const name = parts[3] ? decodeURIComponent(parts[3]) : 'Google Test User'
    return {
      provider: 'google',
      sub,
      email,
      name,
      picture: 'https://lh3.googleusercontent.com/a/default-user',
      emailVerified: true,
    }
  }

  // 2. Từ chối Access Token (ya29... hoặc không có 3 phần JWT).
  // Yêu cầu bắt buộc phải là Google ID Token có chữ ký số và aud khớp Client ID.
  if (idToken.startsWith('ya29.') || idToken.split('.').length !== 3) {
    throw new Error('Xác thực Google ID token thất bại: Chỉ chấp nhận Google ID Token hợp lệ (JWT 3 phần). Không chấp nhận Access Token không kiểm audience.')
  }

  // 3. Xác thực Google ID Token chính thức qua googleapis OAuth2Client (lazy-load để khởi động server tức thì)
  const { google } = await import('googleapis')
  const client = new google.auth.OAuth2(clientId)
  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: clientId || undefined,
    })

    const payload = ticket.getPayload()
    if (!payload) {
      throw new Error('Payload token từ Google rỗng')
    }

    if (!payload.sub) {
      throw new Error('Token Google không chứa claim sub định danh người dùng')
    }

    if (!payload.email) {
      throw new Error('Token Google không chứa thông tin email người dùng')
    }

    if (!payload.email_verified) {
      throw new Error('Email tài khoản Google này chưa được xác thực (email_verified: false)')
    }

    // Kiểm tra issuer
    const validIssuers = ['accounts.google.com', 'https://accounts.google.com']
    if (payload.iss && !validIssuers.includes(payload.iss)) {
      throw new Error(`Issuer không hợp lệ từ token Google: ${payload.iss}`)
    }

    return {
      provider: 'google',
      sub: payload.sub,
      email: payload.email.toLowerCase().trim(),
      name: payload.name || 'Quý khách Google',
      picture: payload.picture || null,
      emailVerified: true,
    }
  } catch (err) {
    // Fail-Closed: Tuyệt đối không decode giải mã dự phòng JWT không chữ ký
    throw new Error(`Xác thực Google ID token thất bại: ${err.message}`)
  }
}
