import { useState, useEffect } from 'react'
import { useParams, Link, Navigate, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Home, ChevronRight } from 'lucide-react'
import Header from '../components/layout/Header'
import ProductImageGallery from '../components/product/ProductImageGallery'
import ProductInfo from '../components/product/ProductInfo'
import ProductReviews from '../components/product/ProductReviews'
import RelatedProducts from '../components/product/RelatedProducts'
import CartDrawer from '../components/cart/CartDrawer'
import { Toast } from '../components/ui/Toast'
import Section12Footer from '../components/sections/Section12Footer'
import CraftsmanshipStrip from '../components/sections/CraftsmanshipStrip'
import StickyMobileAtc from '../components/product/StickyMobileAtc'
import { useProduct } from '../hooks/useProduct'
import { useCart } from '../hooks/useCart'
import { trackPixelViewContent } from '../lib/metaPixel'



export default function ProductDetailPage() {
  const { productSlug } = useParams()
  const location = useLocation()
  const { product, related, isLegacySlug } = useProduct(productSlug)
  const [selectedColor, setSelectedColor] = useState(null)
  const [selectedSize, setSelectedSize] = useState(null)
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const { addItem } = useCart()

  useEffect(() => {
    if (product) {
      setSelectedColor(product.colors?.[0] || null)
      setSelectedSize(null)
      window.scrollTo({ top: 0, behavior: 'instant' })
      trackPixelViewContent(product)
    }
  }, [product?.id])

  if (!product) {
    return <Navigate to="/" replace />
  }

  if (isLegacySlug && product.slug && product.slug !== productSlug) {
    return <Navigate to={`/san-pham/${product.slug}${location.search || ''}${location.hash || ''}`} replace />
  }

  const handleAddToCart = (info) => {
    setToast({ ...info, id: Date.now() })
  }

  const handleStickyAddToCart = () => {
    if (!selectedSize) {
      // Dẫn dắt khách hàng cuộn lên phần chọn size và làm nổi bật khu vực chọn size
      const sizeSection =
        document.getElementById('size-selector-section') ||
        document.querySelector('[role="radiogroup"][aria-label="Chọn size"]')
      if (sizeSection) {
        sizeSection.scrollIntoView({ behavior: 'smooth', block: 'center' })
        sizeSection.classList.add('ring-2', 'ring-[#631521]', 'p-2', 'rounded-[4px]')
        setTimeout(() => {
          sizeSection.classList.remove('ring-2', 'ring-[#631521]', 'p-2', 'rounded-[4px]')
        }, 1500)
      }
      return
    }

    let img = ''
    if (Array.isArray(product.images)) {
      img = product.images[0]
    } else if (typeof product.images === 'object') {
      img = (selectedColor?.name && product.images[selectedColor.name]?.[0]) || Object.values(product.images)[0]?.[0] || ''
    }

    const cartItem = {
      id: `${product.id}-${selectedColor?.name}-${selectedSize}`,
      productId: product.id,
      name: product.name,
      subtitle: product.subtitle,
      color: selectedColor,
      size: selectedSize,
      quantity: 1,
      price: product.price,
      originalPrice: product.originalPrice,
      image: img,
      slug: product.slug,
      preOrder: product.preOrder || null,
    }

    addItem(cartItem)
    handleAddToCart({
      productName: product.name,
      variant: `${selectedColor?.label || selectedColor?.name} | Size ${selectedSize}`,
      price: product.price,
      image: img,
    })
  }

  const metaImage = typeof product.images === 'object' && !Array.isArray(product.images)
    ? ((selectedColor?.name && product.images[selectedColor.name]?.[0]) || Object.values(product.images)[0]?.[0] || '')
    : (Array.isArray(product.images) ? product.images[0] : '')
  const fullImageUrl = metaImage && typeof metaImage === 'string' && metaImage.startsWith('http')
    ? metaImage
    : `https://quannguyens.com${metaImage || ''}`
  const pageUrl = `https://quannguyens.com/san-pham/${product.slug}`
  const pageTitle = `${product.name} — ${product.subtitle} | QuanNguyenS Sleepwear`
  const pageDesc = product.description || `${product.name} — Thiết kế sleepwear cao cấp, chất liệu tự nhiên thoáng khí chuẩn phong cách châu Âu.`

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1A1614] overflow-x-clip">
      {/* Dynamic SEO & OpenGraph Meta Tags (P2-2) */}
      <title>{pageTitle}</title>
      <meta name="description" content={pageDesc} />
      <meta property="og:title" content={pageTitle} />
      <meta property="og:description" content={pageDesc} />
      <meta property="og:image" content={fullImageUrl} />
      <meta property="og:url" content={pageUrl} />
      <meta property="og:type" content="product" />
      <meta property="og:site_name" content="QuanNguyenS Sleepwear" />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={pageTitle} />
      <meta name="twitter:description" content={pageDesc} />
      <meta name="twitter:image" content={fullImageUrl} />
      <link rel="canonical" href={pageUrl} />

      {/* Toast */}
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Cart Drawer */}
      <CartDrawer isOpen={cartDrawerOpen} onClose={() => setCartDrawerOpen(false)} />

      {/* Header */}
      <Header onCartOpen={() => setCartDrawerOpen(true)} onAddToCart={handleAddToCart} />

      {/* Spacer for fixed header */}
      <div className="h-14 md:h-16" />

      {/* Breadcrumb */}
      <div className="bg-[#FAF8F5] border-b border-[#E8DFD5]">
        <div className="w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-2.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 flex-wrap">
            <Link to="/" className="flex items-center gap-1 font-sans text-xs font-medium text-[#8C7E74] hover:text-[#631521] transition-colors">
              <Home className="w-3.5 h-3.5" /> Trang Chủ
            </Link>
            <ChevronRight className="w-3 h-3 text-[#E8DFD5]" />
            <Link to="/" className="font-sans text-xs font-medium text-[#8C7E74] hover:text-[#631521] transition-colors">
              Bộ Sưu Tập
            </Link>
            <ChevronRight className="w-3 h-3 text-[#E8DFD5]" />
            <span className="font-sans text-xs font-semibold text-[#1A1614]">{product.name}</span>
          </nav>
        </div>
      </div>

      {/* Hero — 2-column PDP: Cột ảnh bên trái STICKY gắn liền, Cột thông tin bên phải cuộn đầy đủ */}
      <div className="w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 pb-8 md:pt-5 md:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 xl:gap-12 items-start">
          {/* Left — Gallery (6 cols, STICKY trong suốt quá trình cuộn đọc thông tin bên phải) */}
          <div className="lg:col-span-6 lg:sticky lg:top-[70px] xl:top-[72px] z-10 self-start flex justify-center lg:justify-start">
            <div className="w-full max-w-[620px] xl:max-w-[660px]">
              <ProductImageGallery
                images={product.images}
                selectedColor={selectedColor}
                badge={product.badge}
                preOrder={product.preOrder}
                productName={product.name}
                preserveAspectRatio={['mary-set', 'yellow-set', 'pink-set'].includes(product.slug) || ['mary-set', 'yellow-set', 'pink-set'].includes(product.id)}
              />
            </div>
          </div>

          {/* Right — Info (6 cols, cuộn tự nhiên 100% toàn bộ thông tin đầy đủ không cắt giảm) */}
          <div className="lg:col-span-6">
            <ProductInfo
              product={product}
              selectedColor={selectedColor}
              onColorChange={setSelectedColor}
              selectedSize={selectedSize}
              onSizeChange={setSelectedSize}
              onAddToCart={handleAddToCart}
            />
          </div>
        </div>
      </div>

      {/* Craftsmanship Strip */}
      <CraftsmanshipStrip />


      {/* Related products (Có thể bạn thích) — Ẩn riêng trên điện thoại theo yêu cầu */}
      {related.length > 0 && (
        <div className="hidden md:block">
          <RelatedProducts products={related} onAddToCart={handleAddToCart} />
        </div>
      )}

      {/* Reviews */}
      <ProductReviews product={product} />


      {/* Sticky Mobile Add To Cart Bar */}
      <StickyMobileAtc
        product={product}
        selectedColor={selectedColor}
        selectedSize={selectedSize}
        onAddToCart={handleStickyAddToCart}
        onOpenSizeGuide={() => {
          const el =
            document.getElementById('size-selector-section') ||
            document.querySelector('[role="radiogroup"][aria-label="Chọn size"]')
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }}
      />
 
      {/* Footer */}
      <Section12Footer />

      {/* Spacer chống StickyMobileAtc che mất đáy Footer trên màn hình nhỏ */}
      <div className="h-20 bg-[#2C201A] lg:hidden" aria-hidden="true" />
    </div>
  )
}
