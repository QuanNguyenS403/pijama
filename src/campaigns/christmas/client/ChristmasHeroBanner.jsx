/**
 * [SEASONAL CAMPAIGN: CHRISTMAS] — Banner Video Trang Chủ Độc Lập
 * Cô lập toàn bộ video desktop (1920x1080), video mobile (1080x1200),
 * vòng lặp tự động 5 giây mỗi slide và chiều cao banner gọn trên desktop.
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { smoothScrollTo } from '../../../lib/smoothScroll'
import heroSlide01 from '../../../assets/images/hero-slide-01.jpg'
import heroSlide02 from '../../../assets/images/hero-slide-02.jpg'
import heroSlide03 from '../../../assets/images/hero-slide-03.jpg'
import heroSlide04 from '../../../assets/images/hero-slide-04.jpg'
import { CHRISTMAS_CAMPAIGN_CONFIG } from '../shared/christmasConfig'

const slides = [
  {
    id: 1,
    type: 'video',
    desktopSrc: CHRISTMAS_CAMPAIGN_CONFIG.desktopVideoSrc,
    mobileSrc: CHRISTMAS_CAMPAIGN_CONFIG.mobileVideoSrc,
    desktopPoster: CHRISTMAS_CAMPAIGN_CONFIG.desktopPosterSrc,
    mobilePoster: CHRISTMAS_CAMPAIGN_CONFIG.mobilePosterSrc,
    alt: CHRISTMAS_CAMPAIGN_CONFIG.heroVideoAlt,
    eyebrow: '',
    headline: '',
    sub: '',
    align: 'left',
    objectPosition: 'object-center',
    hideOverlayText: true,
    link: '#section-products',
  },
  {
    id: 2,
    type: 'image',
    src: heroSlide04,
    alt: 'Bộ sưu tập sleepwear QuanNguyenS — Every girl deserves QuanNguyenS Sleepwear',
    eyebrow: 'BỘ SƯU TẬP 2026',
    headline: 'Every girl deserves\nQuanNguyenS Sleepwear',
    sub: '',
    align: 'left',
    objectPosition: 'object-center',
    link: '#section-products',
  },
  {
    id: 3,
    type: 'image',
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
    id: 4,
    type: 'image',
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
    id: 5,
    type: 'image',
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

const INTERVAL_MS = CHRISTMAS_CAMPAIGN_CONFIG.heroIntervalMs
const MOBILE_BREAKPOINT_QUERY = '(max-width: 767px)'

function useIsMobileViewport() {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false
    }
    return window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches
  })

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT_QUERY)
    const updateMatch = (event) => setIsMobile(event.matches)
    setIsMobile(mediaQuery.matches)

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', updateMatch)
      return () => mediaQuery.removeEventListener('change', updateMatch)
    }
    mediaQuery.addListener(updateMatch)
    return () => mediaQuery.removeListener(updateMatch)
  }, [])

  return isMobile
}

function HeroVideoSlide({ slide, isMobile, onActivate }) {
  const videoRef = useRef(null)
  const src = isMobile ? slide.mobileSrc : slide.desktopSrc
  const poster = isMobile ? slide.mobilePoster : slide.desktopPoster

  useEffect(() => {
    const el = videoRef.current
    if (!el) return
    el.defaultMuted = true
    el.muted = true
    el.load()
    const playPromise = el.play()
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {})
    }
  }, [src])

  return (
    <div
      role="link"
      tabIndex={0}
      aria-label={slide.alt}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onActivate()
        }
      }}
      className="relative w-full h-full cursor-pointer focus:outline-none"
    >
      <video
        ref={videoRef}
        key={src}
        src={src}
        poster={poster}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        disablePictureInPicture
        aria-label={slide.alt}
        className={`w-full h-full object-cover ${slide.objectPosition || 'object-center'}`}
      />
      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 via-black/15 to-transparent pointer-events-none" />
    </div>
  )
}

export default function ChristmasHeroBanner() {
  const navigate = useNavigate()
  const isMobile = useIsMobileViewport()
  const [current, setCurrent] = useState(0)
  const [paused, setPaused] = useState(false)
  const touchStartX = useRef(null)
  const didSwipeRef = useRef(false)

  const next = useCallback(() => {
    setCurrent((c) => (c + 1) % slides.length)
  }, [])

  const prev = useCallback(() => {
    setCurrent((c) => (c - 1 + slides.length) % slides.length)
  }, [])

  const currentSlide = slides[current]
  const isRightAligned = currentSlide.align === 'right'
  const showOverlayText = !currentSlide.hideOverlayText && Boolean(currentSlide.headline)

  useEffect(() => {
    if (paused) return
    const timer = setTimeout(next, INTERVAL_MS)
    return () => clearTimeout(timer)
  }, [current, next, paused])

  const scrollTo = (id) => {
    smoothScrollTo(id, { offset: -70, duration: 1.3 })
  }

  const handleSlideAction = (slide) => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false
      return
    }
    if (slide.link?.startsWith('#')) {
      scrollTo(slide.link)
    } else if (slide.link) {
      navigate(slide.link)
    } else {
      scrollTo('#section-products')
    }
  }

  return (
    <section
      id="section-hero"
      aria-label="Hero Slideshow"
      data-campaign="christmas"
      className="relative w-full overflow-hidden bg-[#1A1614] pt-[91px] sm:pt-[99px] md:pt-[103px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Hero Frame: tỷ lệ 9:10 trên mobile khớp video 1080x1200 và 16:8.2 trên desktop để banner gọn vừa tầm mắt */}
      <div
        className="relative w-full aspect-[9/10] min-h-[420px] md:aspect-[16/8.2] md:min-h-0 overflow-hidden bg-[#151210]"
        onTouchStart={(e) => {
          touchStartX.current = e.touches?.[0]?.clientX ?? null
          didSwipeRef.current = false
          setPaused(true)
        }}
        onTouchEnd={(e) => {
          const endX = e.changedTouches?.[0]?.clientX
          if (touchStartX.current !== null && typeof endX === 'number') {
            const delta = endX - touchStartX.current
            if (Math.abs(delta) > 40) {
              didSwipeRef.current = true
              if (delta < 0) next()
              else prev()
            }
          }
          touchStartX.current = null
          setPaused(false)
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, scale: currentSlide.type === 'video' ? 1 : 1.02 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: currentSlide.type === 'video' ? 1 : 0.99 }}
            transition={{ duration: 0.85, ease: [0.4, 0, 0.2, 1] }}
            className="absolute inset-0"
          >
            {currentSlide.type === 'video' ? (
              <HeroVideoSlide
                slide={currentSlide}
                isMobile={isMobile}
                onActivate={() => handleSlideAction(currentSlide)}
              />
            ) : (
              <>
                <img
                  src={currentSlide.src}
                  alt={currentSlide.alt}
                  className={`w-full h-full object-cover ${currentSlide.objectPosition || 'object-center'}`}
                  loading="eager"
                />

                <div
                  className={`absolute inset-y-0 transition-opacity duration-700 pointer-events-none ${
                    isRightAligned
                      ? 'right-0 w-full sm:w-[60%] lg:w-[48%] xl:w-[44%] bg-gradient-to-l from-[#0F0A08]/75 via-[#0F0A08]/25 to-transparent'
                      : 'left-0 w-full sm:w-[60%] lg:w-[48%] xl:w-[44%] bg-gradient-to-r from-[#0F0A08]/75 via-[#0F0A08]/25 to-transparent'
                  }`}
                />
              </>
            )}
          </motion.div>
        </AnimatePresence>

        {showOverlayText && (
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
                  {currentSlide.eyebrow ? (
                    <span className="inline-block font-sans text-[10px] sm:text-xs font-bold tracking-[0.25em] text-[#D4AF37] uppercase mb-2.5 sm:mb-4 drop-shadow-sm">
                      {currentSlide.eyebrow}
                    </span>
                  ) : null}

                  <h1 className={`font-serif text-2xl sm:text-4xl lg:text-[46px] xl:text-5xl font-bold text-white leading-[1.12] ${currentSlide.sub ? 'mb-3 sm:mb-4' : 'mb-6 sm:mb-8'} tracking-tight whitespace-pre-line drop-shadow-md`}>
                    {currentSlide.headline}
                  </h1>

                  {currentSlide.sub ? (
                    <p className="font-sans text-xs sm:text-sm lg:text-base text-white/80 font-normal leading-relaxed mb-5 sm:mb-7 max-w-sm sm:max-w-md drop-shadow-sm">
                      {currentSlide.sub}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleSlideAction(currentSlide)}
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
        )}

        <div className="absolute inset-x-0 bottom-2.5 sm:bottom-4 pointer-events-none z-20 flex justify-center">
          <div className="w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 flex items-center pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setCurrent(i)}
                  className={`transition-all duration-300 rounded-full focus:outline-none cursor-pointer ${
                    current === i
                      ? 'w-7 sm:w-8 h-[3px] bg-[#D4AF37]'
                      : 'w-2 sm:w-2.5 h-[3px] bg-white/40 hover:bg-white/75'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          aria-label="Previous slide"
          onClick={prev}
          className="absolute bottom-2 right-11 sm:bottom-auto sm:right-auto sm:left-4 sm:top-1/2 sm:-translate-y-1/2 z-20 w-7 h-7 sm:w-10 sm:h-10 flex items-center justify-center rounded-full bg-black/30 hover:bg-black/60 text-white/80 hover:text-white backdrop-blur-sm transition-all duration-200 focus:outline-none cursor-pointer"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 3L5 8L10 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <button
          type="button"
          aria-label="Next slide"
          onClick={next}
          className="absolute bottom-2 right-3 sm:bottom-auto sm:right-4 sm:top-1/2 sm:-translate-y-1/2 z-20 w-7 h-7 sm:w-10 sm:h-10 flex items-center justify-center rounded-full bg-black/30 hover:bg-black/60 text-white/80 hover:text-white backdrop-blur-sm transition-all duration-200 focus:outline-none cursor-pointer"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M6 3L11 8L6 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/10 z-20">
          {!paused && (
            <motion.div
              key={current}
              className="h-full bg-[#D4AF37]"
              initial={{ width: '0%' }}
              animate={{ width: '100%' }}
              transition={{ duration: INTERVAL_MS / 1000, ease: 'linear' }}
            />
          )}
        </div>
      </div>
    </section>
  )
}
