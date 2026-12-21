import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { products as baseCatalogProducts } from '../../data/products'
// ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
import { getChristmasProducts } from '../../campaigns/christmas/shared/christmasCatalog'
// ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──

const FEATURED_PRODUCT_IMAGES = {
  'galaxia-set': '/images/classic-set-navy-main.jpg',
  'feliz-set': '/images/classic-set-red-main.jpg',
  'mary-set': '/images/mary-set-matcha-main.jpg',
  'yellow-set': '/images/yellow-set-butter-main.jpg',
  'pink-set': '/images/pink-set-pastel-main.jpg',
  'blanca-set': '/images/blanca-set-white-main.jpg',
}

export default function Section3FeaturedProducts() {
  const navigate = useNavigate()

  const handleProductAction = (product) => {
    navigate(`/san-pham/${product.slug}`)
  }

  let catalogProducts = baseCatalogProducts
  // ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
  catalogProducts = getChristmasProducts(baseCatalogProducts)
  // ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
  const products = catalogProducts
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      image: FEATURED_PRODUCT_IMAGES[p.slug] || '/images/classic-set-navy-main.jpg',
      price: p.price,
      originalPrice: p.originalPrice,
      discount: p.discount || 0,
    }))
    .sort((a, b) => a.price - b.price)

  return (
    <section
      id="mot-bo-la-mot-mood"
      aria-label="Featured Products"
      className="py-12 sm:py-14 md:py-16 bg-[#FAF8F5] text-[#2C201A] border-b border-[#E8DFD5] scroll-mt-16"
    >
      <div id="section-products" className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <span className="font-sans text-sm font-semibold tracking-[0.25em] text-[#631521] uppercase block mb-2">
            BỘ SƯU TẬP MỚI NHẤT
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl font-bold text-[#1A1614] tracking-tight">
            Chuẩn Mực Thoải Mái, Trọn Nét Thanh Lịch
          </h2>
          <div className="w-16 h-[2px] bg-[#D4AF37] mx-auto mt-3" />
        </div>

        {/* Product grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7 mb-4">
          {products.map((product, idx) => (
            <motion.div
              key={product.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: idx * 0.15 }}
              className="bg-white rounded-[4px] border border-[#E8DFD5] overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col group cursor-pointer"
              onClick={() => handleProductAction(product)}
            >
              {/* Image */}
              <div className="relative aspect-[4/5] overflow-hidden bg-[#F5F0EB]">
                <img
                  src={product.image}
                  alt={product.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
              </div>

              {/* Info */}
              <div className="p-4 sm:p-5 flex flex-col bg-white">
                <h3 className="font-serif text-lg sm:text-xl font-bold text-[#1A1614] leading-snug group-hover:text-[#631521] transition-colors">
                  {product.name}
                </h3>

                <div className="mt-2 flex flex-wrap items-baseline gap-2">
                  <span className="font-serif text-lg sm:text-xl font-bold text-[#631521]">
                    {product.price ? product.price.toLocaleString('vi-VN') : ''}
                  </span>
                  {product.originalPrice > product.price && (
                    <span className="font-sans text-[11px] sm:text-xs text-[#8C7E74] line-through font-normal">
                      {product.originalPrice.toLocaleString('vi-VN')}
                    </span>
                  )}
                  {product.discount > 0 && (
                    <span className="font-sans text-[10px] font-bold uppercase tracking-wider text-[#631521] bg-[#631521]/10 border border-[#631521]/20 px-1.5 py-0.5 rounded-[2px]">
                      -{product.discount}%
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
