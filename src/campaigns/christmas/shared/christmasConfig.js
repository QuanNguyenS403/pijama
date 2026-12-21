/**
 * [SEASONAL CAMPAIGN: CHRISTMAS] — Cấu hình trung tâm & Công tắc bật/tắt tức thì
 * Cô lập hoàn toàn khỏi dữ liệu gốc của website.
 * Có thể tắt ngay lập tức bằng biến môi trường:
 *   - Backend: CHRISTMAS_CAMPAIGN_ENABLED=false
 *   - Frontend (Vite): VITE_CHRISTMAS_CAMPAIGN_ENABLED=false
 */

export const CHRISTMAS_CAMPAIGN_CONFIG = Object.freeze({
  id: 'christmas',
  name: 'BST Giáng Sinh - Christmas Collection',
  sectionLabel: 'BST Giáng Sinh - Christmas Collection',
  discountPercent: 30,
  heroIntervalMs: 5000,
  heroVideoAlt: 'Ưu đãi lên đến 30% QuanNguyenS — Boni Set, Feliz Set, Galaxia Set, Mary Set',
  desktopVideoSrc: '/campaigns/christmas/qns-hero-desktop.mp4',
  desktopPosterSrc: '/campaigns/christmas/qns-hero-desktop-poster.jpg',
  mobileVideoSrc: '/campaigns/christmas/qns-hero-mobile.mp4',
  mobilePosterSrc: '/campaigns/christmas/qns-hero-mobile-poster.jpg',
})

function isTestRunnerEnv(env, execArgv) {
  const nodeEnv = String(env?.NODE_ENV || '').trim().toLowerCase()
  const hasTestContext = Boolean(String(env?.NODE_TEST_CONTEXT || '').trim())
  const hasTestArg =
    Array.isArray(execArgv) &&
    execArgv.some((arg) => arg === '--test' || String(arg).startsWith('--test-'))
  return nodeEnv === 'test' || hasTestContext || hasTestArg
}

export function isChristmasCampaignEnabled(envOverride = null, execArgvOverride = null) {
  const viteEnv =
    !envOverride && typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env
      : undefined
  const procEnv =
    !envOverride && typeof process !== 'undefined' && process.env
      ? process.env
      : undefined
  const env = envOverride || procEnv || viteEnv || {}
  const execArgv =
    execArgvOverride !== null
      ? execArgvOverride
      : !envOverride && typeof process !== 'undefined' && Array.isArray(process.execArgv)
        ? process.execArgv
        : []

  const rawFlag =
    env.CHRISTMAS_CAMPAIGN_ENABLED ??
    env.VITE_CHRISTMAS_CAMPAIGN_ENABLED ??
    viteEnv?.VITE_CHRISTMAS_CAMPAIGN_ENABLED

  if (rawFlag !== undefined && rawFlag !== null && String(rawFlag).trim() !== '') {
    const normalized = String(rawFlag).trim().toLowerCase()
    if (['false', '0', 'off', 'no'].includes(normalized)) return false
    if (['true', '1', 'on', 'yes'].includes(normalized)) return true
  }

  // Trong bộ test nền tảng của website chính, giữ mặc định tắt trừ khi test chiến dịch bật tường minh.
  if (isTestRunnerEnv(env, execArgv)) {
    return false
  }

  return true
}
