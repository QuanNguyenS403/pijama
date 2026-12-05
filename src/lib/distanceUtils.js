// src/lib/distanceUtils.js
// Bộ công cụ tính toán khoảng cách và nhận diện điều kiện Ship COD (Bán kính 30km từ kho Hai Bà Trưng, Hà Nội)

export const SHOP_ORIGIN = {
  name: 'Kho Hai Bà Trưng, Hà Nội',
  address: 'Hai Bà Trưng, Hà Nội',
  lat: 20.998436,
  lng: 105.868725,
  maxCodRadiusKm: 30,
}

// Bán kính / tọa độ trọng tâm của các quận huyện tại Hà Nội so với kho Hai Bà Trưng, Hà Nội
// Tọa độ và cự ly đường bộ ước tính (km)
export const HANOI_DISTRICTS_DISTANCE = {
  // ── Các quận nội thành (Cực gần <= 15km) ──
  'hai bà trưng': { dist: 2.5, lat: 21.0069, lng: 105.8524 },
  'hoàng mai':     { dist: 4.0, lat: 20.9765, lng: 105.8562 },
  'hoàn kiếm':     { dist: 4.5, lat: 21.0285, lng: 105.8542 },
  'đống đa':       { dist: 5.5, lat: 21.0181, lng: 105.8288 },
  'long biên':     { dist: 6.5, lat: 21.0368, lng: 105.8926 },
  'ba đình':       { dist: 7.5, lat: 21.0341, lng: 105.8242 },
  'thanh xuân':    { dist: 7.5, lat: 20.9937, lng: 105.8116 },
  'tây hồ':        { dist: 9.5, lat: 21.0682, lng: 105.8248 },
  'cầu giấy':      { dist: 10.5, lat: 21.0362, lng: 105.7906 },
  'thanh trì':     { dist: 9.0, lat: 20.9421, lng: 105.8456 },
  'gia lâm':       { dist: 9.5, lat: 21.0195, lng: 105.9388 },
  'hà đông':       { dist: 14.5, lat: 20.9632, lng: 105.7654 },
  'nam từ liêm':   { dist: 14.0, lat: 21.0163, lng: 105.7538 },
  'bắc từ liêm':   { dist: 15.5, lat: 21.0664, lng: 105.7547 },

  // ── Các huyện ven đô (Trong bán kính 18km - 28km <= 30km) ──
  'hoài đức':      { dist: 21.0, lat: 21.0245, lng: 105.6985 },
  'đông anh':      { dist: 20.0, lat: 21.1378, lng: 105.8456 },
  'đan phượng':    { dist: 24.5, lat: 21.0968, lng: 105.6685 },
  'thường tín':    { dist: 21.5, lat: 20.8654, lng: 105.8642 },
  'thanh oai':     { dist: 23.0, lat: 20.8845, lng: 105.7765 },

  // ── Huyện ranh giới 28km - 33km (Cần kiểm tra kỹ theo xã) ──
  'quốc oai':      { dist: 31.5, lat: 20.9854, lng: 105.6321 },
  'chương mỹ':     { dist: 31.0, lat: 20.8845, lng: 105.6985 },
  'mê linh':       { dist: 32.5, lat: 21.1765, lng: 105.7185 },
  'sóc sơn':       { dist: 36.5, lat: 21.2645, lng: 105.8465 },
  'thạch thất':    { dist: 35.0, lat: 21.0125, lng: 105.5465 },
  'phúc thọ':      { dist: 38.0, lat: 21.1125, lng: 105.5465 },

  // ── Các huyện ngoại thành xa (> 35km - 70km: VƯỢT QUÁ BÁN KÍNH 30KM) ──
  'phú xuyên':     { dist: 38.5, lat: 20.7325, lng: 105.8965 },
  'sơn tây':       { dist: 48.0, lat: 21.1345, lng: 105.5025 },
  'thị xã sơn tây':{ dist: 48.0, lat: 21.1345, lng: 105.5025 },
  'ứng hòa':       { dist: 46.0, lat: 20.7525, lng: 105.7925 },
  'mỹ đức':        { dist: 55.0, lat: 20.6525, lng: 105.7525 },
  'ba vì':         { dist: 65.0, lat: 21.1825, lng: 105.3525 },
}

// Các huyện lân cận thuộc Hưng Yên & Bắc Ninh gần kho Hai Bà Trưng, Hà Nội
export const NEARBY_PROVINCES_SUBDISTRICTS = {
  // Hưng Yên
  'văn giang':  { dist: 13.5, lat: 20.9325, lng: 105.9525, allowed: true }, // Ecopark, Phụng Công...
  'văn lâm':    { dist: 19.5, lat: 20.9765, lng: 106.0125, allowed: true },
  'như quỳnh':  { dist: 16.5, lat: 20.9850, lng: 105.9850, allowed: true },
  'yên mỹ':     { dist: 28.5, lat: 20.8925, lng: 106.0125, allowed: true },
  'khoái châu': { dist: 33.0, lat: 20.8225, lng: 105.9825, allowed: false },
  // Bắc Ninh
  'từ sơn':     { dist: 21.5, lat: 21.1165, lng: 105.9625, allowed: true },
  'tiên du':    { dist: 29.0, lat: 21.1325, lng: 106.0325, allowed: true },
  'yên phong':  { dist: 32.0, lat: 21.2025, lng: 105.9825, allowed: false },
  'thuận thành': { dist: 28.5, lat: 21.0425, lng: 106.0825, allowed: true },
  'tp bắc ninh':{ dist: 35.0, lat: 21.1825, lng: 106.0725, allowed: false },
}

// Tính khoảng cách Haversine đường thẳng giữa 2 tọa độ (km)
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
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
  // Hệ số uốn lượn đường bộ (road curvature factor) ~1.28
  return Math.round(R * c * 1.28 * 10) / 10
}

export const CLIENT_LANDMARKS = {
  'amber riverside': 0.1,
  'times city': 0.8,
  'park hill': 1.0,
  'hòa bình green': 0.6,
  'imperia sky garden': 0.7,
  'ecopark': 13.5,
  'ocean park': 12.0,
  'vinhomes ocean park': 12.0,
  'ocean park 2': 19.5,
  'ocean park 3': 22.0,
  'vinhomes riverside': 7.5,
  'vinhomes smart city': 14.5,
  'linh đàm': 6.5,
  'gamuda': 4.5,
  'ngoại giao đoàn': 12.5,
  'ciputra': 13.5,
  'royal city': 6.8,
  'keangnam': 11.0,
  'lotte liễu giai': 8.2,
  'hồ gươm': 4.5,
  'phố cổ': 4.8,
  'bách khoa': 2.8,
  'nội bài': 33.5,
}

// 3b. Địa chỉ Hà Nội 2 cấp (bỏ trống Quận/Huyện): đối chiếu theo Phường/Xã để chặn lách luật COD 30km
// Chỉ đối chiếu với trường Phường/Xã (không dùng địa chỉ chi tiết để tránh trùng tên đường như "Trần Hưng Đạo")
function stripTones(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

function includesTermOrAscii(text, term) {
  if (!text || !term) return false
  if (text.includes(term)) return true
  const asciiTerm = stripTones(term)
  if (asciiTerm.includes(' ') || asciiTerm.length >= 5) {
    return stripTones(text).includes(asciiTerm)
  }
  return false
}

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

/**
 * Phân tích địa chỉ và tính toán khoảng cách so với kho Hai Bà Trưng, Hà Nội bằng AI Multi-Agent Logic
 * @param {Object} param0 { address, ward, district, city }
 * @returns {Object} { distanceKm, isCodAllowed, message, provider }
 */
export function evaluateCodEligibility({ address = '', ward = '', district = '', city = 'Hà Nội' }) {
  const normCity = String(city || '').trim().toLowerCase()
  const normDistrict = String(district || '').trim().toLowerCase()
  const normWard = String(ward || '').trim().toLowerCase()
  const normAddress = String(address || '').trim().toLowerCase()
  const fullText = `${normAddress} ${normWard} ${normDistrict} ${normCity}`

  // 0. Nhận diện khu đô thị và Landmark nổi tiếng
  for (const [lmKey, lmDist] of Object.entries(CLIENT_LANDMARKS)) {
    if (fullText.includes(lmKey)) {
      const isAllowed = lmDist <= SHOP_ORIGIN.maxCodRadiusKm
      return {
        distanceKm: lmDist,
        isCodAllowed: isAllowed,
        maxCodRadiusKm: SHOP_ORIGIN.maxCodRadiusKm,
        origin: SHOP_ORIGIN.address,
        destination: `${address ? address + ', ' : ''}${ward ? ward + ', ' : ''}${district ? district + ', ' : ''}${city}`,
        message: isAllowed
          ? `Địa chỉ cách kho Hai Bà Trưng, Hà Nội ~${lmDist}km (Đủ điều kiện Ship COD).`
          : `Địa chỉ cách kho hàng ~${lmDist}km (vượt quá bán kính 30km hỗ trợ Ship COD). Vui lòng thanh toán qua VietQR.`,
        method: 'ai_landmark_geo',
      }
    }
  }

  // 1. Nhận diện các địa danh xa > 30km kể cả khi chưa chọn dropdown city
  const isCityExplicitHanoi = normCity.includes('hà nội') || normCity.includes('ha noi')
  const isFarProvince =
    fullText.includes('hồ chí minh') || fullText.includes('sài gòn') || fullText.includes('tphcm') || fullText.includes('tp.hcm') ||
    fullText.includes('quận 1') || fullText.includes('bến nghé') || fullText.includes('quận 2') || fullText.includes('quận 3') ||
    fullText.includes('quận 7') || fullText.includes('bình thạnh') || fullText.includes('thủ đức') ||
    fullText.includes('đà nẵng') || fullText.includes('da nang') || fullText.includes('cần thơ') ||
    fullText.includes('bình dương') || fullText.includes('đồng nai') || (fullText.includes('huế') && !fullText.includes('phố huế') && !isCityExplicitHanoi && !fullText.includes('hà nội')) ||
    fullText.includes('nha trang') || fullText.includes('vũng tàu') ||
    (!isCityExplicitHanoi && (
      fullText.includes('hải phòng') || fullText.includes('quảng ninh') || fullText.includes('thanh hóa') ||
      fullText.includes('nghệ an') || fullText.includes('nam định') || fullText.includes('thái bình') ||
      fullText.includes('lâm đồng') || fullText.includes('đà lạt')
    ))

  const isHanoi = !isFarProvince && (normCity.includes('hà nội') || normCity.includes('ha noi') || fullText.includes('hà nội') || fullText.includes('ha noi'))
  const isHungYen = !isFarProvince && (normCity.includes('hưng yên') || normCity.includes('hung yen') || fullText.includes('hưng yên'))
  const isBacNinh = !isFarProvince && (normCity.includes('bắc ninh') || normCity.includes('bac ninh') || fullText.includes('bắc ninh'))

  if (isFarProvince || (!isHanoi && !isHungYen && !isBacNinh)) {
    // Ước tính khoảng cách các tỉnh xa
    let approxKm = 100
    if (normCity.includes('hải phòng') || normCity.includes('hải dương') || normCity.includes('nam định')) approxKm = 85
    else if (normCity.includes('đà nẵng') || normCity.includes('huế')) approxKm = 750
    else if (normCity.includes('hồ chí minh') || normCity.includes('sài gòn') || normCity.includes('bình dương')) approxKm = 1680
    else approxKm = 120

    return {
      distanceKm: approxKm,
      isCodAllowed: false,
      maxCodRadiusKm: SHOP_ORIGIN.maxCodRadiusKm,
      origin: SHOP_ORIGIN.address,
      destination: `${address ? address + ', ' : ''}${ward ? ward + ', ' : ''}${district ? district + ', ' : ''}${city}`,
      message: `Địa chỉ cách kho hàng ~${approxKm}km (vượt quá bán kính 30km hỗ trợ Ship COD). Vui lòng thanh toán chuyển khoản VietQR để nhận ưu đãi giảm 10%.`,
      method: 'rule_province_geo',
    }
  }

  // 2. Tỉnh Hưng Yên & Bắc Ninh (Chỉ chấp nhận các huyện giáp ranh cụ thể)
  if (isHungYen || isBacNinh) {
    for (const [key, data] of Object.entries(NEARBY_PROVINCES_SUBDISTRICTS)) {
      if (fullText.includes(key)) {
        const isAllowed = data.dist <= SHOP_ORIGIN.maxCodRadiusKm
        return {
          distanceKm: data.dist,
          isCodAllowed: isAllowed,
          maxCodRadiusKm: SHOP_ORIGIN.maxCodRadiusKm,
          origin: SHOP_ORIGIN.address,
          destination: `${address ? address + ', ' : ''}${ward ? ward + ', ' : ''}${district ? district + ', ' : ''}${city}`,
          message: isAllowed
            ? `Địa chỉ trong bán kính ~${data.dist}km từ kho Hai Bà Trưng, Hà Nội (Đủ điều kiện Ship COD).`
            : `Địa chỉ cách kho hàng ~${data.dist}km (vượt quá bán kính 30km hỗ trợ Ship COD). Vui lòng thanh toán qua VietQR.`,
          method: 'nearby_province_district',
        }
      }
    }
    // Không nhận diện được huyện giáp ranh cụ thể của Hưng Yên / Bắc Ninh -> Mặc định trung tâm tỉnh ~45km
    return {
      distanceKm: 45.0,
      isCodAllowed: false,
      maxCodRadiusKm: SHOP_ORIGIN.maxCodRadiusKm,
      origin: SHOP_ORIGIN.address,
      destination: `${address ? address + ', ' : ''}${ward ? ward + ', ' : ''}${district ? district + ', ' : ''}${city}`,
      message: `Địa chỉ cách kho hàng ~45km (vượt quá bán kính 30km hỗ trợ Ship COD). Vui lòng thanh toán qua VietQR.`,
      method: 'nearby_province_default',
    }
  }

  // 3. Hà Nội: Nhận diện theo 30 Quận / Huyện
  // Tìm quận huyện phù hợp
  let matchedDistrictKey = null
  for (const districtKey of Object.keys(HANOI_DISTRICTS_DISTANCE)) {
    if (includesTermOrAscii(normDistrict, districtKey) || includesTermOrAscii(fullText, districtKey)) {
      matchedDistrictKey = districtKey
      break
    }
  }

  if (matchedDistrictKey) {
    const distInfo = HANOI_DISTRICTS_DISTANCE[matchedDistrictKey]
    let estimatedDist = distInfo.dist

    // Tinh chỉnh theo phường xã nếu ở các huyện ranh giới
    if (matchedDistrictKey === 'quốc oai' || matchedDistrictKey === 'chương mỹ') {
      if (normWard.includes('xuân mai') || normWard.includes('miếu môn')) {
        estimatedDist = 34.0 // Vượt 30km
      }
    }

    const isAllowed = estimatedDist <= SHOP_ORIGIN.maxCodRadiusKm
    return {
      distanceKm: estimatedDist,
      isCodAllowed: isAllowed,
      maxCodRadiusKm: SHOP_ORIGIN.maxCodRadiusKm,
      origin: SHOP_ORIGIN.address,
      destination: `${address ? address + ', ' : ''}${ward ? ward + ', ' : ''}${district ? district + ', ' : ''}${city}`,
      message: isAllowed
        ? `Địa chỉ cách kho Hai Bà Trưng, Hà Nội ~${estimatedDist}km (Đủ điều kiện Ship COD).`
        : `Địa chỉ cách kho hàng ~${estimatedDist}km (vượt quá bán kính 30km hỗ trợ Ship COD). Vui lòng thanh toán qua VietQR (giảm 10%).`,
      method: 'hanoi_district_resolver',
    }
  }

  // Địa chỉ 2 cấp (Quận/Huyện bỏ trống) hoặc Quận/Huyện lạ: đối chiếu Phường/Xã, fail-closed nếu không xác thực được
  const blank = resolveHanoiBlankDistrict({ address: normAddress, ward: normWard })
  const destinationText = `${address ? address + ', ' : ''}${ward ? ward + ', ' : ''}${district ? district + ', ' : ''}${city}`
  const buildResult = (info, method) => {
    const allowed = info.distanceKm <= SHOP_ORIGIN.maxCodRadiusKm
    return {
      distanceKm: info.distanceKm,
      isCodAllowed: allowed,
      needsMoreInfo: false,
      maxCodRadiusKm: SHOP_ORIGIN.maxCodRadiusKm,
      origin: SHOP_ORIGIN.address,
      destination: destinationText,
      message: allowed
        ? `Địa chỉ cách kho Hai Bà Trưng, Hà Nội ~${info.distanceKm}km (Đủ điều kiện Ship COD).`
        : 'Không xác thực được địa chỉ nằm trong bán kính 30km hoặc địa chỉ vượt quá 30km (không hỗ trợ Ship COD). Vui lòng thanh toán qua VietQR.',
      method,
    }
  }

  if (blank.precision === 'WARD_LEVEL_FAR' || blank.precision === 'WARD_LEVEL_NEAR') {
    return buildResult(blank, 'hanoi_ward_resolver')
  }

  const hasDistrictText = normDistrict.replace(/quận|huyện|thị xã|thành phố|hà nội|ha noi/g, '').trim().length > 0
  if (hasDistrictText) {
    return buildResult({ distanceKm: 35.0 }, 'hanoi_unverified_district')
  }

  // Nếu khách chưa nhập cụ thể phường/xã hoặc quận/huyện tại Hà Nội -> Chưa đủ dữ liệu để kết luận COD
  if ((!normDistrict || normDistrict.length < 2) && (!normWard || normWard.length < 2)) {
    return {
      distanceKm: null,
      isCodAllowed: true,
      needsMoreInfo: true,
      maxCodRadiusKm: SHOP_ORIGIN.maxCodRadiusKm,
      origin: SHOP_ORIGIN.address,
      destination: city,
      message: 'Vui lòng nhập Phường/Xã hoặc Quận/Huyện để kiểm tra chính xác điều kiện Ship COD (bán kính 30km).',
      method: 'hanoi_needs_more_info',
    }
  }

  // Phường nội thành → cho phép COD; Xã/Phường lạ chưa xác thực → fail-closed
  return buildResult(blank, 'hanoi_ward_resolver')
}
