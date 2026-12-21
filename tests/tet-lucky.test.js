/**
 * [SEASONAL MINI-PROJECT: TET-LUCKY] — Bộ kiểm thử độc lập 100% (Zero-Coupling + Full QA/UAT)
 * Lưu ý: File test này cũng KHÔNG import bất kỳ module nào từ `server/lib/*` của website chính.
 */

import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import {
  TET_PASSCODES,
  normalizeTetPasscode,
  findTetPasscode,
} from '../src/campaigns/tet-lucky/server/tetPasscodes.js'
import {
  isPasscodeUsed,
  resolveTetStateFilePath,
  __resetTetLuckyStoreForTests,
} from '../src/campaigns/tet-lucky/server/tetPasscodeStore.js'
import {
  setTetEmailTransportForTests,
  getTetAdminEmail,
} from '../src/campaigns/tet-lucky/server/tetGmailSender.js'
import {
  mountTetLuckyCampaign,
  drawZeroWinRateNumbers,
  setTetCountdownMsForTests,
  setTetDrawRngForTests,
  __resetTetCampaignForTests,
} from '../src/campaigns/tet-lucky/server/index.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CAMPAIGN_DIR = path.resolve(__dirname, '../src/campaigns/tet-lucky')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function listSourceFilesRecursive(dir) {
  const results = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...listSourceFilesRecursive(full))
    } else if (/\.(js|jsx|mjs|cjs)$/.test(entry.name)) {
      results.push(full)
    }
  }
  return results
}

describe('Seasonal Mini-Project: Trang Thử Vận May Tết — Isolation & Full QA/UAT Suite', () => {
  let server
  let baseUrl
  let sentEmails = []
  let prevTetAdminEmail

  async function postJson(endpoint, body) {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json().catch(() => ({}))
    return { status: res.status, data }
  }

  before(async () => {
    prevTetAdminEmail = process.env.TET_CAMPAIGN_ADMIN_EMAIL
    process.env.TET_CAMPAIGN_ADMIN_EMAIL = 'tet-admin@example.com'

    const app = express()
    app.use(express.json({ limit: '256kb' }))
    mountTetLuckyCampaign(app, { skipCloudRestore: true })

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address()
        baseUrl = `http://127.0.0.1:${addr.port}`
        resolve()
      })
    })
  })

  after(async () => {
    delete process.env.TET_CAMPAIGN_ENABLED
    if (prevTetAdminEmail === undefined) delete process.env.TET_CAMPAIGN_ADMIN_EMAIL
    else process.env.TET_CAMPAIGN_ADMIN_EMAIL = prevTetAdminEmail
    setTetEmailTransportForTests(null)
    __resetTetCampaignForTests()
    if (server) {
      await new Promise((resolve) => server.close(resolve))
    }
  })

  beforeEach(() => {
    delete process.env.TET_CAMPAIGN_ENABLED
    process.env.TET_CAMPAIGN_ADMIN_EMAIL = 'tet-admin@example.com'
    sentEmails = []
    __resetTetLuckyStoreForTests()
    __resetTetCampaignForTests()
    setTetEmailTransportForTests(async (mail) => {
      sentEmails.push(mail)
      return { ok: true, transport: 'tet_test_capture', messageId: `msg_${sentEmails.length}` }
    })
  })

  it('0. Kiểm toán kiến trúc độc lập 100%: 0 import từ DB, Auth, Backend core hay Frontend store của website chính', () => {
    const files = listSourceFilesRecursive(CAMPAIGN_DIR)
    assert.ok(files.length >= 6, 'Phải có đầy đủ các file nguồn trong src/campaigns/tet-lucky')

    const forbiddenCouplings = [
      'server/lib',
      'accountDb',
      'better-sqlite3',
      'authEndpoints',
      'customerSession',
      'adminAuth',
      'voucherValidator',
      'googleSheets',
      'supabaseClient',
      'supabaseStorage',
      'supabaseSync',
      'httpsEmailService',
      'emailRecipientGuard',
      'apiClient',
      'cartStore',
      'JWT_SECRET',
      'CUSTOMER_AUTH_SECRET',
      'ADMIN_SESSION_SECRET',
      'ORDER_TOKEN_SECRET',
    ]

    for (const filePath of files) {
      const rawContent = fs.readFileSync(filePath, 'utf8')
      // Loại bỏ comment để kiểm tra chính xác toàn bộ mã thực thi, import và biến môi trường
      const codeOnly = rawContent
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|\s)\/\/.*$/gm, '')
      const rel = path.relative(CAMPAIGN_DIR, filePath)
      for (const forbidden of forbiddenCouplings) {
        assert.equal(
          codeOnly.includes(forbidden),
          false,
          `File "${rel}" không được phụ thuộc/ràng buộc tới "${forbidden}" của hệ thống chính`
        )
      }
    }

    // Frontend không được gửi cookie đăng nhập của web chính
    const pageSrc = fs.readFileSync(path.join(CAMPAIGN_DIR, 'client/TetLuckyPage.jsx'), 'utf8')
    assert.equal(pageSrc.includes("credentials: 'include'"), false)
    assert.equal(pageSrc.includes("credentials: 'omit'"), true)
  })

  it('1. Kho 50 mật mã Tết: đủ đúng 50 từ (mỗi từ 2 chữ) & bắt buộc đúng định dạng (VD: Khai Xuân)', () => {
    assert.equal(TET_PASSCODES.length, 50)

    const keys = new Set()
    const compactKeys = new Set()
    const displays = new Set()

    for (const item of TET_PASSCODES) {
      const words = item.display.trim().split(/\s+/)
      assert.equal(words.length, 2, `Mật mã "${item.display}" phải gồm đúng 2 chữ`)
      assert.ok(!displays.has(item.display))
      assert.ok(!keys.has(item.key))
      assert.ok(!compactKeys.has(item.compactKey))
      displays.add(item.display)
      keys.add(item.key)
      compactKeys.add(item.compactKey)
    }

    // Hợp lệ: đúng chữ hoa đầu từ, đúng dấu tiếng Việt, đúng 1 khoảng trắng
    assert.equal(findTetPasscode('Khai Xuân')?.key, 'khai xuan')
    assert.equal(findTetPasscode('Lộc Phát')?.key, 'loc phat')
    assert.equal(findTetPasscode('Đoàn Viên'.normalize('NFD'))?.key, 'doan vien')

    // KHÔNG hợp lệ: sai hoa/thường, thiếu dấu, viết liền hoặc thừa khoảng trắng giữa 2 chữ
    const invalidFormats = [
      'khai xuan',
      'KHAI XUAN',
      'khaixuan',
      'khai xuân',
      'KHAI XUÂN',
      'Khai Xuan',
      'Khai xuân',
      'khai Xuân',
      'KhaiXuân',
      'Khai  Xuân',
      'Khai-Xuân',
      'loc phat',
      'LOC PHAT',
      'locphat',
      'khong ton tai',
    ]
    for (const invalid of invalidFormats) {
      assert.equal(findTetPasscode(invalid), null, `Định dạng "${invalid}" phải bị từ chối`)
    }
    assert.equal(normalizeTetPasscode('  Ấm   Áp  '), 'am ap')
  })

  it('2. Access Gate & Quy tắc CHƯA vô hiệu hóa mã khi đăng nhập hoặc thoát giữa chừng TRƯỚC 10 giây', async () => {
    // Các dạng sai định dạng đều bị từ chối ở cổng Access Gate
    for (const badCode of ['Sai Mã', 'khai xuan', 'KHAI XUAN', 'khaixuan', 'khai xuân']) {
      const bad = await postJson('/api/tet-lucky/verify-code', {
        customerName: 'Nguyễn Minh Anh',
        passcode: badCode,
      })
      assert.equal(bad.status, 400, `Mã "${badCode}" phải trả HTTP 400`)
      assert.equal(bad.data.code, 'INVALID_PASSCODE')
    }

    const ok1 = await postJson('/api/tet-lucky/verify-code', {
      customerName: 'Nguyễn Minh Anh',
      passcode: 'Khai Xuân',
    })
    assert.equal(ok1.status, 200)
    assert.equal(ok1.data.passcodeDisplay, 'Khai Xuân')
    assert.equal(isPasscodeUsed('khai xuan'), false)

    // Khách bấm "Hồi hộp" rồi thoát trước khi hết 10 giây
    setTetCountdownMsForTests(80)
    const start1 = await postJson('/api/tet-lucky/start-draw', {
      playToken: ok1.data.playToken,
      pickedNumbers: [2, 7],
    })
    assert.equal(start1.status, 200)
    assert.equal(start1.data.winningNumbers, undefined)
    assert.equal(start1.data.tier, undefined)
    assert.equal(isPasscodeUsed('khai xuan'), false)

    // Đăng nhập lại với mã Khai Xuân -> mã vẫn còn nguyên hiệu lực
    const ok2 = await postJson('/api/tet-lucky/verify-code', {
      customerName: 'Nguyễn Minh Anh',
      passcode: 'Khai Xuân',
    })
    assert.equal(ok2.status, 200)
    assert.equal(isPasscodeUsed('khai xuan'), false)
  })

  it('3. Chặn gọi mở kết quả sớm trước 10 giây (HTTP 425), chống 2 tab & khóa mã ngay khi hết 10 giây', async () => {
    const gate = await postJson('/api/tet-lucky/verify-code', {
      customerName: 'Trần Thu Hà',
      passcode: 'An Khang',
    })
    const start = await postJson('/api/tet-lucky/start-draw', {
      playToken: gate.data.playToken,
      pickedNumbers: [1, 10],
    })
    assert.equal(start.status, 200)
    assert.equal(start.data.countdownMs, 10000)

    // Chặn mở sớm
    const earlyReveal = await postJson('/api/tet-lucky/reveal-result', {
      playToken: gate.data.playToken,
      drawId: start.data.drawId,
    })
    assert.equal(earlyReveal.status, 425)
    assert.equal(earlyReveal.data.code, 'COUNTDOWN_NOT_FINISHED')
    assert.equal(isPasscodeUsed('an khang'), false)

    // Chặn tab 2 quay song song cùng mã
    const tab2 = await postJson('/api/tet-lucky/start-draw', {
      playToken: gate.data.playToken,
      pickedNumbers: [3, 4],
    })
    assert.equal(tab2.status, 409)
    assert.equal(tab2.data.code, 'DRAW_IN_PROGRESS')

    // Hoàn tất đủ thời gian -> khóa mã ngay và trả lời chúc nguyên văn khi trúng 0 số
    setTetCountdownMsForTests(50)
    setTetDrawRngForTests(() => [4, 9])

    const gate2 = await postJson('/api/tet-lucky/verify-code', {
      customerName: 'Trần Thu Hà',
      passcode: 'Bình An',
    })
    const start2 = await postJson('/api/tet-lucky/start-draw', {
      playToken: gate2.data.playToken,
      pickedNumbers: [1, 2],
    })
    await sleep(70)
    const reveal2 = await postJson('/api/tet-lucky/reveal-result', {
      playToken: gate2.data.playToken,
      drawId: start2.data.drawId,
    })
    assert.equal(reveal2.status, 200)
    assert.equal(reveal2.data.tier, 'WIN_0')
    assert.equal(reveal2.data.message, 'Chúc cậu may mắn trong lần tiếp theo nha!')
    assert.equal(isPasscodeUsed('binh an'), true)

    const retryUsed = await postJson('/api/tet-lucky/verify-code', {
      customerName: 'Người Khác',
      passcode: 'Bình An',
    })
    assert.equal(retryUsed.status, 409)
    assert.equal(retryUsed.data.code, 'PASSCODE_ALREADY_USED')
  })

  it('4. Ràng buộc chọn đúng 2 số phân biệt trong dãy 1..10', async () => {
    const gate = await postJson('/api/tet-lucky/verify-code', {
      customerName: 'Lê Hoàng Nam',
      passcode: 'Phú Quý',
    })
    for (const badSet of [[], [5], [1, 2, 3], [6, 6], [0, 5], [5, 11], [1.5, 2]]) {
      const res = await postJson('/api/tet-lucky/start-draw', {
        playToken: gate.data.playToken,
        pickedNumbers: badSet,
      })
      assert.equal(res.status, 400)
    }
    assert.equal(isPasscodeUsed('phu quy'), false)
  })

  it('5. Luồng TRÚNG 2 SỐ: ràng buộc chọn 1 mẫu (Galaxia/Feliz), Gmail 2 chiều, chống bấm đúp & file trạng thái Zero-PII', async () => {
    setTetCountdownMsForTests(30)
    setTetDrawRngForTests(() => [3, 8])

    const gate = await postJson('/api/tet-lucky/verify-code', {
      customerName: 'Nguyễn Minh Anh',
      passcode: 'Lộc Phát',
    })
    const start = await postJson('/api/tet-lucky/start-draw', {
      playToken: gate.data.playToken,
      pickedNumbers: [3, 8],
    })
    await sleep(50)
    const reveal = await postJson('/api/tet-lucky/reveal-result', {
      playToken: gate.data.playToken,
      drawId: start.data.drawId,
    })

    assert.equal(reveal.status, 200)
    assert.equal(reveal.data.tier, 'WIN_2')
    assert.ok(reveal.data.claimToken)

    // Khôi phục reload trước khi bấm Xác nhận
    const statusBefore = await postJson('/api/tet-lucky/claim-status', {
      claimToken: reveal.data.claimToken,
    })
    assert.equal(statusBefore.data.active, true)

    // Chặn chọn cả 2 mẫu & chặn thiếu địa chỉ
    const badBoth = await postJson('/api/tet-lucky/claim', {
      claimToken: reveal.data.claimToken,
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '0987654321',
      customerEmail: 'minhanh.nguyen@example.com',
      shippingAddress: '123 Phố Huế, Hai Bà Trưng, Hà Nội',
      selectedProduct: ['Galaxia Set', 'Feliz Set'],
    })
    assert.equal(badBoth.status, 400)

    // Gửi hợp lệ với đúng 1 mẫu: Feliz Set
    const claimOk = await postJson('/api/tet-lucky/claim', {
      claimToken: reveal.data.claimToken,
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '0987654321',
      customerEmail: 'minhanh.nguyen@example.com',
      shippingAddress: '123 Phố Huế, Hai Bà Trưng, Hà Nội',
      selectedProduct: 'Feliz Set',
    })
    assert.equal(claimOk.status, 200)
    assert.equal(claimOk.data.redirectTo, '/')

    assert.equal(sentEmails.length, 2)
    const custMail = sentEmails.find((m) => m.to === 'minhanh.nguyen@example.com')
    const adminMail = sentEmails.find((m) => m.to === getTetAdminEmail())
    assert.ok(custMail && adminMail)
    assert.equal(adminMail.to, 'tet-admin@example.com')
    assert.match(custMail.html, /Feliz Set/)
    assert.match(adminMail.html, /Feliz Set/)
    assert.match(adminMail.html, /123 Phố Huế, Hai Bà Trưng, Hà Nội/)

    // Bấm đúp -> bị chặn 409, không gửi trùng Gmail
    const dup = await postJson('/api/tet-lucky/claim', {
      claimToken: reveal.data.claimToken,
      customerName: 'Nguyễn Minh Anh',
      customerPhone: '0987654321',
      customerEmail: 'minhanh.nguyen@example.com',
      shippingAddress: '123 Phố Huế, Hai Bà Trưng, Hà Nội',
      selectedProduct: 'Feliz Set',
    })
    assert.equal(dup.status, 409)
    assert.equal(dup.data.code, 'ALREADY_CLAIMED')
    assert.equal(sentEmails.length, 2)

    // File JSON trạng thái chỉ lưu mã đã dùng, tuyệt đối không chứa PII khách hàng
    const stateFileText = fs.readFileSync(resolveTetStateFilePath(), 'utf8')
    assert.equal(stateFileText.includes('minhanh.nguyen@example.com'), false)
    assert.equal(stateFileText.includes('0987654321'), false)
    assert.equal(stateFileText.includes('Nguyễn Minh Anh'), false)
    assert.equal(stateFileText.includes('123 Phố Huế'), false)
    assert.equal(stateFileText.includes('Feliz Set'), false)
  })

  it('6. Luồng TRÚNG 1 SỐ: gửi Gmail 2 chiều (100k + Voucher 10% web + nguyên văn lưu ý Zalo) & không chạm DB', async () => {
    setTetCountdownMsForTests(30)
    setTetDrawRngForTests(() => [5, 9])

    const gate = await postJson('/api/tet-lucky/verify-code', {
      customerName: 'Phạm Lan Chi',
      passcode: 'Cát Tường',
    })
    const start = await postJson('/api/tet-lucky/start-draw', {
      playToken: gate.data.playToken,
      pickedNumbers: [2, 5],
    })
    await sleep(50)
    const reveal = await postJson('/api/tet-lucky/reveal-result', {
      playToken: gate.data.playToken,
      drawId: start.data.drawId,
    })

    assert.equal(reveal.status, 200)
    assert.equal(reveal.data.tier, 'WIN_1')
    assert.match(reveal.data.voucherCode, /^TET10-[A-Z0-9]{6}$/)

    const claim = await postJson('/api/tet-lucky/claim', {
      claimToken: reveal.data.claimToken,
      customerName: 'Phạm Lan Chi',
      customerPhone: '0912345678',
      customerEmail: 'lanchi.pham@example.com',
    })
    assert.equal(claim.status, 200)
    assert.equal(claim.data.redirectTo, '/')

    assert.equal(sentEmails.length, 2)
    const custMail = sentEmails.find((m) => m.to === 'lanchi.pham@example.com')
    const adminMail = sentEmails.find((m) => m.to === 'tet-admin@example.com')
    assert.ok(custMail && adminMail)
    assert.match(custMail.html, /100\.000đ/)
    assert.match(custMail.html, /Shop sẽ liên hệ trực tiếp với bạn qua zalo, vui lòng kiểm tra tin nhắn giúp shop nha/)
    assert.match(adminMail.html, /0912345678/)
  })

  it('7. Công tắc tắt thời vụ tức thì (TET_CAMPAIGN_ENABLED=false) trả HTTP 410 CAMPAIGN_ENDED', async () => {
    process.env.TET_CAMPAIGN_ENABLED = 'false'
    const res = await postJson('/api/tet-lucky/verify-code', {
      customerName: 'Nguyễn Văn A',
      passcode: 'Khai Xuân',
    })
    assert.equal(res.status, 410)
    assert.equal(res.data.code, 'CAMPAIGN_ENDED')
  })

  it('8. Xác suất trúng 1 số và 2 số là 0% (100% WIN_0 trên cả quay trực tiếp và luồng HTTP thực tế)', async () => {
    // 1) Kiểm thử 500 lượt quay thật không mock RNG trên mọi cặp số
    for (let i = 0; i < 500; i++) {
      const a = (i % 10) + 1
      const b = ((i + 3) % 10) + 1
      const picked = a === b ? [1, 2] : [a, b]
      const drawn = drawZeroWinRateNumbers(picked)
      assert.equal(drawn.length, 2)
      assert.notEqual(drawn[0], drawn[1])
      assert.ok(drawn[0] >= 1 && drawn[0] <= 10 && drawn[1] >= 1 && drawn[1] <= 10)
      const hits = picked.filter((n) => drawn.includes(n))
      assert.equal(hits.length, 0, `Không được trúng số nào nhưng trúng: ${JSON.stringify(hits)}`)
    }

    // 2) Kiểm thử end-to-end qua HTTP API không mock RNG
    setTetCountdownMsForTests(20)
    const testCodes = ['Đón Xuân', 'Chào Xuân', 'Sắc Xuân', 'Mai Vàng', 'Đào Thắm']
    for (let idx = 0; idx < testCodes.length; idx++) {
      const gate = await postJson('/api/tet-lucky/verify-code', {
        customerName: 'Khách Thử Vận May',
        passcode: testCodes[idx],
      })
      assert.equal(gate.status, 200)
      const picked = [idx + 1, idx + 6]
      const start = await postJson('/api/tet-lucky/start-draw', {
        playToken: gate.data.playToken,
        pickedNumbers: picked,
      })
      assert.equal(start.status, 200)
      await sleep(35)
      const reveal = await postJson('/api/tet-lucky/reveal-result', {
        playToken: gate.data.playToken,
        drawId: start.data.drawId,
      })
      assert.equal(reveal.status, 200)
      assert.equal(reveal.data.tier, 'WIN_0')
      assert.equal(reveal.data.matchCount, 0)
      assert.deepEqual(reveal.data.matchedNumbers, [])
      assert.equal(reveal.data.message, 'Chúc cậu may mắn trong lần tiếp theo nha!')
    }
  })
})
