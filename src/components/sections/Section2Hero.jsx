import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { smoothScrollTo } from '../../lib/smoothScroll'
import heroSlide01 from '../../assets/images/hero-slide-01.jpg'
import heroSlide02 from '../../assets/images/hero-slide-02.jpg'
import heroSlide03 from '../../assets/images/hero-slide-03.jpg'
import heroSlide04 from '../../assets/images/hero-slide-04.jpg'
// ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
import { isChristmasCampaignEnabled } from '../../campaigns/christmas/shared/christmasConfig'
import ChristmasHeroBanner from '../../campaigns/christmas/client/ChristmasHeroBanner'
// ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──

const slides = [
  {
    id: 1,
    src: heroSlide04,
    alt: "Bộ sưu tập sleepwear QuanNguyenS — Every girl deserves QuanNguyenS Sleepwear",
    eyebrow: 'BỘ SƯU TẬP 2026',
    headline: "Every girl deserves\nQuanNguyenS Sleepwear",
    sub: '',
    align: 'left',
    objectPosition: 'object-center',
    link: '#section-products',
  },
  {
    id: 2,
    src: heroSlide03,
    alt: 'FELIZ SET — Set sleepwear sắc đỏ quyến rũ phong cách Style To Be Lived In',
    eyebrow: '',
    headline: 'FELIZ SET',
    sub: '',
    align: 'left',
    objectPosition: 'object-top',
    link: '/san-pham/feliz-set',
  },
  {
    id: 3,
    src: heroSlide02,
    alt: 'GALAXIA SET — Set sleepwear caro navy thanh lịch phong cách Style To Be Lived In',
    eyebrow: '',
    headline: 'GALAXIA SET',
    sub: '',
    align: 'right',
    objectPosition: 'object-center',
    link: '/san-pham/galaxia-set',
  },
  {
    id: 4,
    src: heroSlide01,
    alt: 'BLANCA SET — Set sleepwear sắc trắng tinh khôi quý phái phong cách Style To Be Lived In',
    eyebrow: '',
    headline: 'BLANCA SET',
    sub: '',
    align: 'left',
    objectPosition: 'object-top',
    link: '/san-pham/blanca-set',
  },
]

const INTERVAL_MS = 5000

export default function Section2Hero() {
  // ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
  if (isChristmasCampaignEnabled()) {
    return <ChristmasHeroBanner />
  }
  // ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
  return <DefaultHeroSlideshow />
}

function DefaultHeroSlideshow() {
  const navigate = useNavigate()
  const [current, setCurrent] = useState(0)
  const [paused, setPaused] = useState(false)
  const touchStartX = useRef(null)

  const next = useCallback(() => {
    setCurrent((c) => (c + 1) % slides.length)
  }, [])

  const prev = useCallback(() => {
    setCurrent((c) => (c - 1 + slides.length) % slides.length)
  }, [])

  useEffect(() => {
    if (paused) return
    const timer = setInterval(next, INTERVAL_MS)
    return () => clearInterval(timer)
  }, [next, paused])

  const scrollTo = (id) => {
    smoothScrollTo(id, { offset: -70, duration: 1.3 })
  }

  const currentSlide = slides[current]
  const isRightAligned = currentSlide.align === 'right'

  return (
    <section
      id="section-hero"
      aria-label="Hero Slideshow"
      className="relative w-full overflow-hidden bg-[#1A1614] pt-[64px] sm:pt-[70px] md:pt-[76px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Hero Frame: subtly shorter 16:8 aspect ratio for a cinematic banner feel */}
      <div
        className="relative w-full aspect-[16/8] min-h-[420px] sm:min-h-[460px] md:min-h-0 overflow-hidden bg-[#151210]"
        onTouchStart={(e) => {
          touchStartX.current = e.touches?.[0]?.clientX ?? null
          setPaused(true)
        }}
        onTouchEnd={(e) => {
          const endX = e.changedTouches?.[0]?.clientX
          if (touchStartX.current !== null && typeof endX === 'number') {
            const delta = endX - touchStartX.current
            if (Math.abs(delta) > 40) {
              if (delta < 0) next()
              else prev()
            }
          }
          touchStartX.current = null
          setPaused(false)
        }}
      >
        
        {/* Slide Images */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, scale: 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.85, ease: [0.4, 0, 0.2, 1] }}
            className="absolute inset-0"
          >
            <img
              src={currentSlide.src}
              alt={currentSlide.alt}
              className={`w-full h-full object-cover ${currentSlide.objectPosition || 'object-center'}`}
              loading="eager"
            />

            {/* Directional gradient overlay matching negative space alignment */}
            <div
              className={`absolute inset-y-0 transition-opacity duration-700 pointer-events-none ${
                isRightAligned
                  ? 'right-0 w-full sm:w-[60%] lg:w-[48%] xl:w-[44%] bg-gradient-to-l from-[#0F0A08]/75 via-[#0F0A08]/25 to-transparent'
                  : 'left-0 w-full sm:w-[60%] lg:w-[48%] xl:w-[44%] bg-gradient-to-r from-[#0F0A08]/75 via-[#0F0A08]/25 to-transparent'
              }`}
            />
          </motion.div>
        </AnimatePresence>

        {/* Text Overlay — Aligned within standard container width */}
        <div className="absolute inset-0 pointer-events-none z-10 flex justify-center">
          <div className="w-full max-w-[1380px] h-full mx-auto px-4 sm:px-6 lg:px-10 relative">
            <AnimatePresence mode="wait">
              <motion.div
                key={`text-${currentSlide.id}`}
                initial={{ opacity: 0, x: isRightAligned ? 25 : -25 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: isRightAligned ? -20 : 20 }}
                transition={{ duration: 0.65, delay: 0.15, ease: [0.4, 0, 0.2, 1] }}
                className={`absolute inset-y-0 pointer-events-auto flex flex-col justify-center max-w-[420px] sm:max-w-[480px] lg:max-w-[46%] xl:max-w-[42%] ${
                  isRightAligned ? 'right-4 sm:right-6 lg:right-10 items-start text-left' : 'left-4 sm:left-6 lg:left-10 items-start text-left'
                }`}
              >
                {/* Eyebrow badge */}
                {currentSlide.eyebrow ? (
                  <span className="inline-block font-sans text-[10px] sm:text-xs font-bold tracking-[0.25em] text-[#D4AF37] uppercase mb-2.5 sm:mb-4 drop-shadow-sm">
                    {currentSlide.eyebrow}
                  </span>
                ) : null}

                {/* Main Headline */}
                <h1 className={`font-serif text-2xl sm:text-4xl lg:text-[46px] xl:text-5xl font-bold text-white leading-[1.12] ${currentSlide.sub ? 'mb-3 sm:mb-4' : 'mb-6 sm:mb-8'} tracking-tight whitespace-pre-line drop-shadow-md`}>
                  {currentSlide.headline}
                </h1>

                {/* Sub-headline */}
                {currentSlide.sub ? (
                  <p className="font-sans text-xs sm:text-sm lg:text-base text-white/80 font-normal leading-relaxed mb-5 sm:mb-7 max-w-sm sm:max-w-md drop-shadow-sm">
                    {currentSlide.sub}
                  </p>
                ) : null}

                {/* CTAs */}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (currentSlide.link?.startsWith('#')) {
                        scrollTo(currentSlide.link)
                      } else if (currentSlide.link) {
                        navigate(currentSlide.link)
                      } else {
                        scrollTo('#section-products')
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 bg-[#FAF8F5] hover:bg-[#D4AF37] text-[#1A1614] font-sans text-[11px] sm:text-xs font-bold tracking-[0.18em] px-5 sm:px-7 py-2.5 sm:py-3.5 rounded-[2px] transition-all duration-200 uppercase cursor-pointer active:scale-[0.98] focus:outline-none shadow-luxury"
                    aria-label="Khám phá bộ sưu tập"
                  >
                    → KHÁM PHÁ
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Slide Counter & Dots — Aligned with 1380px container */}
        <div className="absolute inset-x-0 bottom-4 sm:bottom-6 pointer-events-none z-20 flex justify-center">
          <div className="w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 flex items-center pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setCurrent(i)}
                  className={`transition-all duration-300 rounded-full focus:outline-none cursor-pointer ${
                    i === current
                      ? 'bg-[#D4AF37] w-6 sm:w-7 h-1.5 shadow-gold-glow'
                      : 'bg-white/40 hover:bg-white/75 w-1.5 h-1.5'
                  }`}
                />
              ))}
              <span className="ml-2 font-sans text-[10px] sm:text-[11px] font-medium text-white/60 tracking-widest select-none">
                {String(current + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Arrows — đặt góc dưới phải trên mobile để không đè chữ, giữ nguyên hai bên từ sm+ */}
        <button
          type="button"
          aria-label="Previous slide"
          onClick={prev}
          className="absolute bottom-3 right-12 sm:bottom-auto sm:right-auto sm:left-4 sm:top-1/2 sm:-translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-full bg-black/30 hover:bg-black/60 text-white/80 hover:text-white backdrop-blur-sm transition-all duration-200 focus:outline-none cursor-pointer"
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 3L5 8L10 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="Next slide"
          onClick={next}
          className="absolute bottom-3 right-3 sm:bottom-auto sm:right-4 sm:top-1/2 sm:-translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-full bg-black/30 hover:bg-black/60 text-white/80 hover:text-white backdrop-blur-sm transition-all duration-200 focus:outline-none cursor-pointer"
        >
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 3L11 8L6 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {/* Bottom Gold Progress Bar */}
        {!paused && (
          <motion.div
            key={`progress-${current}-${paused}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: INTERVAL_MS / 1000, ease: 'linear' }}
            style={{ transformOrigin: 'left' }}
            className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#D4AF37] z-20"
          />
        )}
      </div>
    </section>
  )
}
