import { useState } from 'react'
import { motion } from 'framer-motion'
import { ShoppingBag, CreditCard, Share2, Truck, RotateCcw, CheckCircle, Lock, CalendarClock } from 'lucide-react'
import ColorSelector from './ColorSelector'
import SizeSelector from './SizeSelector'
import QuantitySelector from './QuantitySelector'
import ProductAccordion from './ProductAccordion'
import WishlistButton from '../ui/WishlistButton'
import Button from '../ui/Button'
import { useCart } from '../../hooks/useCart'
import { useNavigate, Link } from 'react-router-dom'
import { useProductReviews } from '../../hooks/useProductReviews'
import { FREE_SHIP_THRESHOLD } from '../../lib/pricingCalculator'

function StarRow({ rating, size = 'sm' }) {
  const full = Math.floor(rating)
  const partial = rating % 1
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} sao`}>
      {[...Array(5)].map((_, i) => (
        <span
          key={i}
          className={`${size === 'sm' ? 'text-sm' : 'text-base'}`}
          style={{ color: i < full ? '#D4AF37' : i === full && partial > 0 ? '#D4AF37' : '#E8DFD5' }}
        >
          ★
        </span>
      ))}
    </span>
  )
}

function formatPrice(n) {
  return new Intl.NumberFormat('vi-VN').format(n)
}

const formattedFreeShip = formatPrice(FREE_SHIP_THRESHOLD) + 'đ'

const trustItems = [
  { icon: <Truck className="w-5 h-5" />, label: `Freeship từ ${formattedFreeShip}`, sub: 'Theo tạm tính trước giảm', to: '/chinh-sach?tab=shipping' },
  { icon: <RotateCcw className="w-5 h-5" />, label: 'Đổi 07 ngày · Trả 03 ngày', sub: 'Xem chính sách đổi/trả', to: '/chinh-sach?tab=exchange' },
  { icon: <CheckCircle className="w-5 h-5" />, label: 'Tích điểm hội viên', sub: '100k = 1 điểm khi giao xong', to: '/hoi-vien' },
]

export default function ProductInfo({
  product,
  selectedColor: controlledColor,
  onColorChange,
  selectedSize: controlledSize,
  onSizeChange,
  onAddToCart,
}) {
  const [internalColor, setInternalColor] = useState(product.colors?.[0] || null)
  const selectedColor = controlledColor !== undefined ? controlledColor : internalColor
  const setSelectedColor = (col) => {
    if (onColorChange) onColorChange(col)
    setInternalColor(col)
  }

  const [internalSize, setInternalSize] = useState(null)
  const selectedSize = controlledSize !== undefined ? controlledSize : internalSize
  const setSelectedSize = (sz) => {
    if (onSizeChange) onSizeChange(sz)
    setInternalSize(sz)
  }
  const [quantity, setQuantity] = useState(1)
  const [addedState, setAddedState] = useState(false)
  const [sharedToast, setSharedToast] = useState(false)

  const { addItem } = useCart()
  const navigate = useNavigate()
  const { summary } = useProductReviews(product.id)

  const stockForSize = selectedColor && selectedSize ? (selectedColor.stock?.[selectedSize] ?? 0) : 99
  const canAdd = selectedSize && stockForSize > 0

  const getProductMainImg = () => {
    if (!product.images) return ''
    if (Array.isArray(product.images)) return product.images[0]
    if (typeof product.images === 'object') {
      if (selectedColor?.name && product.images[selectedColor.name]) {
        return product.images[selectedColor.name][0]
      }
      const firstKey = Object.keys(product.images)[0]
      return firstKey ? product.images[firstKey][0] : ''
    }
    return ''
  }

  const handleAddToCart = () => {
    if (!canAdd) return

    const cartItem = {
      id: `${product.id}-${selectedColor?.name}-${selectedSize}`,
      productId: product.id,
      name: product.name,
      subtitle: product.subtitle,
      color: selectedColor,
      size: selectedSize,
      quantity,
      price: product.price,
      originalPrice: product.originalPrice,
      image: getProductMainImg(),
      slug: product.slug,
      preOrder: product.preOrder || null,
    }
    addItem(cartItem)

    if (onAddToCart) {
      onAddToCart({
        productName: product.name,
        variant: `${selectedColor?.label || selectedColor?.name} | Size ${selectedSize}`,
        price: product.price,
        image: getProductMainImg(),
      })
    }

    setAddedState(true)
    setTimeout(() => setAddedState(false), 1500)
  }

  const handleBuyNow = () => {
    handleAddToCart()
    setTimeout(() => navigate('/checkout'), 100)
  }

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: product.name,
        text: product.subtitle,
        url: window.location.href,
      }).catch(() => {})
    } else {
      navigator.clipboard?.writeText(window.location.href)
      setSharedToast(true)
      setTimeout(() => setSharedToast(false), 2000)
    }
  }

  return (
    <>
      <div className="flex flex-col gap-5">
        {/* Section label */}
        <p className="font-sans text-[0.85rem] uppercase tracking-[0.25em] font-semibold text-[#631521]">
          {product.sectionLabel || `BST ${product.collection?.toUpperCase()}`}
        </p>

        {/* Product name */}
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl md:text-[42px] font-bold leading-[1.12] text-[#1A1614] tracking-tight">
            {product.name}
          </h1>
        </div>

        {/* Rating — Chỉ hiển thị khi có dữ liệu đánh giá thật từ khách đã mua hàng */}
        {summary.totalReviews > 0 ? (
          <div className="flex items-center gap-2.5">
            <StarRow rating={summary.averageRating} />
            <span className="font-sans text-sm font-bold text-[#1A1614]">{summary.averageRating}</span>
            <a href="#reviews" className="font-sans text-sm font-medium text-[#8C7E74] hover:text-[#631521] underline transition-colors">
              (Đánh giá thực tế)
            </a>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <a href="#reviews" className="font-sans text-xs text-[#8C7E74] hover:text-[#631521] underline transition-colors">
              Chưa có đánh giá · Gửi cảm nhận đầu tiên
            </a>
          </div>
        )}

        {/* Divider */}
        <div className="border-t border-[#E8DFD5]" />

        {/* Price block */}
        <div className="flex flex-wrap items-baseline gap-3.5">
          <span className="font-sans font-bold text-3xl sm:text-4xl leading-none text-[#631521]">
            {formatPrice(product.price)}
          </span>
          {product.originalPrice && (
            <span className="font-sans text-base text-[#8C7E74] line-through font-normal">
              {formatPrice(product.originalPrice)}
            </span>
          )}
          {product.discount > 0 && (
            <span className="bg-[#631521]/10 text-[#631521] border border-[#631521]/20 font-sans font-bold text-[0.75rem] uppercase tracking-wider px-2.5 py-1 rounded-[2px]">
              TIẾT KIỆM {product.discount}%
            </span>
          )}
        </div>

        {/* Pre-Order Highlight Callout */}
        {product.preOrder?.enabled && (
          <div className="bg-[#FAF5F0] border-2 border-[#D4AF37] p-3.5 rounded-[3px] flex items-start gap-3 text-xs font-sans text-[#631521] shadow-xs">
            <CalendarClock className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
            <div>
              <p className="font-sans font-bold text-xs sm:text-sm text-[#631521] uppercase tracking-wider mb-0.5">
                Sản Phẩm Đặt Trước (Pre-Order)
              </p>
              <p className="font-normal text-[#4A3F38] leading-relaxed">
                {product.preOrder.message || 'Hàng đặt trước — Giao hàng dự kiến trong 7-10 ngày làm việc'}
              </p>
            </div>
          </div>
        )}


        {/* Divider */}
        <div className="border-t border-[#E8DFD5]" />

        {/* Color */}
        {product.colors && (
          <ColorSelector
            colors={product.colors}
            selected={selectedColor}
            onChange={setSelectedColor}
          />
        )}

        {/* Size */}
        {product.sizes && (
          <SizeSelector
            sizes={product.sizes}
            selectedColor={selectedColor}
            selected={selectedSize}
            onChange={setSelectedSize}
            onSizeGuide={() => {
              const el = document.getElementById('size-guide-accordion')
              if (el) {
                const btn = el.querySelector('button')
                if (btn && btn.getAttribute('aria-expanded') === 'false') {
                  btn.click()
                }
                el.scrollIntoView({ behavior: 'smooth', block: 'center' })
              }
            }}
          />
        )}

        {/* Quantity */}
        <QuantitySelector
          quantity={quantity}
          onChange={setQuantity}
          max={stockForSize > 0 ? stockForSize : 1}
        />

        {/* Divider */}
        <div className="border-t border-[#E8DFD5]" />

        {/* Highlights */}
        {product.highlights && (
          <div className="space-y-3">
            {Array.isArray(product.highlights) ? (
              product.highlights.map((h, i) =>
                h.length > 120 ? (
                  <p key={i} className="font-sans text-sm text-[#4A3F38] leading-relaxed">
                    {h}
                  </p>
                ) : (
                  <div key={i} className="flex items-start gap-2.5 font-sans text-sm text-[#4A3F38]">
                    <span className="text-[#D4AF37] font-bold shrink-0 mt-0.5">•</span>
                    <span>{h}</span>
                  </div>
                )
              )
            ) : (
              <p className="font-sans text-sm text-[#4A3F38] leading-relaxed">{product.highlights}</p>
            )}
          </div>
        )}


        {/* Validation hint */}
        {!selectedSize && (
          <p className="text-xs font-sans text-[#631521] font-semibold">
            👉 Vui lòng chọn size trước khi thêm vào giỏ hàng
          </p>
        )}

        {/* CTA Buttons */}
        <div className="flex flex-col gap-3 pt-1">
          <motion.div whileTap={{ scale: 0.98 }}>
            <Button
              variant="primary"
              onClick={handleAddToCart}
              disabled={!canAdd}
              className="w-full text-sm font-bold tracking-wider py-4 shadow-luxury hover:bg-[#4A0D17]"
              aria-label={product.preOrder?.enabled ? 'Thêm vào giỏ (Đặt trước)' : 'Thêm vào giỏ hàng'}
            >
              <ShoppingBag className="w-4 h-4" />
              {addedState
                ? (product.preOrder?.enabled ? '✓ Đã Ghi Nhận Đặt Trước' : '✓ Đã Thêm Vào Giỏ')
                : (product.preOrder?.enabled ? 'THÊM VÀO GIỎ (ĐẶT TRƯỚC)' : 'THÊM VÀO GIỎ')}
            </Button>
          </motion.div>

          {/* MUA NGAY: White background frame with gold text */}
          <motion.div whileTap={{ scale: 0.98 }}>
            <button
              type="button"
              onClick={handleBuyNow}
              disabled={!canAdd}
              className="w-full inline-flex items-center justify-center gap-2 bg-white text-[#D4AF37] border-2 border-[#D4AF37] hover:bg-[#FAF8F5] hover:text-[#B8860B] hover:border-[#B8860B] hover:shadow-gold-glow text-sm font-bold uppercase tracking-[0.12em] py-3.5 rounded-[2px] transition-all duration-200 shadow-md disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label={product.preOrder?.enabled ? 'Đặt trước ngay' : 'Mua ngay'}
            >
              <CreditCard className="w-4 h-4" />
              {product.preOrder?.enabled ? 'ĐẶT TRƯỚC NGAY' : 'MUA NGAY'}
            </button>
          </motion.div>

          {/* Action Row 3: Wishlist | Share */}
          <div className="flex items-center justify-center gap-8 pt-2">
            <WishlistButton
              productId={product.id}
              colorName={selectedColor?.name || 'default'}
            />

            <div className="w-[1px] h-4 bg-[#E8DFD5]" />

            <button
              type="button"
              onClick={handleShare}
              className="flex items-center gap-1.5 text-[#8C7E74] hover:text-[#631521] transition-colors text-xs font-sans font-medium cursor-pointer"
              aria-label="Chia sẻ"
            >
              <Share2 className="w-4 h-4" />
              <span>{sharedToast ? 'Đã sao chép link!' : 'Chia sẻ'}</span>
            </button>
          </div>
        </div>

        {/* Divider */}
        <div className="border-t border-[#E8DFD5]" />

        {/* Trust strip */}
        <div className="bg-[#F5F0EB] p-4 rounded-[3px] border border-[#E8DFD5] flex items-center justify-center">
          <div className="grid grid-cols-3 gap-3 sm:gap-6 max-w-[460px] w-full text-center">
            {trustItems.map((t) => (
              <Link
                key={t.label}
                to={t.to || '/chinh-sach'}
                className="flex flex-col items-center gap-1 group hover:opacity-85 transition-opacity"
              >
                <span className="text-[#631521]">{t.icon}</span>
                <span className="font-sans text-[0.75rem] font-bold text-[#1A1614] group-hover:text-[#631521] leading-tight">{t.label}</span>
                {t.sub ? (
                  <span className="font-sans text-[0.7rem] font-normal text-[#8C7E74] underline decoration-[#D4AF37]/60 underline-offset-2">{t.sub}</span>
                ) : (
                  <span className="font-sans text-[0.7rem] font-normal text-transparent select-none" aria-hidden="true">&nbsp;</span>
                )}
              </Link>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div className="border-t border-[#E8DFD5]" />

        {/* Accordion */}
        <ProductAccordion product={product} />
      </div>
    </>
  )
}
