/**
 * ==============================================================================
 * HỆ THỐNG ĐỊNH VỊ BẢN ĐỒ & TÍNH KHOẢNG CÁCH TỰ ĐỘNG BẰNG MULTI-AGENT AI
 * QuanNguyenS Ecommerce System — 100% Zero-Cost (Thay thế Google Maps API)
 * ==============================================================================
 * Kiến trúc Multi-Agent phối hợp 4 Agent chuyên môn:
 * 1. AddressIntelligenceAgent : Chuyên gia NLP chuẩn hóa ngôn ngữ địa chính Việt Nam
 * 2. SpatialGeocodingAgent    : Chuyên gia tọa độ địa lý WGS84 & Landmark tri thức mở
 * 3. RoadRoutingAgent         : Chuyên gia mô hình mạng lưới đường bộ & uốn lượn thực tế
 * 4. ShippingPolicyAgent      : Chuyên gia kiểm soát chính sách bán kính 30km Ship COD
 * ==============================================================================
 */

// ── Tọa độ kho hàng trung tâm của QuanNguyenS ────────────────────────────────
export const SHOP_ORIGIN = {
  name: 'Kho Hai Bà Trưng, Hà Nội',
  address: 'Hai Bà Trưng, Hà Nội',
  lat: 20.998436,
  lng: 105.868725,
  maxCodRadiusKm: 30.0,
}

// ─────────────────────────────────────────────────────────────────────────────
// CƠ SỞ TRI THỨC TỌA ĐỘ ĐỊA CHÍNH (KNOWLEDGE BASE CHO SPATIAL AGENT)
// ─────────────────────────────────────────────────────────────────────────────

// 1. Tọa độ & khoảng cách đường bộ 30 quận/huyện Hà Nội so với kho Hai Bà Trưng, Hà Nội
export const HANOI_DISTRICTS_MAP = {
  // Nội thành (<= 15km)
  'hai bà trưng': { dist: 2.5, lat: 21.0069, lng: 105.8524, factor: 1.22 },
  'hoàng mai':     { dist: 4.0, lat: 20.9765, lng: 105.8562, factor: 1.25 },
  'hoàn kiếm':     { dist: 4.5, lat: 21.0285, lng: 105.8542, factor: 1.24 },
  'đống đa':       { dist: 5.5, lat: 21.0181, lng: 105.8288, factor: 1.25 },
  'long biên':     { dist: 6.5, lat: 21.0368, lng: 105.8926, factor: 1.18 }, // Qua cầu Vĩnh Tuy ngay chân kho
  'ba đình':       { dist: 7.5, lat: 21.0341, lng: 105.8242, factor: 1.25 },
  'thanh xuân':    { dist: 7.5, lat: 20.9937, lng: 105.8116, factor: 1.25 },
  'tây hồ':        { dist: 9.5, lat: 21.0682, lng: 105.8248, factor: 1.26 },
  'cầu giấy':      { dist: 10.5, lat: 21.0362, lng: 105.7906, factor: 1.26 },
  'thanh trì':     { dist: 9.0, lat: 20.9421, lng: 105.8456, factor: 1.25 },
  'gia lâm':       { dist: 9.5, lat: 21.0195, lng: 105.9388, factor: 1.20 },
  'hà đông':       { dist: 14.5, lat: 20.9632, lng: 105.7654, factor: 1.28 },
  'nam từ liêm':   { dist: 14.0, lat: 21.0163, lng: 105.7538, factor: 1.28 },
  'bắc từ liêm':   { dist: 15.5, lat: 21.0664, lng: 105.7547, factor: 1.28 },

  // Ngoại thành cận đô (18km - 28km <= 30km)
  'hoài đức':      { dist: 21.0, lat: 21.0245, lng: 105.6985, factor: 1.30 },
  'đông anh':      { dist: 20.0, lat: 21.1378, lng: 105.8456, factor: 1.30 },
  'đan phượng':    { dist: 24.5, lat: 21.0968, lng: 105.6685, factor: 1.30 },
  'thường tín':    { dist: 21.5, lat: 20.8654, lng: 105.8642, factor: 1.28 },
  'thanh oai':     { dist: 23.0, lat: 20.8845, lng: 105.7765, factor: 1.30 },

  // Huyện giáp ranh 28km - 33km (Cần AI soi xét theo xã)
  'quốc oai':      { dist: 31.5, lat: 20.9854, lng: 105.6321, factor: 1.30 },
  'chương mỹ':     { dist: 31.0, lat: 20.8845, lng: 105.6985, factor: 1.30 },
  'mê linh':       { dist: 32.5, lat: 21.1765, lng: 105.7185, factor: 1.32 },
  'sóc sơn':       { dist: 36.5, lat: 21.2645, lng: 105.8465, factor: 1.32 },
  'thạch thất':    { dist: 35.0, lat: 21.0125, lng: 105.5465, factor: 1.32 },
  'phúc thọ':      { dist: 38.0, lat: 21.1125, lng: 105.5465, factor: 1.32 },

  // Huyện ngoại thành xa (> 35km: VƯỢT QUÁ BÁN KÍNH 30KM)
  'phú xuyên':     { dist: 38.5, lat: 20.7325, lng: 105.8965, factor: 1.30 },
  'sơn tây':       { dist: 48.0, lat: 21.1345, lng: 105.5025, factor: 1.32 },
  'thị xã sơn tây':{ dist: 48.0, lat: 21.1345, lng: 105.5025, factor: 1.32 },
  'ứng hòa':       { dist: 46.0, lat: 20.7525, lng: 105.7925, factor: 1.32 },
  'mỹ đức':        { dist: 55.0, lat: 20.6525, lng: 105.7525, factor: 1.35 },
  'ba vì':         { dist: 65.0, lat: 21.1825, lng: 105.3525, factor: 1.35 },
}

// 2. Các khu đô thị, toà nhà lớn và địa danh trọng điểm (Landmarks)
export const LANDMARKS_MAP = {
  'amber riverside':     { dist: 0.1, lat: 20.998436, lng: 105.868725, allowed: true },
  'times city':          { dist: 0.8, lat: 20.9950, lng: 105.8670, allowed: true },
  'park hill':           { dist: 1.0, lat: 20.9930, lng: 105.8665, allowed: true },
  'hòa bình green':      { dist: 0.6, lat: 20.9995, lng: 105.8640, allowed: true },
  'imperia sky garden':  { dist: 0.7, lat: 20.9970, lng: 105.8620, allowed: true },
  'ecopark':             { dist: 13.5, lat: 20.9630, lng: 105.9320, allowed: true },
  'ocean park':          { dist: 12.0, lat: 20.9880, lng: 105.9530, allowed: true },
  'vinhomes ocean park': { dist: 12.0, lat: 20.9880, lng: 105.9530, allowed: true },
  'ocean park 2':        { dist: 19.5, lat: 20.9450, lng: 106.0120, allowed: true },
  'ocean park 3':        { dist: 22.0, lat: 20.9480, lng: 106.0350, allowed: true },
  'vinhomes riverside':  { dist: 7.5, lat: 21.0450, lng: 105.9050, allowed: true },
  'vinhomes smart city': { dist: 14.5, lat: 21.0020, lng: 105.7480, allowed: true },
  'linh đàm':            { dist: 6.5, lat: 20.9650, lng: 105.8280, allowed: true },
  'gamuda':              { dist: 4.5, lat: 20.9680, lng: 105.8750, allowed: true },
  'ngoại giao đoàn':     { dist: 12.5, lat: 21.0620, lng: 105.7980, allowed: true },
  'ciputra':             { dist: 13.5, lat: 21.0780, lng: 105.7950, allowed: true },
  'royal city':          { dist: 6.8, lat: 21.0030, lng: 105.8160, allowed: true },
  'keangnam':            { dist: 11.0, lat: 21.0170, lng: 105.7840, allowed: true },
  'lotte liễu giai':     { dist: 8.2, lat: 21.0330, lng: 105.8120, allowed: true },
  'hồ gươm':             { dist: 4.5, lat: 21.0285, lng: 105.8542, allowed: true },
  'phố cổ':              { dist: 4.8, lat: 21.0350, lng: 105.8510, allowed: true },
  'bách khoa':           { dist: 2.8, lat: 21.0040, lng: 105.8430, allowed: true },
  'nội bài':             { dist: 33.5, lat: 21.2210, lng: 105.8070, allowed: false },
}

// 3. Các huyện giáp ranh Hưng Yên & Bắc Ninh
export const NEARBY_PROVINCES_MAP = {
  // Hưng Yên
  'văn giang':  { dist: 13.5, lat: 20.9325, lng: 105.9525, allowed: true },
  'văn lâm':    { dist: 19.5, lat: 20.9765, lng: 106.0125, allowed: true },
  'như quỳnh':  { dist: 16.5, lat: 20.9850, lng: 105.9850, allowed: true },
  'yên mỹ':     { dist: 28.5, lat: 20.8925, lng: 106.0125, allowed: true },
  'khoái châu': { dist: 33.0, lat: 20.8225, lng: 105.9825, allowed: false },
  // Bắc Ninh
  'từ sơn':     { dist: 21.5, lat: 21.1165, lng: 105.9625, allowed: true },
  'tiên du':    { dist: 29.0, lat: 21.1325, lng: 106.0325, allowed: true },
  'yên phong':  { dist: 32.0, lat: 21.2025, lng: 105.9825, allowed: false },
  'thuận thành':{ dist: 28.5, lat: 21.0425, lng: 106.0825, allowed: true },
  'tp bắc ninh':{ dist: 35.0, lat: 21.1825, lng: 106.0725, allowed: false },
}

// 3b. Địa chỉ Hà Nội 2 cấp (bỏ trống Quận/Huyện): đối chiếu theo Phường/Xã để chặn lách luật COD 30km
// Chỉ đối chiếu với trường Phường/Xã (không dùng địa chỉ chi tiết để tránh trùng tên đường như "Trần Hưng Đạo")
const HANOI_FAR_SUBURBAN_TERMS = [
  'ba vì', 'quảng oai', 'vật lại', 'cổ đô', 'cẩm đà', 'suối hai', 'bất bạt', 'yên bài', 'minh châu', 'tây đằng',
  'minh quang', 'tản lĩnh', 'vân hòa', 'sơn tây', 'tùng thiện', 'đoài phương', 'đường lâm', 'trung hưng',
  'phúc thọ', 'phúc lộc', 'hát môn', 'thạch thất', 'liên quan', 'hòa lạc', 'yên xuân', 'tây phương', 'hạ bằng',
  'quốc oai', 'kiều phú', 'phú cát', 'hưng đạo', 'chương mỹ', 'chúc sơn', 'xuân mai', 'miếu môn', 'phú nghĩa',
  'quảng bị', 'trần phú', 'hòa phú', 'ứng hòa', 'vân đình', 'ứng thiên', 'hòa xá', 'mỹ đức', 'hương sơn',
  'phúc sơn', 'hồng sơn', 'mỹ lâm', 'đại nghĩa', 'phú xuyên', 'phượng dực', 'chuyên mỹ', 'đại xuyên', 'sóc sơn',
  'nội bài', 'trung giã', 'kim anh', 'đa phúc', 'minh phú', 'mê linh', 'quang minh', 'yên lãng', 'tiến thắng',
  'chi đông',
]
const HANOI_NEAR_SUBURBAN_TERMS = [
  'gia lâm', 'bát tràng', 'phù đổng', 'thuận an', 'kiêu kỵ', 'đa tốn', 'dương xá', 'cổ bi', 'ninh hiệp',
  'đông anh', 'thiên lộc', 'vĩnh thanh', 'phúc thịnh', 'thư lâm', 'hải bối', 'vĩnh ngọc', 'cổ loa', 'xuân canh',
  'đông hội', 'thanh trì', 'đại thanh', 'ngọc hồi', 'nam phù', 'tân triều', 'tứ hiệp', 'ngũ hiệp', 'vĩnh quỳnh',
  'tả thanh oai', 'thường tín', 'thượng phúc', 'chương dương', 'hồng vân', 'nhị khê', 'duyên thái', 'văn bình',
  'thanh oai', 'bình minh', 'tam hưng', 'dân hòa', 'cự khê', 'bích hòa', 'hoài đức', 'dương hòa', 'sơn đồng',
  'an khánh', 'an thượng', 'vân côn', 'la phù', 'di trạch', 'vân canh', 'đan phượng', 'ô diên', 'liên minh',
  'thị trấn phùng', 'tân lập', 'tân hội',
]
const HANOI_INNER_WARD_TERMS = [
  'vĩnh tuy', 'minh khai', 'bạch mai', 'phố huế', 'trương định', 'tương mai', 'định công', 'đại kim', 'giáp bát',
  'yên sở', 'lĩnh nam', 'cửa nam', 'tràng tiền', 'hàng bạc', 'hàng bông', 'hàng đào', 'cát linh', 'văn miếu',
  'láng', 'ô chợ dừa', 'kim liên', 'phương mai', 'khâm thiên', 'trung liệt', 'láng hạ', 'ngọc hà', 'giảng võ',
  'đội cấn', 'liễu giai', 'thành công', 'kim mã', 'phú thượng', 'nhật tân', 'quảng an', 'xuân la', 'yên phụ',
  'bưởi', 'thụy khuê', 'hồng hà', 'bồ đề', 'việt hưng', 'phúc lợi', 'ngọc thụy', 'sài đồng', 'thạch bàn',
  'dịch vọng', 'nghĩa đô', 'nghĩa tân', 'mai dịch', 'quan hoa', 'yên hòa', 'trung hòa', 'khương đình',
  'phương liệt', 'nhân chính', 'thượng đình', 'khương trung', 'dương nội', 'yên nghĩa', 'phú lương', 'kiến hưng',
  'văn quán', 'mộ lao', 'phúc la', 'hà cầu', 'quang trung', 'la khê', 'vạn phúc', 'tây tựu', 'phú diễn',
  'xuân đỉnh', 'đông ngạc', 'thượng cát', 'cổ nhuế', 'mỹ đình', 'tây mỗ', 'đại mỗ', 'xuân phương', 'cầu diễn',
  'mễ trì', 'trung văn',
]

function wardMatchesAny(ward, terms) {
  return terms.some((t) => includesTermOrAscii(ward, t))
}

/**
 * Hà Nội, Quận/Huyện bỏ trống (địa chỉ 2 cấp): quyết định theo Phường/Xã, fail-closed nếu không xác thực được.
 * @returns {{distanceKm:number, matchedName:string, precision:string, confidence:number}}
 */
function resolveHanoiBlankDistrict(raw) {
  const ward = String(raw.ward || '')
  const address = String(raw.address || '')
  if (!ward && !address) {
    return {
      precision: 'CITY_CENTER_FALLBACK',
      distanceKm: 5.5,
      confidence: 0.8,
      matchedName: 'Trung tâm Hà Nội',
      lat: 21.0285,
      lng: 105.8542,
    }
  }
  if (wardMatchesAny(ward, HANOI_FAR_SUBURBAN_TERMS)) {
    return { precision: 'WARD_LEVEL_FAR', distanceKm: 42.0, confidence: 0.85, matchedName: 'Xã/huyện ngoại thành xa (>30km)', lat: null, lng: null, isFarProvince: true }
  }
  if (wardMatchesAny(ward, HANOI_NEAR_SUBURBAN_TERMS)) {
    return { precision: 'WARD_LEVEL_NEAR', distanceKm: 18.5, confidence: 0.8, matchedName: 'Vùng ven đô (<30km)', lat: null, lng: null }
  }
  if (/(^|\s)(xã|thị trấn)\s/.test(ward)) {
    return { precision: 'UNVERIFIED_RURAL_FALLBACK', distanceKm: 35.0, confidence: 0.5, matchedName: 'Xã chưa xác thực cự ly', lat: null, lng: null, isFarProvince: true }
  }
  if (/^phường\s/.test(ward) || wardMatchesAny(ward, HANOI_INNER_WARD_TERMS)) {
    return { precision: 'WARD_LEVEL_INNER', distanceKm: 8.5, confidence: 0.8, matchedName: 'Phường nội thành Hà Nội', lat: null, lng: null }
  }
  return { precision: 'UNVERIFIED_WARD_FALLBACK', distanceKm: 35.0, confidence: 0.5, matchedName: 'Phường/Xã chưa xác thực cự ly', lat: null, lng: null, isFarProvince: true }
}

// 4. Các tỉnh thành xa toàn quốc (Cự ly đường bộ ước tính từ Hà Nội)
export const PROVINCES_LONG_DISTANCE_MAP = {
  'hồ chí minh': 1680,
  'sài gòn': 1680,
  'tphcm': 1680,
  'bình dương': 1650,
  'đồng nai': 1660,
  'bà rịa - vũng tàu': 1720,
  'vũng tàu': 1720,
  'long an': 1710,
  'tiền giang': 1750,
  'cần thơ': 1850,
  'an giang': 1920,
  'kiên giang': 1980,
  'cà mau': 2050,
  'đà nẵng': 750,
  'thừa thiên huế': 650,
  'huế': 650,
  'quảng nam': 820,
  'quảng ngãi': 900,
  'bình định': 1050,
  'quy nhơn': 1050,
  'phú yên': 1160,
  'khánh hòa': 1280,
  'nha trang': 1280,
  'ninh thuận': 1380,
  'bình thuận': 1500,
  'phan thiết': 1500,
  'lâm đồng': 1420,
  'đà lạt': 1420,
  'đắk lắk': 1300,
  'gia lai': 1100,
  'thanh hóa': 155,
  'nghệ an': 290,
  'vinh': 290,
  'hà tĩnh': 340,
  'quảng bình': 490,
  'quảng trị': 580,
  'hải phòng': 110,
  'hải dương': 60,
  'hưng yên': 55,
  'thái bình': 100,
  'nam định': 85,
  'ninh bình': 95,
  'hà nam': 60,
  'vĩnh phúc': 65,
  'phú thọ': 90,
  'thái nguyên': 80,
  'bắc giang': 65,
  'quảng ninh': 150,
  'hạ long': 150,
  'lạng sơn': 155,
  'hòa bình': 80,
  'yên bái': 160,
  'tuyên quang': 135,
  'lào cai': 290,
  'sapa': 315,
  'sơn la': 280,
  'điện biên': 450,
  'lai châu': 400,
  'hà giang': 300,
  'cao bằng': 270,
  'bắc kạn': 165,
}

// ─────────────────────────────────────────────────────────────────────────────
// TOÁN HỌC KHÔNG GIAN: HAVERSINE & ROAD CURVATURE
// ─────────────────────────────────────────────────────────────────────────────

export function calculateHaversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371 // Bán kính Trái Đất (km)
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

export function stripVietnameseTones(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. AGENT: AddressIntelligenceAgent
// ─────────────────────────────────────────────────────────────────────────────
class AddressIntelligenceAgent {
  normalizeText(str) {
    if (!str) return ''
    return String(str)
      .toLowerCase()
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  parse(input = {}) {
    const address = this.normalizeText(input.address)
    const ward = this.normalizeText(input.ward)
    const district = this.normalizeText(input.district)
    const city = this.normalizeText(input.city)

    const rawCombined = `${address} ${ward} ${district} ${city}`.replace(/\s+/g, ' ').trim()
    const cleanCombined = rawCombined
      .replace(/thành phố|tỉnh|quận|huyện|thị xã|phường|xã|thị trấn|đường|phố|số nhà|ngõ|ngách/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const asciiCombined = stripVietnameseTones(rawCombined)

    // Bóc tách Landmark (hỗ trợ cả có dấu và không dấu)
    let detectedLandmark = null
    for (const [landmarkKey, data] of Object.entries(LANDMARKS_MAP)) {
      const asciiKey = stripVietnameseTones(landmarkKey)
      if (rawCombined.includes(landmarkKey) || (asciiKey.length >= 5 && asciiCombined.includes(asciiKey))) {
        detectedLandmark = { name: landmarkKey, ...data }
        break
      }
    }

    return {
      raw: { address, ward, district, city },
      combined: rawCombined,
      cleanCombined,
      asciiCombined,
      landmark: detectedLandmark,
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. AGENT: SpatialGeocodingAgent
// ─────────────────────────────────────────────────────────────────────────────
function hasTermBoundary(text, term) {
  if (!text || !term) return false
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?:^|[\\s,.;:/\\-()])${escaped}(?=$|[\\s,.;:/\\-()])`, 'i')
  if (re.test(text)) return true

  // H4: Hỗ trợ địa danh tiếng Việt viết không dấu (đa từ hoặc >= 5 ký tự để tránh trùng từ đơn ngắn)
  const asciiTerm = stripVietnameseTones(term)
  if (asciiTerm.includes(' ') || asciiTerm.length >= 5) {
    const asciiText = stripVietnameseTones(text)
    const escapedAscii = asciiTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const reAscii = new RegExp(`(?:^|[\\s,.;:/\\-()])${escapedAscii}(?=$|[\\s,.;:/\\-()])`, 'i')
    return reAscii.test(asciiText)
  }
  return false
}

function includesTermOrAscii(text, term) {
  if (!text || !term) return false
  if (text.includes(term)) return true
  const asciiTerm = stripVietnameseTones(term)
  if (asciiTerm.includes(' ') || asciiTerm.length >= 5) {
    return stripVietnameseTones(text).includes(asciiTerm)
  }
  return false
}

function isExplicitFarProvinceCity(rawCity) {
  if (!rawCity) return false
  return Object.keys(PROVINCES_LONG_DISTANCE_MAP).some((provinceName) => {
    if (provinceName === 'hưng yên' || provinceName === 'bắc ninh') return false
    if (provinceName === 'huế') return hasTermBoundary(rawCity, 'huế') || includesTermOrAscii(rawCity, 'thừa thiên huế')
    return hasTermBoundary(rawCity, provinceName) || includesTermOrAscii(rawCity, provinceName)
  })
}

class SpatialGeocodingAgent {
  resolveCoordinates(parsedAddress) {
    const { combined, cleanCombined, landmark, raw } = parsedAddress
    const isExplicitHanoi =
      raw.city.includes('hà nội') ||
      raw.city.includes('ha noi') ||
      raw.city === 'hn' ||
      combined.includes('hà nội') ||
      combined.includes('ha noi')
    const farCityDeclared = isExplicitFarProvinceCity(raw.city)

    // 1. Nếu nhận diện được Landmark nổi tiếng -> Độ chính xác cao nhất (Micro-Level)
    if (landmark) {
      return {
        precision: 'LANDMARK_LEVEL',
        lat: landmark.lat,
        lng: landmark.lng,
        directDistanceKm: landmark.dist,
        confidence: 0.99,
        matchedName: landmark.name,
      }
    }

    // 2. Ưu tiên kiểm tra các huyện giáp ranh Hưng Yên & Bắc Ninh TRƯỚC tỉnh xa
    // (để "Văn Giang, Hưng Yên" không bị nuốt thành "Hưng Yên ~55km")
    if (!farCityDeclared) {
      for (const [communeName, data] of Object.entries(NEARBY_PROVINCES_MAP)) {
        if (
          hasTermBoundary(raw.district, communeName) ||
          hasTermBoundary(combined, communeName) ||
          hasTermBoundary(cleanCombined, communeName) ||
          includesTermOrAscii(combined, communeName) ||
          includesTermOrAscii(cleanCombined, communeName)
        ) {
          return {
            precision: 'COMMUNE_BORDER_LEVEL',
            lat: data.lat,
            lng: data.lng,
            directDistanceKm: data.dist,
            confidence: 0.93,
            matchedName: communeName,
          }
        }
      }
    }

    // 3. Kiểm tra 30 quận/huyện Hà Nội trước để tên đường tại HN (VD: Phố Huế, Hòa Bình...) không khớp nhầm tỉnh xa
    if (isExplicitHanoi || !farCityDeclared) {
      for (const [districtName, data] of Object.entries(HANOI_DISTRICTS_MAP)) {
        if (
          includesTermOrAscii(raw.district, districtName) ||
          hasTermBoundary(combined, districtName) ||
          hasTermBoundary(cleanCombined, districtName)
        ) {
          let finalDist = data.dist
          // Tinh chỉnh với các xã vùng sâu của Quốc Oai / Chương Mỹ
          if (
            (districtName === 'quốc oai' || districtName === 'chương mỹ') &&
            (includesTermOrAscii(raw.ward, 'xuân mai') ||
              includesTermOrAscii(combined, 'xuân mai') ||
              includesTermOrAscii(combined, 'miếu môn'))
          ) {
            finalDist = 34.0
          }

          return {
            precision: 'DISTRICT_LEVEL',
            lat: data.lat,
            lng: data.lng,
            directDistanceKm: finalDist,
            confidence: 0.92,
            matchedName: districtName,
            factor: data.factor || 1.25,
          }
        }
      }
    }

    // 4. Kiểm tra các tỉnh thành xa (> 30km chắc chắn), tránh khớp nhầm "Phố Huế" tại Hà Nội
    for (const [provinceName, approxDist] of Object.entries(PROVINCES_LONG_DISTANCE_MAP)) {
      if (provinceName === 'huế') {
        const isTrueHue =
          hasTermBoundary(raw.city, 'huế') ||
          includesTermOrAscii(raw.city, 'thừa thiên huế') ||
          (!isExplicitHanoi && !combined.includes('phố huế') && !cleanCombined.includes('pho hue') && hasTermBoundary(combined, 'huế'))
        if (isTrueHue) {
          return {
            precision: 'PROVINCE_LEVEL_FAR',
            lat: null,
            lng: null,
            directDistanceKm: approxDist,
            confidence: 0.95,
            matchedName: provinceName,
            isFarProvince: true,
          }
        }
        continue
      }

      const cityMatched = hasTermBoundary(raw.city, provinceName) || includesTermOrAscii(raw.city, provinceName)
      const combinedMatched = !isExplicitHanoi && hasTermBoundary(combined, provinceName)
      if (cityMatched || combinedMatched) {
        return {
          precision: 'PROVINCE_LEVEL_FAR',
          lat: null,
          lng: null,
          directDistanceKm: approxDist,
          confidence: 0.95,
          matchedName: provinceName,
          isFarProvince: true,
        }
      }
    }

    // 5. Fallback nếu có chữ "Hà Nội":
    // H4: Nếu người dùng nhập một district lạ không khớp bất kỳ quận/huyện/landmark nào của Hà Nội,
    // fail-closed (>30km) để tránh lách luật COD 30km bằng tên huyện viết sai.
    if (isExplicitHanoi) {
      const cleanDistrict = raw.district
        .replace(/quận|huyện|thị xã|thành phố|hà nội|ha noi/g, '')
        .trim()
      if (cleanDistrict.length > 0) {
        return {
          precision: 'UNVERIFIED_DISTRICT_FALLBACK',
          lat: null,
          lng: null,
          directDistanceKm: 35.0,
          confidence: 0.50,
          matchedName: 'Khu vực ngoại thành chưa xác thực cự ly (<30km)',
          isFarProvince: true,
        }
      }
      const blank = resolveHanoiBlankDistrict(raw)
      return {
        precision: blank.precision,
        lat: blank.lat,
        lng: blank.lng,
        directDistanceKm: blank.distanceKm,
        confidence: blank.confidence,
        matchedName: blank.matchedName,
        ...(blank.isFarProvince ? { isFarProvince: true } : {}),
      }
    }

    // 6. Mặc định ngoại tỉnh xa
    return {
      precision: 'UNKNOWN_PROVINCE_DEFAULT',
      lat: null,
      lng: null,
      directDistanceKm: 120.0,
      confidence: 0.70,
      matchedName: 'Ngoại tỉnh xa',
      isFarProvince: true,
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. AGENT: RoadRoutingAgent
// ─────────────────────────────────────────────────────────────────────────────
class RoadRoutingAgent {
  computeRoadDistance(spatialResult) {
    // Nếu Spatial Agent đã có cự ly chuẩn mực đường bộ thực nghiệm
    if (spatialResult.directDistanceKm !== undefined && spatialResult.directDistanceKm !== null) {
      const roadKm = Math.round(spatialResult.directDistanceKm * 10) / 10
      return {
        roadDistanceKm: roadKm,
        routingModel: 'vietnam_calibrated_road_matrix',
        estimatedMinutes: Math.round(roadKm * 2.2 + 10), // Ước lượng thời gian di chuyển
      }
    }

    // Nếu có tọa độ nhưng chưa có directDistanceKm
    if (spatialResult.lat && spatialResult.lng) {
      const straightLineKm = calculateHaversineKm(
        SHOP_ORIGIN.lat,
        SHOP_ORIGIN.lng,
        spatialResult.lat,
        spatialResult.lng
      )
      const factor = spatialResult.factor || 1.28
      const roadKm = Math.round(straightLineKm * factor * 10) / 10
      return {
        roadDistanceKm: roadKm,
        straightLineKm: Math.round(straightLineKm * 10) / 10,
        routingModel: 'haversine_curvature_synthesis',
        curvatureFactor: factor,
        estimatedMinutes: Math.round(roadKm * 2.2 + 10),
      }
    }

    return {
      roadDistanceKm: 100.0,
      routingModel: 'interprovincial_default',
      estimatedMinutes: 180,
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. AGENT: ShippingPolicyAgent
// ─────────────────────────────────────────────────────────────────────────────
class ShippingPolicyAgent {
  arbitrate(roadResult, parsedAddress, spatialResult) {
    const distanceKm = roadResult.roadDistanceKm
    const isCodAllowed = distanceKm <= SHOP_ORIGIN.maxCodRadiusKm
    const destination = [
      parsedAddress.raw.address,
      parsedAddress.raw.ward,
      parsedAddress.raw.district,
      parsedAddress.raw.city,
    ]
      .filter(Boolean)
      .join(', ')

    let message = ''
    let recommendedAction = ''
    let estimatedDelivery = ''

    if (isCodAllowed) {
      estimatedDelivery = distanceKm <= 10 ? 'Trong ngày hoặc 24 giờ' : '1 - 2 ngày làm việc'
      message = `Khoảng cách ~${distanceKm}km từ kho Hai Bà Trưng, Hà Nội — Nằm trong bán kính 30km, đủ điều kiện giao hàng Ship COD.`
      recommendedAction = 'ALLOW_COD'
    } else {
      estimatedDelivery = distanceKm <= 150 ? '1 - 2 ngày (Viettel Post)' : '2 - 4 ngày (Viettel Post Toàn Quốc)'
      message = `Khoảng cách ~${distanceKm}km vượt quá bán kính 30km hỗ trợ Ship COD từ kho Hai Bà Trưng, Hà Nội. Đơn hàng sẽ được chuyển phát nhanh Viettel Post. Quý khách vui lòng chọn chuyển khoản VietQR Napas 24/7 để nhận ưu đãi giảm ngay 10% và miễn phí vận chuyển.`
      recommendedAction = 'REQUIRE_VIETQR_NAPAS'
    }

    return {
      success: true,
      provider: 'ai_multi_agent_geo_engine',
      cost: '0 VND (Miễn phí vĩnh viễn, không dùng Google Maps API)',
      origin: SHOP_ORIGIN.address,
      destination,
      distanceKm,
      isCodAllowed,
      maxCodRadiusKm: SHOP_ORIGIN.maxCodRadiusKm,
      estimatedDelivery,
      recommendedAction,
      message,
      aiDiagnostic: {
        engine: 'QNS_AI_MULTI_AGENT_GEOLOCATION_V1',
        agents: [
          'AddressIntelligenceAgent',
          'SpatialGeocodingAgent',
          'RoadRoutingAgent',
          'ShippingPolicyAgent',
        ],
        precision: spatialResult.precision,
        matchedLocation: spatialResult.matchedName,
        confidence: spatialResult.confidence,
        routingModel: roadResult.routingModel,
        estimatedMinutes: roadResult.estimatedMinutes,
        timestamp: new Date().toISOString(),
      },
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ORCHESTRATOR: Phối hợp quy trình 4 AI Agent
// ─────────────────────────────────────────────────────────────────────────────
const addressAgent = new AddressIntelligenceAgent()
const spatialAgent = new SpatialGeocodingAgent()
const routingAgent = new RoadRoutingAgent()
const policyAgent = new ShippingPolicyAgent()

/**
 * Tự động phân tích địa chỉ và tính khoảng cách giao hàng bằng đội ngũ AI Agent
 * @param {Object} params { address, ward, district, city }
 * @returns {Promise<Object>}
 */
export async function calculateShippingDistanceAI({
  address = '',
  ward = '',
  district = '',
  city = 'Hà Nội',
}) {
  // BƯỚC 1: AddressIntelligenceAgent phân tích ngữ nghĩa
  const parsed = addressAgent.parse({ address, ward, district, city })

  // BƯỚC 2: SpatialGeocodingAgent xác định tọa độ & định vị không gian
  const spatial = spatialAgent.resolveCoordinates(parsed)

  // BƯỚC 3: RoadRoutingAgent mô phỏng cự ly mạng lưới đường bộ
  const routing = routingAgent.computeRoadDistance(spatial)

  // BƯỚC 4: ShippingPolicyAgent trọng tài chính sách COD & khuyến mãi
  const decision = policyAgent.arbitrate(routing, parsed, spatial)

  return decision
}
