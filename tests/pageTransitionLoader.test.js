import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const readProjectFile = (relPath) =>
  fs.readFileSync(path.join(rootDir, relPath), 'utf8')

test('Route Transition Loader: BrowserRouter disables implicit React.startTransition', () => {
  const mainJsx = readProjectFile('src/main.jsx')
  assert.match(
    mainJsx,
    /<BrowserRouter\s+useTransitions=\{false\}\s*>/,
    'BrowserRouter phải truyền useTransitions={false} để React Router v7 không nuốt Suspense fallback trong React 19'
  )
})

test('Route Transition Loader: App.jsx renders persistent PageLoader overlay outside keyed Suspense', () => {
  const appJsx = readProjectFile('src/App.jsx')

  assert.match(
    appJsx,
    /const\s+isPathChanging\s*=\s*location\.pathname\s*!==\s*settledPathname/,
    'App.jsx phải kiểm tra đồng bộ location.pathname !== settledPathname ngay từ frame đầu chuyển trang'
  )
  assert.match(
    appJsx,
    /const\s+showRouteLoader\s*=\s*isPathChanging\s*\|\|\s*isOverlayVisible/,
    'App.jsx phải giữ showRouteLoader hiển thị cho đến khi trang mới mount và đạt thời gian hiển thị tối thiểu'
  )
  assert.match(
    appJsx,
    /<Suspense[\s\S]*?key=\{location\.pathname\}/,
    'Suspense phải được gắn key={location.pathname} để mỗi lần đổi trang đều kích hoạt tracking'
  )
  assert.match(
    appJsx,
    /<RouteReadyTracker\s+pathname=\{location\.pathname\}\s+onReady=\{handleRouteReady\}>/,
    'App.jsx phải bọc Routes trong RouteReadyTracker để báo khi lazy chunk và trang mới đã sẵn sàng'
  )
  assert.equal(
    appJsx.includes('<AnimatePresence mode="wait">'),
    false,
    'Không được đặt AnimatePresence mode="wait" bọc quanh Routes vì sẽ làm trễ 200ms và chớp nền tối trước khi tải trang mới'
  )
})

test('Route Transition Loader: PageLoader is Tailwind v3 compatible and isolates z-index', () => {
  const loaderJsx = readProjectFile('src/components/ui/PageLoader.jsx')

  assert.ok(
    loaderJsx.includes('data-qns-loader="true"'),
    'PageLoader phải có thuộc tính data-qns-loader="true"'
  )
  assert.ok(
    loaderJsx.includes('src="/images/logo.jpg"'),
    'PageLoader phải hiển thị logo chính thức /images/logo.jpg'
  )
  assert.ok(
    loaderJsx.includes('decoding="sync"'),
    'Logo trong PageLoader phải đặt decoding="sync" để hiển thị ngay tức thì'
  )
  assert.ok(
    loaderJsx.includes('animate-spin'),
    'PageLoader phải giữ hiệu ứng vòng quay animate-spin quanh logo'
  )
  assert.equal(
    /\bbg-radial\b/.test(loaderJsx),
    false,
    'Không dùng class bg-radial của Tailwind v4 trong dự án Tailwind v3'
  )
  assert.ok(
    loaderJsx.includes('z-[9999]') && loaderJsx.includes('z-10'),
    'PageLoader phải tách z-[9999] cho fullScreen và z-10 cho chế độ inline'
  )
})

test('Route Transition Loader: index.css exempts branded loaders from reduced-motion 0.01ms clamp and index.html preloads logo', () => {
  const indexCss = readProjectFile('src/index.css')
  const indexHtml = readProjectFile('index.html')

  assert.ok(
    indexCss.includes(':not([data-qns-loader])') && indexCss.includes(':not(.qns-initial-loader)'),
    'src/index.css phải miễn trừ [data-qns-loader] và .qns-initial-loader khỏi quy tắc animation-duration: 0.01ms'
  )
  assert.match(
    indexHtml,
    /<link\s+rel="preload"\s+as="image"\s+href="\/images\/logo\.jpg"\s*\/?>/,
    'index.html phải preload /images/logo.jpg để logo luôn sẵn sàng trong bộ nhớ trình duyệt'
  )
})
