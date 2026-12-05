import { useState } from 'react'
import { Link } from '@/lib/router-compat'
import { Mail, Phone, MapPin } from 'lucide-react'
import PolicyModal from '../ui/PolicyModal'
import { smoothScrollTo } from '../../lib/smoothScroll'

function InstagramIcon({ className = 'w-4 h-4' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  )
}

function FacebookIcon({ className = 'w-4 h-4' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
    </svg>
  )
}

function TiktokIcon({ className = 'w-4 h-4' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07z" />
    </svg>
  )
}

export default function Section12Footer() {
  const [policyModalOpen, setPolicyModalOpen] = useState(false)
  const [activePolicy, setActivePolicy] = useState('privacy')
  const [newsletterMsg, setNewsletterMsg] = useState(false)

  const openPolicy = (e, policyKey) => {
    e.preventDefault()
    setActivePolicy(policyKey)
    setPolicyModalOpen(true)
  }

  const handleNewsletter = (e) => {
    e.preventDefault()
    setNewsletterMsg(true)
    setTimeout(() => setNewsletterMsg(false), 3000)
  }

  const footerNavLinks = [
    { label: 'Bộ sưu tập', href: '/#section-products', hash: '#section-products', isAnchor: true },
    { label: 'Giới thiệu', href: '/#section-dark-contrast', hash: '#section-dark-contrast', isAnchor: true },
    { label: 'Ưu đãi hội viên', href: '/hoi-vien' },
    { label: 'Chính sách bảo mật', href: '/chinh-sach?tab=privacy' },
    { label: 'Chính sách đổi hàng', href: '/chinh-sach?tab=exchange' },
    { label: 'Chính sách giao hàng', href: '/chinh-sach?tab=shipping' },
  ]

  const handleNavClick = (e, link) => {
    if (typeof window !== 'undefined' && window.location.pathname === '/') {
      e.preventDefault()
      smoothScrollTo(link.hash || link.href, { offset: -70, duration: 1.3 })
    }
  }

  return (
    <>
      <footer
        id="section-footer"
        aria-label="Footer"
        className="bg-[#2C201A] text-white pt-12 sm:pt-14 pb-8 border-t border-white/10 relative overflow-hidden"
      >
        <div className="w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10">
          
          {/* Footer tagline */}
          <div className="border-b border-white/15 pb-8 sm:pb-9 mb-8 sm:mb-9 text-center lg:text-left flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5 sm:gap-6">
            <div>
              <span className="font-sans text-xs font-bold tracking-[0.25em] text-white/60 uppercase block mb-2 sm:mb-2.5">
                {'\n'}
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-[#D4AF37] leading-[1.08] tracking-tight">
                "STYLE TO BE{'\u00a0'}
                <span className="block">{'\u00a0        '}LIVED IN"</span>
              </h2>
              <p className="font-sans text-sm text-white/50 mt-1.5 italic">
                — QuanNguyenS
              </p>
            </div>

            <div className="text-sm font-sans text-white/70 max-w-sm text-center lg:text-right leading-relaxed">
              Every girl deserves QuanNguyenS Pyjama
            </div>
          </div>

          {/* Footer columns */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 sm:pb-9 border-b border-white/10">
            
            {/* Col 1: Nav & Policies */}
            <div className="md:col-span-4">
              <h3 className="font-serif text-base sm:text-lg font-bold text-[#D4AF37] mb-3">
                Điều Hướng & Chính Sách
              </h3>
              <ul className="space-y-2">
                {footerNavLinks.filter((link) => link.label && link.label.trim()).map((link) => (
                  <li key={link.label}>
                    {link.isAnchor ? (
                      <a
                        href={link.href}
                        onClick={(e) => handleNavClick(e, link)}
                        className="font-sans text-sm text-white/80 hover:text-[#D4AF37] transition-colors link-underline"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        to={link.href}
                        className="font-sans text-sm text-white/80 hover:text-[#D4AF37] transition-colors link-underline text-left inline-block"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            {/* Col 2: Contact info */}
            <div className="md:col-span-4">
              <h3 className="font-serif text-base sm:text-lg font-bold text-[#D4AF37] mb-3">
                Thông Tin Liên Hệ
              </h3>
              <div className="space-y-2.5 font-sans text-xs sm:text-sm text-white/75 leading-relaxed">
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  <span>Hai Bà Trưng, Hà Nội</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  <a href="tel:0973486218" className="hover:text-[#D4AF37] transition-colors">
                    0973 486 218
                  </a>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  <a href="mailto:quannguyens403@gmail.com" className="hover:text-[#D4AF37] transition-colors">
                    quannguyens403@gmail.com
                  </a>
                </div>
              </div>
            </div>

            {/* Col 3: Social + newsletter */}
            <div className="md:col-span-4">
              <h3 className="font-serif text-base sm:text-lg font-bold text-[#D4AF37] mb-3">
                Kết nối với chúng tôi{'\u00a0'}
              </h3>
              <p className="font-sans text-xs text-white/75 leading-relaxed mb-3">
                Follow <span className="text-[#D4AF37] font-semibold">@qns.style</span> để xem phong cách phối đồ hàng ngày ↗
              </p>
              <div className="flex gap-2.5 mb-4">
                <a
                  href="https://www.instagram.com/qns.style"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram QuanNguyenS"
                  className="p-2 bg-white/5 hover:bg-[#D4AF37] hover:text-[#2C201A] rounded-full transition-all text-white"
                >
                  <InstagramIcon className="w-4 h-4" />
                </a>
                <a
                  href="https://www.facebook.com/qns.style"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook QuanNguyenS"
                  className="p-2 bg-white/5 hover:bg-[#D4AF37] hover:text-[#2C201A] rounded-full transition-all text-white"
                >
                  <FacebookIcon className="w-4 h-4" />
                </a>
                <a
                  href="https://tiktok.com/@quannguyens"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="TikTok QuanNguyenS"
                  className="p-2 bg-white/5 hover:bg-[#D4AF37] hover:text-[#2C201A] rounded-full transition-all text-white"
                >
                  <TiktokIcon className="w-4 h-4" />
                </a>
              </div>

              {/* Newsletter */}
              <p className="font-sans text-xs text-white/60 mb-1.5">
                Nhận thông báo về bộ sưu tập mới:
              </p>
              <form onSubmit={handleNewsletter} className="flex">
                <input
                  type="email"
                  required
                  placeholder="Email của bạn..."
                  className="bg-[#1E1510] border border-white/20 text-base md:text-xs px-3 py-2 text-white placeholder-white/40 focus:outline-none focus:border-[#D4AF37] rounded-l-[2px] w-full"
                />
                <button
                  type="submit"
                  className="bg-[#D4AF37] text-[#2C201A] font-sans font-bold text-xs px-4 py-2 rounded-r-[2px] hover:bg-[#B8860B] transition-colors uppercase"
                >
                  Gửi
                </button>
              </form>
              {newsletterMsg && (
                <p className="font-sans text-xs text-[#D4AF37] mt-1 font-medium">
                  ✓ Đăng ký nhận bản tin thành công
                </p>
              )}
            </div>

          </div>

          {/* Bottom bar */}
          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-sans text-white/60">
            
            <div className="flex items-center gap-6 flex-wrap justify-center sm:justify-start">
              <button
                onClick={(e) => openPolicy(e, 'privacy')}
                className="hover:text-[#D4AF37] transition-colors"
              >
                Chính sách bảo mật
              </button>
              <span className="text-white/20">•</span>
              <button
                onClick={(e) => openPolicy(e, 'shipping')}
                className="hover:text-[#D4AF37] transition-colors"
              >
                Chính sách giao hàng
              </button>
              <span className="text-white/20">•</span>
              <button
                onClick={(e) => openPolicy(e, 'return')}
                className="hover:text-[#D4AF37] transition-colors"
              >
                Chính sách trả hàng
              </button>
              <span className="text-white/20">•</span>
              <button
                onClick={(e) => openPolicy(e, 'exchange')}
                className="hover:text-[#D4AF37] transition-colors"
              >
                Chính sách đổi hàng
              </button>
            </div>

            <div className="text-center sm:text-right">
              © 2026 QuanNguyenS — Style To Be Lived In
            </div>
          </div>

        </div>
      </footer>

      {/* Policy Modal */}
      <PolicyModal
        isOpen={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
        initialPolicy={activePolicy}
      />
    </>
  )
}
