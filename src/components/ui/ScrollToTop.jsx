import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { smoothScrollTo } from '../../lib/smoothScroll'

/**
 * Tự động đưa vị trí cuộn về đầu trang và kích hoạt Meta Pixel PageView khi chuyển sang trang mới
 */
export default function ScrollToTop() {
  const { pathname, search } = useLocation()
  const isFirstRender = useRef(true)

  useEffect(() => {
    smoothScrollTo(0, { immediate: true })

    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
      window.fbq('track', 'PageView')
    }
  }, [pathname, search])

  return null
}
