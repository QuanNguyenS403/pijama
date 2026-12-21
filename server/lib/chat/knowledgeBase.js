/**
 * Knowledge Base Module — Single Source of Truth
 * Đọc trực tiếp từ products.js, policies.js và checkoutConfig.js khi server khởi động.
 * Không sao chép cứng thông tin vào prompt.
 * Cung cấp cơ chế tìm kiếm văn bản cục bộ tiếng Việt (0đ, không phụ thuộc API ngoài).
 */

import { products } from '../../../src/data/products.js'
// ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
import { isChristmasCampaignEnabled } from '../../../src/campaigns/christmas/shared/christmasConfig.js'
import { getChristmasProducts } from '../../../src/campaigns/christmas/shared/christmasCatalog.js'
// ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
import { LOYALTY_TIERS, TIER_ORDER, LOYALTY_RULES } from '../loyalty/loyaltyConfig.js'

// Hàm chuẩn hóa chuỗi tiếng Việt: bỏ dấu, chuyển chữ thường để so khớp
export function removeVietnameseTones(str) {
  if (!str || typeof str !== 'string') return ''
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

// Từ điển từ đồng nghĩa tiếng Việt cho thương mại điện tử
const SYNONYMS = {
  ship: ['giao hang', 'van chuyen', 'phi ship', 'cuoc ship', 'phi giao', 'bao lau nhan'],
  'giao hang': ['ship', 'van chuyen', 'nhan hang', 'thoi gian giao'],
  'doi tra': ['tra hang', 'hoan tien', 'doi size', 'doi mau', 'bao hanh', 'loi'],
  size: ['co', 'kich co', 'bang size', 'vua khong', 'can nang', 'chieu cao', 'form', 'kg', 'cm'],
  'chat lieu': ['vai', 'cotton', 'modal', 'tencel', 'giat', 'bao quan', 'nhan', 'co gian', 'mat'],
  'uu dai': ['voucher', 'ma giam gia', 'khuyen mai', 'discount', 'giam gia', 'code'],
  'thanh toan': ['chuyen khoan', 'cod', 'vietqr', 'tien mat', 'napas', 'vcb'],
  'dia chi': ['o dau', 'cua hang', 'shop o dau', 'showroom', 'ha noi', 'amber riverside'],
  'lien he': ['chu shop', 'hotline', 'zalo', 'sdt', 'dien thoai', 'nhan vien', 'nguoi that', 'gap'],
  'ngu hanh': ['phong thuy', 'menh hoa', 'menh thuy', 'menh tho', 'menh kim', 'menh moc', 'mau hop'],
}

/**
 * Định dạng thông số size chuẩn theo từng sản phẩm từ products.js
 */
export function formatProductSizeDetails(product) {
  const sizeKeys = product?.sizes || []
  return sizeKeys.map((s) => {
    const guide = product.sizeGuide?.[s]
    if (!guide) return `Size ${s}`
    const parts = []
    if (guide.weight) parts.push(`cân nặng ${guide.weight}`)
    if (guide.height) parts.push(`chiều cao ${guide.height}`)
    if (guide.shirtLength) parts.push(`dài áo ${guide.shirtLength}`)
    if (guide.chest) parts.push(`ngực ${guide.chest}`)
    if (guide.sleeveLength) parts.push(`dài tay ${guide.sleeveLength}`)
    if (guide.maxWaist) parts.push(`max eo ${guide.maxWaist}`)
    else if (guide.waist) parts.push(`eo ${guide.waist}`)
    if (guide.thigh) parts.push(`đùi ${guide.thigh}`)
    if (guide.trouserLength) parts.push(`dài quần ${guide.trouserLength}`)
    return `Size ${s}: ${parts.join(' · ')}`
  })
}

/**
 * Xây dựng danh sách các mẩu kiến thức (chunks) tự động từ dữ liệu chuẩn
 */
function buildKnowledgeChunks(sourceProducts = products) {
  const chunks = []

  // 1. Chunks Sản phẩm
  for (const p of sourceProducts) {
    const sizeKeys = p.sizes || []
    const sizeDetails = formatProductSizeDetails(p).join('; ')

    const colors = (p.colors || []).map((c) => c.label || c.name).join(', ')
    const preOrderNote = p.preOrder?.enabled
      ? 'Hàng đặt may thủ công (Pre-order): Giao dự kiến trong 7-10 ngày làm việc.'
      : 'Hàng có sẵn trong kho, đóng gói gửi đi trong 24h.'

    const fengShuiNote = p.fengShui
      ? `Gợi cảm hứng Ngũ Hành thẩm mỹ: Hành ${p.fengShui.element} (${p.fengShui.color}), hòa hợp với mệnh ${p.fengShui.goodFor?.join(', ')}. Ghi chú: ${p.fengShui.energyNote}`
      : ''

    const careNote = Array.isArray(p.careInstructions) ? p.careInstructions.join('. ') : ''
    const highlightsNote = Array.isArray(p.highlights) ? p.highlights.join('. ') : ''

    chunks.push({
      id: `product_${p.id}`,
      topic: 'product',
      productId: p.id,
      slug: p.slug,
      title: `${p.name} (${p.subtitle || ''})`,
      price: p.price,
      originalPrice: p.originalPrice || null,
      text: [
        `Tên sản phẩm: ${p.name}.`,
        `Phụ đề: ${p.subtitle || ''}.`,
        `Giá niêm yết: ${p.price.toLocaleString('vi-VN')}đ${p.originalPrice ? ` (Giá gốc ${p.originalPrice.toLocaleString('vi-VN')}đ, giảm ${p.discount}%)` : ''}.`,
        `Màu sắc & họa tiết: ${colors}.`,
        `Các kích cỡ: ${sizeKeys.join(', ')}.`,
        `Bảng size chi tiết: ${sizeDetails}.`,
        `Chất liệu: ${p.fabric || ''} (${p.fabricDetail || ''}).`,
        `Điểm nổi bật: ${highlightsNote}`,
        `Hướng dẫn giặt & bảo quản: ${careNote}`,
        preOrderNote,
        fengShuiNote,
      ]
        .filter(Boolean)
        .join(' '),
      keywords: [
        p.name,
        p.subtitle,
        p.slug,
        colors,
        ...sizeKeys,
        p.fabric,
        p.fengShui?.element,
      ]
        .filter(Boolean)
        .join(' '),
    })
  }

  // 2. Chunks Chính sách Giao hàng & Vận chuyển
  chunks.push({
    id: 'policy_shipping',
    topic: 'shipping',
    title: 'Chính sách Vận chuyển & Giao hàng',
    text: [
      'Miễn phí vận chuyển (Freeship) toàn quốc cho đơn hàng có tạm tính từ 500.000đ trở lên (tính theo tạm tính trước giảm giá).',
      'Đơn hàng có tạm tính dưới 500.000đ áp dụng phí vận chuyển tiêu chuẩn 10.000đ toàn quốc.',
      'Thời gian giao hàng dự kiến: Hàng có sẵn giao trong 2–4 ngày làm việc kể từ thời điểm xác nhận đơn hàng; Hàng đặt trước (Pre-order) dự kiến 7–10 ngày làm việc.',
      'Đơn hỗn hợp (vừa hàng có sẵn vừa Pre-order) có thể chọn giao gộp hoặc giao tách 2 đợt; giao tách 2 đợt phụ thu thêm 30.000đ.',
      'Thanh toán khi nhận hàng (COD): Áp dụng giao hàng trên toàn quốc; quý khách được đồng kiểm gói hàng trước khi thanh toán.',
    ].join(' '),
    keywords: 'ship giao hang phi ship van chuyen freeship thoi gian 10000 500000 toan quoc cod giao tach 2 dot pre-order',
  })

  // 3. Chunks Chính sách Đổi hàng & Trả hàng
  chunks.push({
    id: 'policy_return',
    topic: 'return',
    title: 'Chính sách Đổi hàng & Trả hàng',
    text: [
      'Chính sách Đổi hàng: Khách hàng được đổi sản phẩm 01 lần duy nhất trong 07 ngày kể từ ngày nhận hàng (sản phẩm chưa qua sử dụng, giặt tẩy, còn hóa đơn và nguyên tag mác; nguyên giá hoặc sale dưới 30%). Đổi theo nhu cầu khách hàng chịu phí ship 02 chiều; đổi do lỗi nhà sản xuất miễn phí vận chuyển 02 chiều.',
      'Chính sách Trả hàng: Áp dụng 01 lần duy nhất, thời hạn gửi yêu cầu trả hàng là 03 ngày kể từ ngày nhận hàng và gửi trả sản phẩm tối đa 02 ngày kể từ lúc gửi yêu cầu (trong vòng 05 ngày). Hàng chưa qua sử dụng, còn hóa đơn và nguyên tag mác, không áp dụng cho hàng sale từ 30% trở lên, đồng giá, phụ kiện hoặc đơn dùng Giftcard.',
      'Hotline tiếp nhận hỗ trợ: 0973 486 218 hoặc Email: quannguyens403@gmail.com.',
    ].join(' '),
    keywords: 'doi tra hoan tien tra hang doi hang 7 ngay 3 ngay 5 ngay loi nha san xuat phi ship',
  })

  // 4. Chunks Phương thức Thanh toán & Ưu đãi Chuyển khoản
  chunks.push({
    id: 'policy_payment',
    topic: 'payment',
    title: 'Phương thức Thanh toán & Ưu đãi',
    text: [
      'QuanNguyenS hỗ trợ 2 phương thức thanh toán an toàn:',
      '1. Thanh toán khi nhận hàng (COD): Áp dụng giao hàng trên toàn quốc; quý khách được đồng kiểm gói hàng cùng bưu tá trước khi thanh toán.',
      '2. Chuyển khoản VietQR / Napas 24/7 (áp dụng toàn quốc): Nhận ưu đãi GIẢM thêm 10% trên giá trị đơn hàng sau các ưu đãi khác (hạng hội viên, voucher).',
      'Thông tin thanh toán: Vietcombank (VCB), STK: 1050773506, Chủ tài khoản: NGUYEN DUC QUAN.',
      'Sau khi quét mã VietQR và chuyển khoản thành công, quý khách tải lên ảnh chụp màn hình giao dịch và bấm xác nhận Thanh toán trên trang đơn hàng để chủ shop đối soát và xác nhận đơn.',
    ].join(' '),
    keywords: 'thanh toan cod toan quoc chuyen khoan vietqr giam 10% ngan hang vcb napas tien mat',
  })

  // 5. Chunks Thông tin Shop & Kênh Hỗ trợ
  chunks.push({
    id: 'shop_info',
    topic: 'contact',
    title: 'Thông tin Thương hiệu & Kênh Liên hệ QuanNguyenS',
    text: [
      'Thương hiệu: QuanNguyenS — Thời trang sleepwear cao cấp định vị Style To Be Lived In ("Every girls deserve QuanNguyenS\'s Sleepwear").',
      'Slogan chính: "Style To Be Lived In".',
      'Địa chỉ: Hai Bà Trưng, Hà Nội.',
      'Hotline & Zalo tư vấn: 0973 486 218.',
      'Link chat Zalo trực tiếp: https://zalo.me/0973486218.',
      'Email: quannguyens403@gmail.com.',
      'Website chính thức: https://www.quannguyens.com.',
    ].join(' '),
    keywords: 'dia chi quannguyens hai ba trung ha noi hotline zalo 0973 486 218 email lien he',
  })

  // 6. Chunks Hướng dẫn Tra cứu Đơn hàng
  chunks.push({
    id: 'guide_order_tracking',
    topic: 'tracking',
    title: 'Hướng dẫn Tra cứu Hành trình Đơn hàng',
    text: [
      'Để tra cứu tình trạng đơn hàng, quý khách có thể kiểm tra email xác nhận đơn hàng chứa link tra cứu trực tiếp.',
      'Hoặc đăng nhập vào mục "Tài Khoản" tại https://quannguyens.com/tai-khoan để xem lịch sử đơn hàng và mã bưu vận Viettel Post kèm link theo dõi.',
      'Trợ lý QuanNguyenS không tự ý đọc hoặc chỉnh sửa thông tin đơn hàng trong khung chat vì lý do bảo mật quyền riêng tư.',
    ].join(' '),
    keywords: 'tra cuu don hang o dau kiem tra don hanh trinh viettel post ma don link',
  })

  // 7. Chương trình Hội viên Thân Thiết (đọc trực tiếp từ loyaltyConfig.js)
  const fmtVnd = (n) => Number(n).toLocaleString('vi-VN')
  const tierLines = TIER_ORDER.map((code) => {
    const t = LOYALTY_TIERS[code]
    return code === 'MEMBER'
      ? `Hạng ${t.name}: mặc định khi đăng ký, chưa có giảm giá hạng.`
      : `Hạng ${t.name}: từ ${fmtVnd(t.thresholdSpend)}đ chi tiêu (trong ${LOYALTY_RULES.TIER_WINDOW_DAYS} ngày), giảm ${t.discountPercent}% mọi đơn hàng.`
  })
  chunks.push({
    id: 'loyalty_program',
    topic: 'loyalty',
    title: 'Chương trình Hội viên Thân Thiết QuanNguyenS',
    text: [
      'Đăng ký hội viên bằng Số điện thoại + mã OTP gửi qua Telegram.',
      `Tích điểm: ${fmtVnd(LOYALTY_RULES.SPEND_PER_POINT)}đ = 1 điểm, điểm chỉ được cộng chính thức khi đơn hàng giao thành công.`,
      `Đổi điểm: ${LOYALTY_RULES.POINTS_PER_VOUCHER} điểm = voucher ${fmtVnd(LOYALTY_RULES.VOUCHER_AMOUNT_PER_REDEEM)}đ (yêu cầu xác thực OTP).`,
      ...tierLines,
      'Ưu đãi hạng hội viên được tính trước, sau đó đến voucher, và cuối cùng là giảm 10% khi thanh toán VietQR.',
    ].join(' '),
    keywords: 'hoi vien than thiet tich diem doi diem uu dai hang bac vang kim cuong loyalty member voucher sinh nhat',
  })

  return chunks
}

// Khởi tạo bộ nhớ Knowledge Base
const KNOWLEDGE_CHUNKS = buildKnowledgeChunks(products)
// ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
let CHRISTMAS_KNOWLEDGE_CHUNKS = null
function getActiveProductsForKnowledge() {
  return isChristmasCampaignEnabled() ? getChristmasProducts(products) : products
}
function getActiveKnowledgeChunks() {
  if (!isChristmasCampaignEnabled()) return KNOWLEDGE_CHUNKS
  if (!CHRISTMAS_KNOWLEDGE_CHUNKS) {
    CHRISTMAS_KNOWLEDGE_CHUNKS = buildKnowledgeChunks(getChristmasProducts(products))
  }
  return CHRISTMAS_KNOWLEDGE_CHUNKS
}
// ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──

/**
 * Tìm kiếm các mẩu kiến thức liên quan nhất dựa trên truy vấn người dùng
 * Sử dụng thuật toán so khớp token + từ đồng nghĩa + loại bỏ dấu tiếng Việt (Local BM-Score)
 * @param {string} query - Câu hỏi của khách hàng
 * @param {number} topK - Số lượng chunk trả về (mặc định 3)
 * @returns {Array<Object>}
 */
export function retrieveKnowledge(query, topK = 3) {
  if (!query || typeof query !== 'string') return []

  const cleanQuery = removeVietnameseTones(query)
  const queryTokens = cleanQuery.split(/[\s,?.!;:()/-]+/).filter((t) => t.length > 1)

  // Mở rộng queryTokens bằng từ đồng nghĩa
  const expandedTokens = new Set(queryTokens)
  for (const [key, synList] of Object.entries(SYNONYMS)) {
    const keyNorm = removeVietnameseTones(key)
    if (cleanQuery.includes(keyNorm)) {
      for (const syn of synList) {
        removeVietnameseTones(syn).split(/\s+/).forEach((t) => expandedTokens.add(t))
      }
    }
    for (const syn of synList) {
      if (cleanQuery.includes(removeVietnameseTones(syn))) {
        removeVietnameseTones(key).split(/\s+/).forEach((t) => expandedTokens.add(t))
      }
    }
  }

  // Chấm điểm từng chunk
  let activeChunks = KNOWLEDGE_CHUNKS
  // ── [START SEASONAL CAMPAIGN: CHRISTMAS] ──
  activeChunks = getActiveKnowledgeChunks()
  // ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
  const scoredChunks = activeChunks.map((chunk) => {
    let score = 0
    const chunkTextNorm = removeVietnameseTones(chunk.text + ' ' + (chunk.keywords || ''))

    for (const token of expandedTokens) {
      if (token.length < 2) continue
      // Khớp chính xác từ
      const regex = new RegExp(`\\b${token}\\b`, 'gi')
      const matches = chunkTextNorm.match(regex)
      if (matches) {
        score += matches.length * 3
      } else if (chunkTextNorm.includes(token)) {
        score += 1
      }
    }

    // Ưu tiên sản phẩm đích danh nếu query nhắc đúng tên hoặc màu sắc đặc trưng
    if (chunk.topic === 'product') {
      const titleLower = chunk.title.toLowerCase()
      if ((titleLower.includes('feliz') || chunk.slug === 'feliz-set') && (cleanQuery.includes('feliz') || cleanQuery.includes('do') || cleanQuery.includes('red'))) {
        score += 35
      } else if ((titleLower.includes('galaxia') || chunk.slug === 'galaxia-set') && (cleanQuery.includes('galaxia') || cleanQuery.includes('navy') || cleanQuery.includes('caro'))) {
        score += 35
      } else if (titleLower.includes('blanca') && (cleanQuery.includes('blanca') || cleanQuery.includes('trang') || cleanQuery.includes('white'))) {
        score += 35
      } else if ((titleLower.includes('mary') || chunk.slug === 'mary-set') && (cleanQuery.includes('mary') || cleanQuery.includes('matcha') || cleanQuery.includes('soc hong') || cleanQuery.includes('xanh com'))) {
        score += 35
      } else if ((titleLower.includes('yellow') || chunk.slug === 'yellow-set') && (cleanQuery.includes('yellow') || cleanQuery.includes('vang bo') || cleanQuery.includes('vang kem') || cleanQuery.includes('mau vang') || (cleanQuery.includes('hoa nhi') && !cleanQuery.includes('hong') && !cleanQuery.includes('pink')))) {
        score += 35
      } else if ((titleLower.includes('pink') || chunk.slug === 'pink-set') && (cleanQuery.includes('pink') || cleanQuery.includes('hong phan') || cleanQuery.includes('mau hong') || (cleanQuery.includes('hoa nhi') && (cleanQuery.includes('hong') || cleanQuery.includes('pink'))))) {
        score += 35
      }
    }

    return { ...chunk, score }
  })

  // Sắp xếp điểm giảm dần và lấy topK
  return scoredChunks
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}

/**
 * Lấy toàn bộ danh sách sản phẩm tóm tắt cho persona / system context
 */
export function getAllProductsSummary() {
  let activeProducts = products
  // ── [START SEASONAL CAMPAIGN: CHRISTMAS] ──
  activeProducts = getActiveProductsForKnowledge()
  // ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
  return activeProducts.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    subtitle: p.subtitle,
    price: p.price,
    originalPrice: p.originalPrice || null,
    discount: p.discount || 0,
    sizes: p.sizes,
    colors: (p.colors || []).map((c) => c.label || c.name),
    fabric: p.fabric,
    preOrder: !!p.preOrder?.enabled,
    fengShui: p.fengShui ? `${p.fengShui.element} (${p.fengShui.goodFor?.join(', ')})` : null,
  }))
}

/**
 * Tạo phản hồi bảng size đồng bộ 100% với thông số hiện có trên website (src/data/products.js)
 */
export function buildWebsiteSizeGuideReply() {
  let activeProducts = products
  // ── [START SEASONAL CAMPAIGN: CHRISTMAS] ──
  activeProducts = getActiveProductsForKnowledge()
  // ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
  const productBlocks = activeProducts.map((p) => {
    const sizesLabel = (p.sizes || []).join(', ')
    const lines = formatProductSizeDetails(p).map((line) => `  - ${line}`).join('\n')
    return `• **${p.name}** (Size ${sizesLabel}):\n${lines}`
  })

  return (
    'Dạ QuanNguyenS gửi anh/chị bảng size chuẩn theo đúng thông số từng mẫu đang hiển thị trên website ạ:\n\n' +
    productBlocks.join('\n\n') +
    '\n\nAnh/chị cho em xin mẫu đang quan tâm cùng chiều cao, cân nặng hoặc số đo ngực/eo để em chọn size vừa vặn nhất cho mình nhé!'
  )
}

export { KNOWLEDGE_CHUNKS }
