import { useState, useEffect, useLayoutEffect, useRef, useCallback, lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import ScrollToTop from './components/ui/ScrollToTop'
import PageTransition from './components/ui/PageTransition'
import PageLoader from './components/ui/PageLoader'
import { initSmoothScroll, getLenis } from './lib/smoothScroll'
import LandingPage from './pages/LandingPage'
import AuthModal from './components/auth/AuthModal'
import { initOrderSync } from './lib/orderSync'

const ChatWidget = lazy(() => import('./components/chat/ChatWidget'))
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'))
const CartPage = lazy(() => import('./pages/CartPage'))
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'))
const BankTransferPaymentPage = lazy(() => import('./pages/BankTransferPaymentPage'))
const QrPaymentWaitingPage = lazy(() => import('./pages/QrPaymentWaitingPage'))
const OrderSuccessPage = lazy(() => import('./pages/OrderSuccessPage'))
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage'))
const AdminBroadcastPage = lazy(() => import('./pages/admin/AdminBroadcastPage'))
const AdminMembersPage = lazy(() => import('./pages/admin/AdminMembersPage'))
const AdminFeedbacksPage = lazy(() => import('./pages/admin/AdminFeedbacksPage'))
const AdminLoginGate = lazy(() => import('./pages/admin/AdminLoginGate'))
const UnsubscribePage = lazy(() => import('./pages/UnsubscribePage'))
const AccountPage = lazy(() => import('./pages/AccountPage'))
const LoyaltyPage = lazy(() => import('./pages/LoyaltyPage'))
const LoyaltyRegisterPage = lazy(() => import('./pages/LoyaltyRegisterPage'))
const VerifyLoyaltyPhonePage = lazy(() => import('./pages/VerifyLoyaltyPhonePage'))
const PolicyPage = lazy(() => import('./pages/PolicyPage'))
// ── [START SEASONAL MINI-PROJECT: TET-LUCKY] (Xóa khối này khi gỡ chiến dịch Tết) ──
const TetLuckyPage = lazy(() => import('./campaigns/tet-lucky/client/TetLuckyPage'))
// ── [END SEASONAL MINI-PROJECT: TET-LUCKY] ──

const MIN_ROUTE_LOADER_MS = 380
const MAX_ROUTE_LOADER_WATCHDOG_MS = 6000

function RouteReadyTracker({ pathname, onReady, children }) {
  useEffect(() => {
    onReady(pathname)
  }, [pathname, onReady])
  return children
}

export default function App() {
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const location = useLocation()
  const isAdminRoute = location.pathname.startsWith('/admin')
  // ── [START SEASONAL MINI-PROJECT: TET-LUCKY] ──
  const isTetCampaignRoute = location.pathname === '/thu-van-may' || location.pathname === '/tet'
  // ── [END SEASONAL MINI-PROJECT: TET-LUCKY] ──
  const hideFloatingChat = isAdminRoute || isTetCampaignRoute

  const [settledPathname, setSettledPathname] = useState(location.pathname)
  const [isOverlayVisible, setIsOverlayVisible] = useState(false)
  const prevPathnameRef = useRef(location.pathname)
  const latestPathnameRef = useRef(location.pathname)
  const isTransitioningRef = useRef(false)
  const navStartTimeRef = useRef(0)
  const hideTimerRef = useRef(null)
  const watchdogTimerRef = useRef(null)

  const isPathChanging = location.pathname !== settledPathname
  const showRouteLoader = isPathChanging || isOverlayVisible

  useLayoutEffect(() => {
    latestPathnameRef.current = location.pathname
    if (location.pathname !== prevPathnameRef.current) {
      prevPathnameRef.current = location.pathname
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current)
        hideTimerRef.current = null
      }
      if (watchdogTimerRef.current) {
        clearTimeout(watchdogTimerRef.current)
        watchdogTimerRef.current = null
      }
      if (!isTransitioningRef.current) {
        isTransitioningRef.current = true
        navStartTimeRef.current = performance.now()
      }
      setIsOverlayVisible(true)
      watchdogTimerRef.current = setTimeout(() => {
        isTransitioningRef.current = false
        setSettledPathname(latestPathnameRef.current)
        setIsOverlayVisible(false)
      }, MAX_ROUTE_LOADER_WATCHDOG_MS)
    }
  }, [location.pathname])

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
      if (watchdogTimerRef.current) clearTimeout(watchdogTimerRef.current)
    }
  }, [])

  const handleRouteReady = useCallback((readyPath) => {
    if (readyPath !== latestPathnameRef.current) return
    getLenis()?.resize?.()

    if (!isTransitioningRef.current) {
      setSettledPathname(readyPath)
      return
    }

    const elapsed = performance.now() - navStartTimeRef.current
    const remaining = Math.max(0, MIN_ROUTE_LOADER_MS - elapsed)

    if (hideTimerRef.current) clearTimeout(hideTimerRef.current)
    hideTimerRef.current = setTimeout(() => {
      if (latestPathnameRef.current !== readyPath) return
      if (watchdogTimerRef.current) {
        clearTimeout(watchdogTimerRef.current)
        watchdogTimerRef.current = null
      }
      isTransitioningRef.current = false
      setSettledPathname(readyPath)
      setIsOverlayVisible(false)
    }, remaining)
  }, [])

  useEffect(() => {
    // Khởi tạo kênh đồng bộ realtime (SSE + BroadcastChannel)
    initOrderSync()

    // Khởi tạo engine cuộn mượt mà chuẩn thượng lưu (Lenis)
    const scrollInstance = initSmoothScroll()

    const handleOpenAuth = () => setIsAuthModalOpen(true)
    window.addEventListener('open_auth_modal', handleOpenAuth)
    return () => {
      window.removeEventListener('open_auth_modal', handleOpenAuth)
      scrollInstance?.destroy?.()
    }
  }, [])

  return (
    <>
      <ScrollToTop />
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={() => {
          setIsAuthModalOpen(false)
          window.location.href = '/tai-khoan'
        }}
      />
      <AnimatePresence>
        {showRouteLoader && (
          <motion.div
            key="qns-route-transition-loader"
            data-qns-loader="true"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, pointerEvents: 'none' }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[9999]"
          >
            <PageLoader />
          </motion.div>
        )}
      </AnimatePresence>
      <Suspense
        key={location.pathname}
        fallback={showRouteLoader ? <div className="min-h-screen bg-[#FAF8F5]" /> : <PageLoader />}
      >
        <RouteReadyTracker pathname={location.pathname} onReady={handleRouteReady}>
          <Routes location={location}>
            <Route path="/" element={<PageTransition><LandingPage /></PageTransition>} />
            <Route path="/san-pham/:productSlug" element={<PageTransition><ProductDetailPage /></PageTransition>} />
            <Route path="/gio-hang" element={<PageTransition><CartPage /></PageTransition>} />
            <Route path="/checkout" element={<PageTransition><CheckoutPage /></PageTransition>} />
            <Route path="/thanh-toan-chuyen-khoan" element={<PageTransition><BankTransferPaymentPage /></PageTransition>} />
            <Route path="/cho-xac-nhan-thanh-toan" element={<PageTransition><QrPaymentWaitingPage /></PageTransition>} />
            <Route path="/dat-hang-thanh-cong" element={<PageTransition><OrderSuccessPage /></PageTransition>} />
            <Route path="/admin" element={<Navigate to="/admin/orders" replace />} />
            <Route path="/admin/login" element={<Navigate to="/admin/orders" replace />} />
            <Route path="/admin/orders" element={<AdminLoginGate><AdminOrdersPage /></AdminLoginGate>} />
            <Route path="/admin/broadcast" element={<AdminLoginGate><AdminBroadcastPage /></AdminLoginGate>} />
            <Route path="/admin/members" element={<AdminLoginGate><AdminMembersPage /></AdminLoginGate>} />
            <Route path="/admin/feedbacks" element={<AdminLoginGate><AdminFeedbacksPage /></AdminLoginGate>} />
            <Route path="/tai-khoan" element={<PageTransition><AccountPage /></PageTransition>} />
            <Route path="/hoi-vien" element={<PageTransition><LoyaltyPage /></PageTransition>} />
            <Route path="/uu-dai-hoi-vien" element={<PageTransition><LoyaltyRegisterPage /></PageTransition>} />
            <Route path="/dang-ky-hoi-vien" element={<PageTransition><LoyaltyRegisterPage /></PageTransition>} />
            <Route path="/xac-minh-hoi-vien" element={<PageTransition><VerifyLoyaltyPhonePage /></PageTransition>} />
            <Route path="/hoi-vien/xac-minh" element={<PageTransition><VerifyLoyaltyPhonePage /></PageTransition>} />
            <Route path="/chinh-sach" element={<PageTransition><PolicyPage /></PageTransition>} />
            <Route path="/chinh-sach-bao-mat" element={<PageTransition><PolicyPage /></PageTransition>} />
            <Route path="/privacy-policy" element={<PageTransition><PolicyPage /></PageTransition>} />
            <Route path="/dieu-khoan" element={<Navigate to="/chinh-sach" replace />} />
            <Route path="/terms" element={<Navigate to="/chinh-sach" replace />} />
            <Route path="/huy-dang-ky" element={<PageTransition><UnsubscribePage /></PageTransition>} />
            {/* ── [START SEASONAL MINI-PROJECT: TET-LUCKY] (Xóa khối này khi gỡ chiến dịch Tết) ── */}
            <Route path="/thu-van-may" element={<PageTransition><TetLuckyPage /></PageTransition>} />
            <Route path="/tet" element={<Navigate to="/thu-van-may" replace />} />
            {/* ── [END SEASONAL MINI-PROJECT: TET-LUCKY] ── */}
            {/* Fallback */}
            <Route path="*" element={<PageTransition><LandingPage /></PageTransition>} />
          </Routes>
        </RouteReadyTracker>
      </Suspense>
      {!hideFloatingChat && (
        <Suspense fallback={null}>
          <ChatWidget />
        </Suspense>
      )}
    </>
  )
}
