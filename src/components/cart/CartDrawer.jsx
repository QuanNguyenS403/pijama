import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, ShoppingBag, Package } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../../hooks/useCart'
import CartItemRow from './CartItemRow'
import FreeShippingBar from './FreeShippingBar'

export default function CartDrawer({ isOpen, onClose }) {
  const { items, totalItems, subtotal, freeShippingProgress, remainingForFreeShipping, removeItem, updateQuantity, syncFromServerCart } = useCart()

  useEffect(() => {
    if (isOpen) {
      syncFromServerCart?.()
    }
  }, [isOpen])
  const navigate = useNavigate()

  // Lock scroll when open
  useEffect(() => {
    if (isOpen) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [isOpen])

  // ESC close
  useEffect(() => {
    const fn = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  }, [onClose])

  const handleCheckout = () => {
    onClose()
    navigate('/checkout')
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            key="drawer-bg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[90] bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Drawer panel */}
          <motion.aside
            key="drawer-panel"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="fixed top-0 right-0 bottom-0 z-[91] w-full sm:w-[540px] md:w-[600px] lg:w-[660px] bg-[#FAF8F5] border-l border-[#E8DFD5] shadow-2xl flex flex-col"
            role="dialog"
            aria-modal="true"
            aria-label="Giỏ hàng của bạn"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-[18px] border-b border-[#E8DFD5] bg-[#FAF8F5] shrink-0">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="font-serif text-2xl font-bold text-[#631521]">
                    Giỏ Hàng Của Bạn
                  </h2>
                  <button
                    onClick={() => {
                      onClose()
                      window.dispatchEvent(new CustomEvent('open_orders_drawer'))
                    }}
                    className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-sans font-medium text-[#631521] bg-[#631521]/10 hover:bg-[#631521]/15 hover:text-[#8B2635] rounded-full transition-colors border border-[#631521]/20 cursor-pointer"
                    title="Đơn hàng của bạn"
                  >
                    <Package className="w-3.5 h-3.5 text-[#631521]" />
                    <span>Đơn hàng</span>
                  </button>
                </div>
                <div className="flex items-center gap-3 mt-0.5">
                  <p className="font-sans text-xs font-normal text-[#8C7E74]">
                    ({totalItems} sản phẩm)
                  </p>
                  {totalItems > 0 && (
                    <Link
                      to="/gio-hang"
                      onClick={onClose}
                      className="font-sans text-xs font-semibold text-[#631521] hover:underline"
                    >
                      Xem trang giỏ hàng →
                    </Link>
                  )}
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Đóng giỏ hàng"
                className="text-[#8C7E74] hover:text-[#631521] transition-colors p-1.5 rounded-full hover:bg-[#F5F0EB]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {items.length === 0 ? (
              /* Empty state */
              <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
                <div className="w-20 h-20 rounded-full bg-[#F5F0EB] flex items-center justify-center text-[#8C7E74] mb-2 border border-[#E8DFD5]">
                  <ShoppingBag className="w-9 h-9" />
                </div>
                <div>
                  <p className="font-serif text-2xl font-bold text-[#1A1614]">Giỏ hàng đang trống</p>
                  <p className="font-sans text-sm font-normal text-[#8C7E74] mt-1 max-w-xs">
                    Hãy khám phá những bộ sleepwear tự nhiên cao cấp phong cách châu Âu
                  </p>
                </div>
                <button
                  onClick={() => {
                    onClose()
                    setTimeout(() => {
                      if (window.location.pathname === '/') {
                        const el = document.getElementById('mot-bo-la-mot-mood') || document.getElementById('section-products')
                        if (el) el.scrollIntoView({ behavior: 'smooth' })
                      } else {
                        navigate('/#mot-bo-la-mot-mood')
                      }
                    }, 100)
                  }}
                  className="mt-3 bg-[#631521] text-[#FAF8F5] font-sans font-bold text-xs uppercase tracking-[0.15em] px-8 py-3.5 rounded-[2px] hover:bg-[#4A0D17] border border-[#D4AF37]/30 shadow-luxury transition-all duration-200 cursor-pointer"
                >
                  Khám Phá Bộ Sưu Tập
                </button>
              </div>
            ) : (
              <>
                <FreeShippingBar progress={freeShippingProgress} remaining={remainingForFreeShipping} />
                {/* Scrollable items — takes the majority of the drawer */}
                <div className="flex-1 overflow-y-auto pdp-scrollbar px-6 py-3 divide-y divide-[#E8DFD5]">
                  {items.map((item) => (
                    <CartItemRow
                      key={item.id}
                      item={item}
                      compact
                      onUpdateQuantity={updateQuantity}
                      onRemove={removeItem}
                    />
                  ))}
                </div>

                {/* Actions — streamlined checkout button */}
                <div className="shrink-0 border-t border-[#E8DFD5] bg-[#FAF8F5] px-6 pt-3.5 pb-4 space-y-2.5">
                  <div className="flex items-center justify-between text-sm font-sans pb-1">
                    <span className="text-[#4A3F38]">Tạm tính:</span>
                    <span className="font-serif text-lg font-bold text-[#631521]">
                      {new Intl.NumberFormat('vi-VN').format(subtotal)}đ
                    </span>
                  </div>
                  <button
                    onClick={handleCheckout}
                    className="w-full bg-[#631521] text-[#FAF8F5] font-sans font-bold text-xs uppercase tracking-[0.15em] py-3.5 sm:py-4 rounded-[2px] hover:bg-[#4A0D17] border border-[#D4AF37]/30 shadow-luxury transition-all duration-200 cursor-pointer"
                  >
                    Tiến Hành Thanh Toán
                  </button>

                  <div className="text-center">
                    <button
                      onClick={onClose}
                      className="w-full text-center text-xs font-sans font-bold text-[#631521] uppercase tracking-wider hover:underline py-1 transition-colors cursor-pointer"
                    >
                      ← Tiếp Tục Mua Sắm
                    </button>
                  </div>
                </div>
              </>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
