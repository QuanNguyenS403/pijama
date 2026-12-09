/**
 * [SEASONAL MINI-PROJECT: TET-LUCKY] — Kho 50 mật mã Tết (2 chữ) & Chuẩn hóa đầu vào
 * Module thuần độc lập 100%, không import bất kỳ thành phần nào của website chính.
 */

export function normalizeTetPasscode(rawInput) {
  if (rawInput === null || rawInput === undefined) return ''
  return String(rawInput)
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const RAW_TET_PASSCODES = [
  // Nhóm 1: Khai Xuân & Khởi Đầu Mới (01-10)
  { id: 1, group: 'Khai Xuân', display: 'Khai Xuân' },
  { id: 2, group: 'Khai Xuân', display: 'Đón Xuân' },
  { id: 3, group: 'Khai Xuân', display: 'Chào Xuân' },
  { id: 4, group: 'Khai Xuân', display: 'Sắc Xuân' },
  { id: 5, group: 'Khai Xuân', display: 'Hương Xuân' },
  { id: 6, group: 'Khai Xuân', display: 'Nắng Xuân' },
  { id: 7, group: 'Khai Xuân', display: 'Lộc Xuân' },
  { id: 8, group: 'Khai Xuân', display: 'Tân Xuân' },
  { id: 9, group: 'Khai Xuân', display: 'Du Xuân' },
  { id: 10, group: 'Khai Xuân', display: 'Xuân Hồng' },

  // Nhóm 2: Tài Lộc & Thịnh Vượng (11-20)
  { id: 11, group: 'Tài Lộc', display: 'Phát Tài' },
  { id: 12, group: 'Tài Lộc', display: 'Phát Lộc' },
  { id: 13, group: 'Tài Lộc', display: 'Tài Lộc' },
  { id: 14, group: 'Tài Lộc', display: 'Lộc Phát' },
  { id: 15, group: 'Tài Lộc', display: 'Đại Phát' },
  { id: 16, group: 'Tài Lộc', display: 'Đại Lộc' },
  { id: 17, group: 'Tài Lộc', display: 'Phú Quý' },
  { id: 18, group: 'Tài Lộc', display: 'Vinh Hoa' },
  { id: 19, group: 'Tài Lộc', display: 'Thịnh Vượng' },
  { id: 20, group: 'Tài Lộc', display: 'Hưng Thịnh' },

  // Nhóm 3: Bình An & Hạnh Phúc (21-30)
  { id: 21, group: 'Bình An', display: 'Bình An' },
  { id: 22, group: 'Bình An', display: 'An Khang' },
  { id: 23, group: 'Bình An', display: 'An Lành' },
  { id: 24, group: 'Bình An', display: 'An Nhiên' },
  { id: 25, group: 'Bình An', display: 'An Vui' },
  { id: 26, group: 'Bình An', display: 'Hạnh Phúc' },
  { id: 27, group: 'Bình An', display: 'Viên Mãn' },
  { id: 28, group: 'Bình An', display: 'Sum Vầy' },
  { id: 29, group: 'Bình An', display: 'Đoàn Viên' },
  { id: 30, group: 'Bình An', display: 'Ấm Áp' },

  // Nhóm 4: Cát Tường & Như Ý (31-40)
  { id: 31, group: 'Cát Tường', display: 'Cát Tường' },
  { id: 32, group: 'Cát Tường', display: 'Như Ý' },
  { id: 33, group: 'Cát Tường', display: 'Đại Cát' },
  { id: 34, group: 'Cát Tường', display: 'Phúc Lộc' },
  { id: 35, group: 'Cát Tường', display: 'Phúc Thọ' },
  { id: 36, group: 'Cát Tường', display: 'May Mắn' },
  { id: 37, group: 'Cát Tường', display: 'Thuận Lợi' },
  { id: 38, group: 'Cát Tường', display: 'Hanh Thông' },
  { id: 39, group: 'Cát Tường', display: 'Thành Công' },
  { id: 40, group: 'Cát Tường', display: 'Đắc Lộc' },

  // Nhóm 5: Sắc Tết Việt & Biểu Tượng Lễ Hội (41-50)
  { id: 41, group: 'Sắc Tết Việt', display: 'Mai Vàng' },
  { id: 42, group: 'Sắc Tết Việt', display: 'Đào Thắm' },
  { id: 43, group: 'Sắc Tết Việt', display: 'Én Xuân' },
  { id: 44, group: 'Sắc Tết Việt', display: 'Lì Xì' },
  { id: 45, group: 'Sắc Tết Việt', display: 'Giao Thừa' },
  { id: 46, group: 'Sắc Tết Việt', display: 'Tết Việt' },
  { id: 47, group: 'Sắc Tết Việt', display: 'Rực Rỡ' },
  { id: 48, group: 'Sắc Tết Việt', display: 'Tươi Mới' },
  { id: 49, group: 'Sắc Tết Việt', display: 'Khởi Sắc' },
  { id: 50, group: 'Sắc Tết Việt', display: 'Vạn Phúc' },
]

export const TET_PASSCODES = Object.freeze(
  RAW_TET_PASSCODES.map((item) => {
    const key = normalizeTetPasscode(item.display)
    const compactKey = key.replace(/\s+/g, '')
    return Object.freeze({
      id: item.id,
      group: item.group,
      display: item.display,
      key,
      compactKey,
    })
  })
)

const PASSCODE_BY_EXACT_DISPLAY = new Map()

for (const item of TET_PASSCODES) {
  PASSCODE_BY_EXACT_DISPLAY.set(item.display.normalize('NFC'), item)
}

/**
 * Tra cứu mật mã theo ĐÚNG ĐỊNH DẠNG chuẩn in trên Card (ví dụ: "Khai Xuân").
 * Không chấp nhận sai chữ hoa/thường, thiếu dấu tiếng Việt, thừa dấu cách ở giữa hoặc viết dính liền
 * (ví dụ: "khai xuan", "KHAI XUAN", "khaixuan", "khai xuân", "Khai Xuan" đều không hợp lệ).
 */
export function findTetPasscode(rawInput) {
  if (typeof rawInput !== 'string') return null
  const exactDisplay = rawInput.normalize('NFC').trim()
  if (!exactDisplay) return null
  return PASSCODE_BY_EXACT_DISPLAY.get(exactDisplay) || null
}

export default {
  TET_PASSCODES,
  normalizeTetPasscode,
  findTetPasscode,
}
