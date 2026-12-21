/**
 * Local Smart Advisor Engine (Trợ lý Tư Vấn Thông Minh Cục Bộ)
 * Trả lời tự nhiên, ấm áp, chuẩn mực như một nhân viên bán hàng thời trang cao cấp thực thụ.
 * Hoạt động 100% độc lập, không phụ thuộc vào LLM bên ngoài, không tốn 1 xu chi phí,
 * đảm bảo hệ thống LUÔN LUÔN trả lời được mọi câu hỏi của khách hàng mà không bị rơi vào vòng lặp "gặp chủ shop".
 */

import { products } from '../../../src/data/products.js'
// ── [START SEASONAL CAMPAIGN: CHRISTMAS] (Xóa khối này khi gỡ chiến dịch Giáng Sinh) ──
import { isChristmasCampaignEnabled } from '../../../src/campaigns/christmas/shared/christmasConfig.js'
import { getChristmasProducts } from '../../../src/campaigns/christmas/shared/christmasCatalog.js'
// ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
import { resolveCanonicalProductSlug } from '../../../src/lib/productUtils.js'
import { removeVietnameseTones, retrieveKnowledge, formatProductSizeDetails } from './knowledgeBase.js'
import { buildLiveFacts, LIVE_CONSTANTS } from './liveFacts.js'

function getProductBySlugOrId(slug) {
  const canonical = resolveCanonicalProductSlug(slug)
  let activeProducts = products
  // ── [START SEASONAL CAMPAIGN: CHRISTMAS] ──
  if (isChristmasCampaignEnabled()) {
    activeProducts = getChristmasProducts(products)
  }
  // ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
  return activeProducts.find((p) => p.slug === canonical || p.id === canonical || p.slug === slug || p.id === slug) || null
}

function formatProductPrice(slug) {
  const p = getProductBySlugOrId(slug)
  if (!p) return ''
  const current = `${Number(p.price).toLocaleString('vi-VN')}đ`
  if (p.originalPrice && p.discount > 0) {
    return `${current} (giảm ${p.discount}% từ giá niêm yết ${Number(p.originalPrice).toLocaleString('vi-VN')}đ)`
  }
  return current
}

function formatShortPrice(slug) {
  const p = getProductBySlugOrId(slug)
  return p ? `${Number(p.price).toLocaleString('vi-VN')}đ` : ''
}

function formatInlineSizes(slug) {
  const product = getProductBySlugOrId(slug)
  if (!product) return ''
  return formatProductSizeDetails(product).map((line) => `  - ${line}`).join('\n')
}

/**
 * Trích xuất cân nặng và chiều cao từ tin nhắn khách
 */
function extractBodyMeasurements(text) {
  const norm = removeVietnameseTones(text)
  let weight = null
  let height = null

  // Tìm cân nặng (vd: 45kg, 52 kg, nặng 50, 55 cân, 48 kí)
  const weightMatch =
    norm.match(/(\d{2})\s*(?:kg|kilo|can|ki|ky)\b/) ||
    norm.match(/(?:nang|can\s+nang|nang\s+tam|khoang)\s*(\d{2})\b/) ||
    norm.match(/\b(\d{2})\s*(?:kg|cân|kí)\b/)

  if (weightMatch) {
    const w = parseInt(weightMatch[1], 10)
    if (w >= 35 && w <= 110) weight = w
  }

  // Tìm chiều cao (vd: 1m55, 1m60, 158cm, cao 1m65, cao 160)
  const heightMatch =
    norm.match(/(?:1m|1m\s*)(\d{2})\b/) ||
    norm.match(/(\d{3})\s*(?:cm)?\b/) ||
    norm.match(/(?:cao|chieu\s+cao)\s*(\d{2,3})\b/)

  if (heightMatch) {
    if (heightMatch[1] && heightMatch[1].length === 2) {
      height = 100 + parseInt(heightMatch[1], 10)
    } else if (heightMatch[1] && heightMatch[1].length === 3) {
      const h = parseInt(heightMatch[1], 10)
      if (h >= 140 && h <= 200) height = h
    }
  }

  return { weight, height }
}

/**
 * Tư vấn size dựa trên đúng thông số hiện có trên website (src/data/products.js)
 */
function adviseSize(weight, height) {
  if (!weight && !height) return null

  const blancaSizes = getProductBySlugOrId('blanca-set')?.sizes?.join(', ') || 'S, M'

  if (weight && weight <= 50) {
    return {
      recommendedSize: 'Size S',
      reason: `với cân nặng ${weight}kg${height ? ` và chiều cao ${height}cm` : ''}, anh/chị phù hợp với **Size S** ạ:\n` +
        `• **BLANCA SET**: Size S chuẩn 42–50 kg · 152–162 cm (Ngực 82–86 cm · Eo 64–70 cm).\n` +
        `• **FELIZ SET**, **MARY SET**, **YELLOW SET** & **PINK SET**: Size S dài áo 62,0 cm · ngực 110,0 cm · max eo 103,7 cm · dài quần 90,8 cm.\n` +
        `• **GALAXIA SET**: Size S dài áo 66,5 cm · ngực 127,0 cm · max eo ≈108,0 cm · dài quần 96,3 cm.`,
      models: 'Cả 6 mẫu hiện đều có **Size S** ạ.',
    }
  }

  if (weight && weight >= 51 && weight <= 58) {
    return {
      recommendedSize: 'Size M',
      reason: `với cân nặng ${weight}kg${height ? ` và chiều cao ${height}cm` : ''}, từng mẫu trên website có size tương ứng như sau ạ:\n` +
        `• **BLANCA SET** (chỉ có Size ${blancaSizes}): chuẩn nhất là **Size M** (51–58 kg · 160–167 cm · Ngực 87–93 cm · Eo 71–77 cm).\n` +
        `• **FELIZ SET**, **MARY SET**, **YELLOW SET** & **PINK SET**: **Size M** (ngực áo 118,0 cm · max eo 103,7 cm · dài áo 66,0 cm · dài quần 94,8 cm).\n` +
        `• **GALAXIA SET**: **Size M** (ngực áo 135,0 cm · max eo ≈116,0 cm · dài áo 70,5 cm · dài quần 100,3 cm).`,
      models: 'Cả 6 mẫu **FELIZ SET**, **GALAXIA SET**, **BLANCA SET**, **MARY SET**, **YELLOW SET** và **PINK SET** đều có **Size M** chuẩn đẹp ạ.',
    }
  }

  if (weight && weight >= 59 && weight <= 66) {
    return {
      recommendedSize: 'Size M (Form thoải mái) / Tư vấn theo số đo',
      reason: `dạ hiện tại cả 6 mẫu trên website (**FELIZ SET**, **GALAXIA SET**, **BLANCA SET**, **MARY SET**, **YELLOW SET**, **PINK SET**) đều có 2 size là **Size S** và **Size M** ạ. Với cân nặng ${weight}kg${height ? ` và chiều cao ${height}cm` : ''}, anh/chị tham khảo **Size M** có thông số form rộng rãi như sau ạ:\n` +
        `• **GALAXIA SET** (Caro Navy - ${formatShortPrice('galaxia-set')}): **Size M** dài áo 70,5 cm · ngực áo 135,0 cm · max eo ≈116,0 cm · đùi 72,8 cm · dài quần 100,3 cm.\n` +
        `• **FELIZ SET** (Đỏ - ${formatShortPrice('feliz-set')}), **MARY SET** (${formatShortPrice('mary-set')}), **YELLOW SET** (${formatShortPrice('yellow-set')}) & **PINK SET** (${formatShortPrice('pink-set')}): **Size M** dài áo 66,0 cm · ngực áo 118,0 cm · max eo 103,7 cm · đùi 73,0 cm · dài quần 94,8 cm.\n` +
        `(Lưu ý: Mẫu **BLANCA SET** Size M khuyến nghị cho 51–58 kg, Ngực 87–93 cm, Eo 71–77 cm).`,
      models: `Các mẫu **GALAXIA SET (${formatShortPrice('galaxia-set')})**, **FELIZ SET (${formatShortPrice('feliz-set')})**, **MARY SET (${formatShortPrice('mary-set')})**, **YELLOW SET (${formatShortPrice('yellow-set')})** và **PINK SET (${formatShortPrice('pink-set')})** đều có form **Size M** rộng rãi rất dễ mặc ạ.`,
    }
  }

  if (weight && weight > 66) {
    return {
      recommendedSize: 'Tư vấn theo số đo chi tiết / hỗ trợ trực tiếp',
      reason: `dạ hiện trên website cả 6 mẫu may sẵn chỉ có **Size S** và **Size M** với thông số tối đa ở **Size M** như sau ạ: **GALAXIA SET** Size M (ngực áo 135,0 cm · max eo ≈116,0 cm · đùi 72,8 cm), **FELIZ SET**, **MARY SET**, **YELLOW SET** & **PINK SET** Size M (ngực áo 118,0 cm · max eo 103,7 cm · đùi 73,0 cm), và **BLANCA SET** Size M (51–58 kg). Với cân nặng ${weight}kg, nếu vòng ngực/vòng eo thực tế vẫn nằm trong khoảng thông số trên thì **Size M** của **GALAXIA SET**, **FELIZ SET**, **MARY SET**, **YELLOW SET** hoặc **PINK SET** vẫn vừa, hoặc em có thể kết nối chủ shop để tư vấn kích thước phù hợp nhất cho mình nhé ạ!`,
      models: null,
      needsHandoff: true,
    }
  }

  if (!weight && height) {
    return {
      recommendedSize: 'Cần thêm cân nặng / số đo ngực-eo',
      reason: `với chiều cao ${height}cm, trên website hiện có chiều cao tham chiếu cho **BLANCA SET** (Size S: 152–162 cm, Size M: 160–167 cm) và thông số dài áo/quần chi tiết cho **FELIZ SET**, **MARY SET**, **YELLOW SET**, **PINK SET** (Size S, M) và **GALAXIA SET** (Size S, M).`,
      models: 'Anh/chị cho em xin thêm cân nặng hoặc vòng ngực/vòng eo để em đối chiếu chuẩn size nhất trên bảng thông số website ạ.',
    }
  }

  return null
}

/**
 * Xử lý tư vấn thông minh cục bộ khi khách hỏi
 */
export function generateLocalAdvisorResponse(message, context = {}) {
  const norm = removeVietnameseTones(message)
  const liveFacts = buildLiveFacts(context)

  // 1. Khách hỏi xem danh mục sản phẩm, có những mẫu nào, shop bán gì
  const mentionsSpecificModel =
    norm.includes('pink') ||
    norm.includes('hong phan') ||
    norm.includes('mau hong') ||
    norm.includes('set hong') ||
    norm.includes('bo hong') ||
    norm.includes('yellow') ||
    norm.includes('vang bo') ||
    norm.includes('vang kem') ||
    norm.includes('hoa nhi') ||
    norm.includes('mary') ||
    norm.includes('matcha') ||
    norm.includes('soc hong') ||
    norm.includes('xanh com') ||
    norm.includes('feliz') ||
    norm.includes('galaxia') ||
    norm.includes('blanca')

  if (
    !mentionsSpecificModel && (
    norm.includes('co nhung mau nao') ||
    norm.includes('cac mau') ||
    norm.includes('mau nao dep') ||
    norm.includes('xem mau') ||
    norm.includes('shop ban gi') ||
    norm.includes('co may mau') ||
    norm.includes('gioi thieu mau') ||
    norm.includes('san pham') ||
    norm.includes('tu van mau') ||
    norm.includes('ban chay') ||
    norm.includes('bo do ngu') ||
    norm.includes('bo pijama') ||
    norm.includes('bo sleepwear') ||
    norm.includes('sleepwear')
    )
  ) {
    let promoIntroNote = ''
    // ── [START SEASONAL CAMPAIGN: CHRISTMAS] ──
    if (isChristmasCampaignEnabled()) {
      promoIntroNote = ' (đang ưu đãi giảm 30% so với giá niêm yết)'
    }
    // ── [END SEASONAL CAMPAIGN: CHRISTMAS] ──
    return {
      reply:
        `Dạ QuanNguyenS hiện có 6 bộ sleepwear thiết kế cao cấp trong Bộ Sưu Tập Thu Đông 2026${promoIntroNote} chuẩn phong cách Style To Be Lived In ạ:\n\n` +
        `1. 🌸 **FELIZ SET (${formatShortPrice('feliz-set')})**: Màu Đỏ ấm áp và quyến rũ (Hành Hỏa), viền tương phản sắc nét, cổ notch cổ điển, 100% sợi tự nhiên Cotton-Modal thoáng khí 4 mùa (Size S, M).\n\n` +
        `2. 🌊 **GALAXIA SET (${formatShortPrice('galaxia-set')})**: Họa tiết Caro Navy lịch lãm (Hành Thủy), thiết kế cổ V thanh thoát tôn dáng, chất liệu 95% Modal & 5% Spandex mướt mát chống nhăn tự nhiên (Size S, M).\n\n` +
        `3. ✨ **BLANCA SET (${formatShortPrice('blanca-set')})**: Sắc Trắng tinh khôi quý phái (Hành Kim), phom dáng thanh lịch buông rủ kiêu sa, chế tác từ 100% Tencel Lyocell thượng hạng (Size S, M · Pre-order).\n\n` +
        `4. 🌿 **MARY SET (${formatShortPrice('mary-set')})**: Xanh Matcha phối Sọc Hồng Phấn ngọt ngào (Hành Mộc), cổ bẻ bo tròn viền lé hồng phấn đồng bộ, chất liệu Lụa Satin sinh học cao cấp (Size S, M · Pre-order).\n\n` +
        `5. 🌼 **YELLOW SET (${formatShortPrice('yellow-set')})**: Vàng Bơ pastel điểm Hoa Hồng Nhí li ti viền lé hồng đất dịu ngọt (Hành Thổ), cổ bẻ bo tròn 5 cúc trắng ngà, chất liệu Lụa Satin sinh học cao cấp (Size S, M · Pre-order).\n\n` +
        `6. 🌷 **PINK SET (${formatShortPrice('pink-set')})**: Hồng Phấn pastel điểm Hoa Hồng Nhí li ti viền lé trắng tinh khôi (Hành Hỏa), cổ bẻ bo tròn 4 cúc trắng ngà, chất liệu Lụa Satin sinh học cao cấp (Size S, M · Pre-order).\n\n` +
        'Anh/chị đang tìm đồ mặc nhà thoáng mát hay đang muốn chọn một món quà tinh tế cho người thân ạ?',
      quickReplies: ['Mẫu PINK SET (Hồng Phấn)', 'Mẫu YELLOW SET (Vàng Bơ)', 'Mẫu MARY SET (Matcha)', 'Mẫu FELIZ SET (Đỏ)'],
    }
  }

  // 2. Tư vấn size theo cân nặng / chiều cao cụ thể
  const { weight, height } = extractBodyMeasurements(message)
  if (weight || height) {
    const sizeAdvice = adviseSize(weight, height)
    if (sizeAdvice) {
      if (sizeAdvice.needsHandoff) {
        return {
          reply: `Dạ ${sizeAdvice.reason}`,
          quickReplies: ['Chat Zalo chủ shop', 'Gọi Hotline 0973 486 218', 'Xem các mẫu'],
          handoff: {
            active: true,
            zalo: liveFacts.zaloLink,
            tel: `tel:${String(liveFacts.hotline || '').replace(/\s+/g, '')}`,
            phoneDisplay: liveFacts.hotline,
          },
        }
      }

      return {
        reply: `Dạ ${sizeAdvice.reason}\n\n${sizeAdvice.models}\n\nAnh/chị thích mẫu sleepwear tone màu nào nhất để em gửi chi tiết ạ?`,
        quickReplies: ['Xem PINK SET (Hồng Phấn)', 'Xem YELLOW SET (Vàng Bơ)', 'Xem MARY SET (Matcha)', 'Xem FELIZ SET (Đỏ)'],
      }
    }
  }

  // 2.5. Hỏi chi tiết mẫu MARY SET (Xanh Matcha Sọc Hồng — đặt TRƯỚC FELIZ để không bị '698' chiếm nhánh)
  if (
    norm.includes('mary') ||
    norm.includes('matcha') ||
    norm.includes('soc hong') ||
    norm.includes('xanh com')
  ) {
    const p = getProductBySlugOrId('mary-set')
    return {
      reply:
        'Dạ mẫu **MARY SET** là thiết kế pijama lụa satin pastel mới rất được yêu thích tại QuanNguyenS ạ:\n\n' +
        `• **Giá bán**: ${formatProductPrice('mary-set')} (Hàng đặt trước — Pre-order).\n` +
        '• **Màu sắc & Thiết kế**: Nền Xanh Matcha pastel điểm sọc dọc Hồng Phấn viền trắng kem mảnh (Hành Mộc), cổ bẻ chữ V bo tròn mềm mại, 5 cúc hồng cùng tông và viền lé hồng phấn đồng bộ từ cổ áo, túi ngực đến cổ tay & gấu quần ống suông.\n' +
        '• **Chất liệu**: Lụa Satin Sinh Học Cao Cấp (175 GSM), ánh ngọc trai dịu nhẹ, mềm rủ thoáng mát.\n' +
        `• **Kích cỡ trên website (Size S, M — thông số chuẩn theo Feliz Set)**:\n${formatInlineSizes('mary-set')}\n` +
        '• **Tình trạng**: Hàng đặt trước (Pre-order) — giao hàng dự kiến trong 7–10 ngày làm việc.\n\n' +
        'Anh/chị đang muốn đặt trước Size S hay Size M ạ?',
      quickReplies: ['Tư vấn chọn size', 'Chính sách freeship', 'Xem mẫu FELIZ SET'],
      product: {
        name: 'MARY SET',
        subtitle: 'Pijama Lụa Satin Sọc Pastel · Xanh Matcha Phối Hồng Phấn',
        price: p?.price ?? 698000,
        originalPrice: p?.originalPrice ?? null,
        slug: 'mary-set',
        preOrder: true,
        image: '/images/mary-set-matcha-main.jpg',
      },
    }
  }

  // 2.6. Hỏi chi tiết mẫu YELLOW SET (Vàng Bơ Hoa Nhí — đặt TRƯỚC FELIZ để không bị '698' chiếm nhánh)
  if (
    norm.includes('yellow') ||
    norm.includes('vang bo') ||
    norm.includes('vang kem') ||
    norm.includes('mau vang') ||
    (norm.includes('hoa nhi') && !norm.includes('pink') && !norm.includes('hong'))
  ) {
    const p = getProductBySlugOrId('yellow-set')
    return {
      reply:
        'Dạ mẫu **YELLOW SET** là thiết kế pijama lụa satin hoa nhí pastel mới rất được yêu thích tại QuanNguyenS ạ:\n\n' +
        `• **Giá bán**: ${formatProductPrice('yellow-set')} (Hàng đặt trước — Pre-order).\n` +
        '• **Màu sắc & Thiết kế**: Nền Vàng Bơ pastel dịu mắt in họa tiết hoa hồng nhí đỏ hồng xen lá xanh rêu li ti (Hành Thổ), thân áo trơn tối giản không túi ngực, cổ bẻ chữ V bo tròn mềm mại với 5 cúc trắng ngà và viền lé hồng đất đồng bộ từ cổ áo, cổ tay đến gấu quần ống suông.\n' +
        '• **Chất liệu**: Lụa Satin Sinh Học Cao Cấp (175 GSM), ánh ngọc trai dịu nhẹ, mềm rủ thoáng mát.\n' +
        `• **Kích cỡ trên website (Size S, M — thông số chuẩn theo Feliz Set)**:\n${formatInlineSizes('yellow-set')}\n` +
        '• **Tình trạng**: Hàng đặt trước (Pre-order) — giao hàng dự kiến trong 7–10 ngày làm việc.\n\n' +
        'Anh/chị đang muốn đặt trước Size S hay Size M ạ?',
      quickReplies: ['Tư vấn chọn size', 'Chính sách freeship', 'Xem mẫu PINK SET'],
      product: {
        name: 'YELLOW SET',
        subtitle: 'Pijama Lụa Satin Hoa Nhí · Vàng Bơ Viền Hồng Đất',
        price: p?.price ?? 698000,
        originalPrice: p?.originalPrice ?? null,
        slug: 'yellow-set',
        preOrder: true,
        image: '/images/yellow-set-butter-main.jpg',
      },
    }
  }

  // 2.7. Hỏi chi tiết mẫu PINK SET (Hồng Phấn Hoa Nhí — đặt TRƯỚC FELIZ để không bị '698' chiếm nhánh)
  if (
    norm.includes('pink') ||
    norm.includes('hong phan') ||
    norm.includes('mau hong') ||
    norm.includes('set hong') ||
    norm.includes('bo hong')
  ) {
    const p = getProductBySlugOrId('pink-set')
    return {
      reply:
        'Dạ mẫu **PINK SET** là thiết kế pijama lụa satin hoa nhí pastel mới rất được yêu thích tại QuanNguyenS ạ:\n\n' +
        `• **Giá bán**: ${formatProductPrice('pink-set')} (Hàng đặt trước — Pre-order).\n` +
        '• **Màu sắc & Thiết kế**: Nền Hồng Phấn pastel dịu ngọt in họa tiết hoa hồng nhí đỏ hồng xen lá xanh rêu li ti (Hành Hỏa), thân áo trơn tối giản không túi ngực, cổ bẻ chữ V bo tròn mềm mại với 4 cúc trắng ngà và viền lé trắng tinh khôi đồng bộ từ cổ áo, cổ tay đến gấu quần ống suông.\n' +
        '• **Chất liệu**: Lụa Satin Sinh Học Cao Cấp (175 GSM), ánh ngọc trai dịu nhẹ, mềm rủ thoáng mát.\n' +
        `• **Kích cỡ trên website (Size S, M — thông số chuẩn theo Feliz Set)**:\n${formatInlineSizes('pink-set')}\n` +
        '• **Tình trạng**: Hàng đặt trước (Pre-order) — giao hàng dự kiến trong 7–10 ngày làm việc.\n\n' +
        'Anh/chị đang muốn đặt trước Size S hay Size M ạ?',
      quickReplies: ['Tư vấn chọn size', 'Chính sách freeship', 'Xem mẫu YELLOW SET'],
      product: {
        name: 'PINK SET',
        subtitle: 'Pijama Lụa Satin Hoa Nhí · Hồng Phấn Viền Trắng',
        price: p?.price ?? 698000,
        originalPrice: p?.originalPrice ?? null,
        slug: 'pink-set',
        preOrder: true,
        image: '/images/pink-set-pastel-main.jpg',
      },
    }
  }

  // 3. Hỏi chi tiết mẫu FELIZ SET (Màu Đỏ)
  if (
    norm.includes('feliz') ||
    norm.includes('mau do') ||
    norm.includes('set do') ||
    norm.includes('bo do') ||
    norm.includes('698') ||
    norm.includes('488')
  ) {
    const p = getProductBySlugOrId('feliz-set')
    return {
      reply:
        'Dạ bộ **FELIZ SET** là mẫu sleepwear cổ bẻ kinh điển phong cách châu Âu bán rất chạy tại QuanNguyenS ạ:\n\n' +
        `• **Giá bán**: ${formatProductPrice('feliz-set')}.\n` +
        '• **Màu sắc**: Màu Đỏ mang năng lượng Hỏa ấm áp, quyến rũ và may mắn.\n' +
        '• **Chất liệu**: 100% sợi tự nhiên Cotton-Modal dệt thoi thoáng khí 4 mùa, an toàn cho da nhạy cảm theo tiêu chuẩn OEKO-TEX 100.\n' +
        `• **Kích cỡ trên website (Size S, M)**:\n${formatInlineSizes('feliz-set')}\n` +
        '• **Tình trạng**: Có sẵn hàng giao ngay (giao toàn quốc 2–4 ngày làm việc).\n\n' +
        'Anh/chị đang muốn chọn Size S hay Size M ạ?',
      quickReplies: ['Chọn size cho bộ này', 'Chính sách freeship', 'Xem mẫu Caro Navy'],
      product: {
        name: 'FELIZ SET',
        subtitle: 'Sleepwear Phong Cách Châu Âu · Sắc Đỏ',
        price: p?.price ?? 698000,
        originalPrice: p?.originalPrice ?? null,
        slug: 'feliz-set',
        preOrder: false,
        image: '/images/classic-set-red-main.jpg',
      },
    }
  }

  // 4. Hỏi chi tiết mẫu GALAXIA SET (Caro Navy)
  if (
    norm.includes('galaxia') ||
    norm.includes('caro navy') ||
    norm.includes('caro') ||
    norm.includes('navy') ||
    norm.includes('co v') ||
    norm.includes('498') ||
    norm.includes('348')
  ) {
    const p = getProductBySlugOrId('galaxia-set')
    return {
      reply:
        'Dạ bộ **GALAXIA SET** là thiết kế sleepwear cổ V hiện đại được rất nhiều khách hàng yêu thích:\n\n' +
        `• **Giá bán**: ${formatProductPrice('galaxia-set')}.\n` +
        '• **Màu sắc**: Họa tiết Caro Navy lịch lãm, chiều sâu tĩnh tại của hành Thủy mang lại cảm giác an yên, thư thái.\n' +
        '• **Chất liệu**: 95% sợi gỗ tự nhiên Modal & 5% Spandex cao cấp định lượng 180 GSM, sờ vào mềm mướt mát lạnh và chống nhăn tự nhiên.\n' +
        `• **Kích cỡ trên website (Size S, M)**:\n${formatInlineSizes('galaxia-set')}\n` +
        '• **Tình trạng**: Hàng có sẵn trong kho, đóng gói hộp quà và bàn giao vận chuyển trong 24h.\n\n' +
        'Anh/chị đang muốn chọn Size S hay Size M ạ?',
      quickReplies: ['Tư vấn size S', 'Tư vấn size M', 'Ưu đãi chuyển khoản VietQR'],
      product: {
        name: 'GALAXIA SET',
        subtitle: 'Sleepwear Cổ V Lịch Lãm · Caro Navy',
        price: p?.price ?? 498000,
        originalPrice: p?.originalPrice ?? null,
        slug: 'galaxia-set',
        preOrder: false,
        image: '/images/classic-set-navy-main.jpg',
      },
    }
  }

  // 5. Hỏi chi tiết mẫu BLANCA SET (Sắc Trắng)
  if (
    norm.includes('blanca') ||
    norm.includes('mau trang') ||
    norm.includes('set trang') ||
    norm.includes('bo trang') ||
    norm.includes('pure white') ||
    norm.includes('white') ||
    norm.includes('wide leg') ||
    norm.includes('ong rong') ||
    norm.includes('989') ||
    norm.includes('692')
  ) {
    const p = getProductBySlugOrId('blanca-set')
    return {
      reply:
        'Dạ tuyệt phẩm **BLANCA SET** là dòng sleepwear cao cấp nhất tại QuanNguyenS:\n\n' +
        `• **Giá bán**: ${formatProductPrice('blanca-set')} (Phiên bản giới hạn).\n` +
        '• **Thiết kế**: Phom dáng thanh lịch quý phái chuẩn phong cách châu Âu, tà áo và ống quần buông rủ thướt tha tôn vinh khí chất kiêu sa.\n' +
        '• **Chất liệu**: 100% Tencel Lyocell thượng hạng định lượng 190 GSM, dệt bóng mờ sang trọng, thấm hút gấp 1.5 lần cotton và rủ mềm tự nhiên.\n' +
        '• **Màu sắc**: Sắc Trắng tinh khôi thuần khiết thuộc hành Kim, thanh lọc tâm trí và đón chào nguồn năng lượng tươi mới thịnh vượng.\n' +
        `• **Kích cỡ trên website (Size S, M)**:\n${formatInlineSizes('blanca-set') || formatInlineSizes('the-evening-edit')}\n` +
        '• **Tình trạng**: Hàng đặt may thủ công giao trong 7–10 ngày làm việc.\n\n' +
        'Bộ này diện tiếp khách tại nhà hay làm quà tặng sinh nhật thì cực kỳ đẳng cấp ạ!',
      quickReplies: ['Tư vấn chọn size', 'Chính sách đổi trả', 'Gặp chủ shop'],
      product: {
        name: 'BLANCA SET',
        subtitle: 'Sleepwear Thiết Kế Quý Phái · Sắc Trắng',
        price: p?.price ?? 989000,
        originalPrice: p?.originalPrice ?? null,
        slug: 'blanca-set',
        preOrder: true,
        image: '/images/blanca-set-white-main.jpg',
      },
    }
  }

  // 6. Hỏi về Chất liệu, độ mát, giặt ủi, co rút, nhăn vải
  if (
    norm.includes('vai gi') ||
    norm.includes('chat lieu') ||
    norm.includes('vai co mat khong') ||
    norm.includes('co mat khong') ||
    norm.includes('co nhan khong') ||
    norm.includes('giat may') ||
    norm.includes('co rut') ||
    norm.includes('tencel') ||
    norm.includes('modal') ||
    norm.includes('cotton') ||
    norm.includes('oeko')
  ) {
    return {
      reply:
        'Dạ toàn bộ sản phẩm của QuanNguyenS đều sử dụng chất liệu sợi dệt tự nhiên thượng hạng thân thiện với làn da:\n\n' +
        '• **Cotton-Modal (FELIZ SET)**: Dệt thoi vân chéo thoáng khí 4 mùa, đạt chuẩn an toàn OEKO-TEX 100 không gây kích ứng da.\n' +
        '• **Modal & Spandex (GALAXIA SET)**: Chiết xuất từ sợi gỗ sồi tự nhiên, sờ vào mướt mát, có độ đàn hồi nhẹ và chống nhăn tự nhiên.\n' +
        '• **100% Tencel Lyocell (BLANCA SET)**: Vải sinh học cao cấp có độ bóng mờ sang trọng, mềm rủ quý phái và thấm hút vượt trội.\n' +
        '• **Lụa Satin Sinh Học (MARY SET, YELLOW SET & PINK SET)**: Định lượng 175 GSM ánh ngọc trai dịu nhẹ, mềm rủ thoáng mát và êm dịu trên làn da nhạy cảm.\n\n' +
        '💡 **Hướng dẫn giặt**: Anh/chị nên giặt tay hoặc giặt máy chế độ nhẹ (delicate) dưới 30°C, phơi trong bóng mát và không sấy máy để trang phục giữ form bền đẹp nhiều năm nhé ạ!',
      quickReplies: ['Xem mẫu PINK SET', 'Xem mẫu YELLOW SET', 'Xem mẫu MARY SET', 'Xem mẫu FELIZ SET'],
    }
  }

  // 7. Hỏi Giá cả, bao nhiêu tiền một bộ
  if (
    norm.includes('gia bao nhieu') ||
    norm.includes('nhieu tien') ||
    norm.includes('bao nhieu tien') ||
    norm.includes('gia ca') ||
    norm.includes('bao nhieu mot bo')
  ) {
    return {
      reply:
        'Dạ QuanNguyenS niêm yết mức giá minh bạch cho 6 bộ sleepwear thiết kế như sau ạ:\n\n' +
        `• **Feliz (Sắc Đỏ)**: ${formatProductPrice('feliz-set')} · Cotton-Modal cao cấp.\n` +
        `• **Galaxia (Caro Navy)**: ${formatProductPrice('galaxia-set')} · Modal cao cấp.\n` +
        `• **BLANCA SET**: ${formatProductPrice('blanca-set')} · Sắc Trắng Tencel thượng hạng (Pre-order).\n` +
        `• **MARY SET (Xanh Matcha Sọc Hồng)**: ${formatProductPrice('mary-set')} · Lụa Satin cao cấp (Pre-order).\n` +
        `• **YELLOW SET (Vàng Bơ Hoa Nhí)**: ${formatProductPrice('yellow-set')} · Lụa Satin cao cấp (Pre-order).\n` +
        `• **PINK SET (Hồng Phấn Hoa Nhí)**: ${formatProductPrice('pink-set')} · Lụa Satin cao cấp (Pre-order).\n\n` +
        '🎁 **Ưu đãi áp dụng**:\n' +
        '• Giảm ngay **10% TRỰC TIẾP** trên tổng đơn khi thanh toán Chuyển khoản VietQR (Napas 24/7).\n' +
        '• **MIỄN PHÍ VẬN CHUYỂN** toàn quốc cho đơn từ 500.000đ ạ!',
      quickReplies: ['Tư vấn chọn size', 'Xem mẫu sleepwear', 'Gặp chủ shop'],
    }
  }

  // 8. Khách mua làm quà tặng / mua cho người yêu / vợ / mẹ / sếp
  if (
    norm.includes('mua tang') ||
    norm.includes('tang vo') ||
    norm.includes('tang me') ||
    norm.includes('tang ban gai') ||
    norm.includes('tang nguoi yeu') ||
    norm.includes('qua tang') ||
    norm.includes('sinh nhat') ||
    norm.includes('set doi')
  ) {
    return {
      reply:
        'Dạ anh/chị chọn sleepwear cao cấp làm quà tặng là một lựa chọn cực kỳ chu đáo và tinh tế!\n\n' +
        `• Nếu người nhận thích phong cách ngọt ngào, quyến rũ: mẫu **FELIZ SET** (Màu Đỏ, ${formatShortPrice('feliz-set')}) mang năng lượng ấm áp, rạng rỡ và may mắn.\n` +
        `• Nếu người nhận thích phong cách thanh lịch, trầm tĩnh: mẫu **GALAXIA SET** (Caro Navy, ${formatShortPrice('galaxia-set')}) cổ V rất tôn dáng và hiện đại.\n` +
        `• Nếu muốn món quà đẳng cấp nhất dành tặng người đặc biệt: mẫu **BLANCA SET** (Màu Trắng Tencel, ${formatShortPrice('blanca-set')}) phom dáng quý phái là lựa chọn hoàn hảo nhất.\n` +
        `• Nếu người nhận mê vẻ tươi trẻ, ngọt ngào pastel: mẫu **MARY SET** (Xanh Matcha Sọc Hồng, ${formatShortPrice('mary-set')} · Pre-order) cực kỳ tiểu thư và nịnh da.\n` +
        `• Nếu người nhận yêu nét dịu dàng, thơ mộng vintage: mẫu **YELLOW SET** (Vàng Bơ Hoa Nhí, ${formatShortPrice('yellow-set')} · Pre-order) sáng da và nữ tính nhẹ nhàng.\n` +
        `• Nếu người nhận thích sắc hồng tiểu thư, ngọt ngào nữ tính: mẫu **PINK SET** (Hồng Phấn Hoa Nhí, ${formatShortPrice('pink-set')} · Pre-order) điểm hoa nhí viền lé trắng cực kỳ tôn da.\n\n` +
        'Mỗi đơn hàng QuanNguyenS đều được đóng gói hộp quà trang nhã và hỗ trợ đồng kiểm khi nhận hàng ạ. Anh/chị cho em xin số đo hoặc chiều cao/cân nặng của người nhận để em gợi ý size chuẩn nhé!',
      quickReplies: ['Tư vấn size quà tặng', 'Chính sách đổi trả', 'Gặp chủ shop'],
    }
  }

  // 9. Hỏi chung về Ngũ Hành, màu sắc phong thủy
  if (
    norm.includes('ngu hanh') ||
    norm.includes('phong thuy') ||
    norm.includes('hop menh') ||
    norm.includes('menh hoa') ||
    norm.includes('menh thuy') ||
    norm.includes('menh tho') ||
    norm.includes('menh kim') ||
    norm.includes('menh moc')
  ) {
    return {
      reply:
        'Dạ các thiết kế của QuanNguyenS lấy cảm hứng thẩm mỹ màu sắc từ Ngũ Hành tự nhiên để mang lại cảm xúc an yên trọn vẹn:\n\n' +
        '• **Hỏa Sắc (FELIZ SET - Đỏ)**: Ấm áp, yêu đời, tiếp thêm sinh khí tích cực — rất tương sinh hòa hợp cho người mệnh Hỏa và Thổ.\n' +
        '• **Thủy Sắc (GALAXIA SET - Caro Navy)**: Tĩnh tại, sâu lắng, mang lại sự thư thái như mặt hồ phẳng lặng — tương hợp nuôi dưỡng cho người mệnh Thủy và Mộc.\n' +
        '• **Kim Sắc (BLANCA SET - Màu Trắng)**: Tinh khôi, thuần khiết, mang năng lượng thanh lọc và thịnh vượng — hòa hợp cho người mệnh Kim và Thủy.\n' +
        '• **Mộc Sắc (MARY SET - Xanh Matcha Sọc Hồng)**: Tươi mới, dịu ngọt và thư thái tựa chồi xuân — hòa hợp và tương sinh cho người mệnh Mộc và Hỏa.\n' +
        '• **Thổ Sắc (YELLOW SET - Vàng Bơ Hoa Nhí)**: Ấm áp, dịu dàng và bình yên như ánh nắng mai — hòa hợp và tương sinh cho người mệnh Thổ và Kim.\n' +
        '• **Hỏa Sắc (PINK SET - Hồng Phấn Hoa Nhí)**: Ngọt ngào, dịu êm và nữ tính rạng rỡ — hòa hợp và tương sinh cho người mệnh Hỏa và Thổ.\n\n' +
        'Lưu ý là Ngũ Hành ở đây là gợi cảm hứng thẩm mỹ tinh tế cho không gian nghỉ ngơi của anh/chị ạ! Anh/chị đang có cảm tình với tone màu nào nhất ạ?',
      quickReplies: ['Tone Hồng Phấn (Hỏa)', 'Tone Vàng Bơ (Thổ)', 'Tone Matcha (Mộc)', 'Tone Navy (Thủy)'],
    }
  }

  // 9.5. Khách hỏi đồ nam hay nữ / nam mặc được không / pijama nam / đồ đôi
  if (
    norm.includes('nam mac duoc khong') ||
    norm.includes('do nam hay nu') ||
    norm.includes('do nam') ||
    norm.includes('pijama nam') ||
    norm.includes('sleepwear nam') ||
    norm.includes('cho nam') ||
    norm.includes('unisex')
  ) {
    return {
      reply:
        'Dạ toàn bộ thiết kế của QuanNguyenS mang phom dáng suông phóng khoáng (straight-leg & relaxed fit) theo chuẩn phong cách châu Âu, nên cả nam và nữ đều mặc rất sang và thoải mái ạ!\n\n' +
        '• Đặc biệt mẫu **GALAXIA SET (Caro Navy)** có Size S và Size M (ngực áo 127,0–135,0 cm · max eo ≈108,0–116,0 cm) và **FELIZ SET (Đỏ)** cũng có Size S và Size M (ngực áo 110,0–118,0 cm · max eo 103,7 cm) được nhiều khách hàng nam ưa chuộng.\n' +
        '• Rất nhiều khách hàng cũng chọn làm set sleepwear đôi (couple) cho cả hai vợ chồng/bạn gái bạn trai.\n\n' +
        'Anh/chị cho em xin chiều cao và cân nặng để em tư vấn size chuẩn nhất nhé!',
      quickReplies: ['Mẫu GALAXIA SET (Navy)', 'Tư vấn chọn size', 'Ưu đãi & Freeship'],
      product: {
        name: 'GALAXIA SET',
        subtitle: 'Sleepwear Cổ V Lịch Lãm · Caro Navy',
        price: getProductBySlugOrId('galaxia-set')?.price ?? 498000,
        originalPrice: getProductBySlugOrId('galaxia-set')?.originalPrice ?? null,
        slug: 'galaxia-set',
        preOrder: false,
        image: '/images/classic-set-navy-main.jpg',
      },
    }
  }

  // 10. Tìm kiếm theo Knowledge Base nếu câu hỏi chuyên sâu khác
  const relevant = retrieveKnowledge(message, 1)
  if (relevant.length > 0 && relevant[0].score >= 1) {
    const chunk = relevant[0]
    return {
      reply: `Dạ em xin chia sẻ thông tin chi tiết về ${chunk.title} tại QuanNguyenS ạ:\n\n${chunk.text}\n\nAnh/chị cần em hỗ trợ thêm thông tin nào về sản phẩm hay chọn size nữa không ạ?`,
      quickReplies: ['Tư vấn chọn size', 'Xem các mẫu khác', 'Phí ship & Ưu đãi'],
    }
  }

  // Fallback thân thiện, luôn hỗ trợ khách nhiệt tình
  return {
    reply:
      'Dạ em là Trợ lý tư vấn của QuanNguyenS. Em rất vui được hỗ trợ anh/chị chọn size vừa vặn theo chiều cao/cân nặng, tư vấn chất liệu 6 bộ sleepwear (FELIZ SET Sắc Đỏ, GALAXIA SET Caro Navy, BLANCA SET Sắc Trắng, MARY SET Xanh Matcha Sọc Hồng, YELLOW SET Vàng Bơ Hoa Nhí, PINK SET Hồng Phấn Hoa Nhí) hoặc các ưu đãi tốt nhất hôm nay ạ.\n\nAnh/chị đang quan tâm đến bộ sleepwear cho dịp nào để em tư vấn nhé ạ?',
    quickReplies: ['Xem 6 mẫu Sleepwear', 'Tư vấn chọn size', 'Ưu đãi & Freeship', 'Gặp chủ shop'],
  }
}
