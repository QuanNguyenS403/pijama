/**
 * [SEASONAL MINI-PROJECT: TET-LUCKY] — Script xuất mã QR in ấn & danh sách 50 mật mã in Card
 *
 * Chạy:
 *   node src/campaigns/tet-lucky/scripts/generate-tet-qr.js
 *
 * Kết quả xuất gọn vào `src/campaigns/tet-lucky/output/` (không ảnh hưởng file của web chính).
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import QRCode from 'qrcode'
import { TET_PASSCODES } from '../server/tetPasscodes.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const TARGET_URL = String(
  process.env.TET_QR_URL || 'https://quannguyens.com/thu-van-may'
).trim()

const OUTPUT_DIR = process.env.TET_QR_OUT_DIR
  ? path.resolve(process.env.TET_QR_OUT_DIR)
  : path.resolve(__dirname, '../output')

async function main() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
  }

  const pngPath = path.join(OUTPUT_DIR, 'tet-thu-van-may-qr.png')
  const svgPath = path.join(OUTPUT_DIR, 'tet-thu-van-may-qr.svg')
  const passcodesTxtPath = path.join(OUTPUT_DIR, '50-mat-ma-tet-in-card.txt')

  await QRCode.toFile(pngPath, TARGET_URL, {
    type: 'png',
    width: 2048,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#631521',
      light: '#FAF8F5',
    },
  })

  const svgStr = await QRCode.toString(TARGET_URL, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#631521',
      light: '#FAF8F5',
    },
  })
  fs.writeFileSync(svgPath, svgStr, 'utf8')

  const lines = [
    'DANH SACH 50 MAT MA TET IN TREN CARD THANK YOU - QUANNGUYENS',
    `URL ma QR: ${TARGET_URL}`,
    '============================================================',
    ...TET_PASSCODES.map(
      (c) => `${String(c.id).padStart(2, '0')}. ${c.display}  [${c.group}]`
    ),
  ]
  fs.writeFileSync(passcodesTxtPath, lines.join('\n') + '\n', 'utf8')

  console.log(`✅ Đã tạo QR PNG (2048x2048, EC=H): ${pngPath}`)
  console.log(`✅ Đã tạo QR SVG (Vector in ấn):    ${svgPath}`)
  console.log(`✅ Đã xuất danh sách 50 mật mã:     ${passcodesTxtPath}`)
}

main().catch((err) => {
  console.error('❌ Lỗi tạo mã QR Tết:', err)
  process.exit(1)
})
