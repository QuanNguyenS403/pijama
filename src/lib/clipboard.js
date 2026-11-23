/**
 * Sao chép chuỗi văn bản vào clipboard an toàn trên cả Desktop, iOS Safari và Mobile In-App WebView.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function copyTextSafely(text) {
  const value = String(text ?? '')
  if (!value) return false

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof window !== 'undefined' && window.isSecureContext) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Fallback sang execCommand khi WebView hoặc quyền clipboard bị hạn chế
  }

  try {
    if (typeof document === 'undefined') return false
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    textarea.style.left = '-9999px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    textarea.setSelectionRange(0, value.length)
    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)
    return Boolean(copied)
  } catch {
    return false
  }
}
