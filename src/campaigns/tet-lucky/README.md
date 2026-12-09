# Dự Án Nhỏ Thời Vụ: Trang Thử Vận May Đầu Xuân (`tet-lucky`)

Dự án nhỏ này được thiết kế **độc lập 100% (Zero-Coupling Seasonal Mini-Project)** trong hệ thống `quannguyens.com`, cho phép bật/tắt tức thì hoặc gỡ bỏ hoàn toàn sau mùa Tết mà **không để lại bất kỳ ràng buộc nào** lên Database, Authentication, API, Backend hay Frontend của website chính.

---

## 1. Kiến trúc cô lập 6 tầng

| Tầng hệ thống | Cam kết cô lập |
| :--- | :--- |
| **Database** | **0 chạm SQLite (`accounts.db`)**, **0 chạm Supabase SQL tables**, **0 chạm Google Sheets**. Trạng thái 50 mật mã (`used: true/false`) lưu riêng tại `server/data/tet-lucky-campaign/passcodes-state.json` (không chứa thông tin cá nhân khách hàng). |
| **Authentication** | **0 dùng chung** `JWT_SECRET`, `CUSTOMER_AUTH_SECRET`, `ADMIN_SESSION_SECRET`, cookie đăng nhập hay `apiClient.js`. Tự sinh khóa ký HMAC riêng (`TET_CAMPAIGN_SECRET` hoặc ephemeral secret) và gửi request `credentials: 'omit'`. |
| **Backend** | **0 import** từ `server/lib/*` của website chính. Tự đóng gói hoàn toàn: 50 mật mã, chuẩn hóa tiếng Việt, rate limiter, kiểm tra SĐT/DNS MX và dịch vụ gửi Gmail 2 chiều. |
| **API & Endpoints** | Đóng gói trong 1 `express.Router()` duy nhất gắn tại prefix `/api/tet-lucky/*` qua hàm `mountTetLuckyCampaign(app)`. |
| **Frontend** | Nằm gọn trong `client/TetLuckyPage.jsx`, chỉ dùng thư viện npm nền tảng (`react`, `react-router-dom`, `framer-motion`, `lucide-react`); **0 import** từ `src/components`, `src/store`, `src/hooks`, `src/lib`, `src/data`. |
| **Tệp dữ liệu khóa** | Không chỉnh sửa bất kỳ file nào trong `PROTECTED-DATA.md`. |

---

## 2. Cấu hình nghiệp vụ hiện hành

- **Định dạng mật mã bắt buộc (Strict Exact Match):** Khách phải nhập đúng định dạng viết hoa chữ cái đầu & đầy đủ dấu tiếng Việt như in trên Card (ví dụ: `Khai Xuân`). Các dạng sai hoa/thường, thiếu dấu hoặc dính liền (`khai xuan`, `KHAI XUAN`, `khaixuan`, `khai xuân`...) đều không hợp lệ.
- **Tỷ lệ trúng thưởng:** Đang cấu hình xác suất trúng 1 số = **0%** và trúng 2 số = **0%** (`drawZeroWinRateNumbers` trong `server/index.js`).

---

## 3. Tắt nhanh không cần sửa code (Instant Kill-Switch)

Trên Render Dashboard (hoặc `.env`), chỉ cần đặt:
```env
TET_CAMPAIGN_ENABLED=false
```
Toàn bộ API `/api/tet-lucky/*` sẽ tự động trả `410 Gone` thông báo chương trình đã kết thúc.

---

## 3. Hướng dẫn gỡ bỏ hoàn toàn sau mùa Tết (3 bước — < 1 phút)

Khi chiến dịch kết thúc và muốn xóa sạch khỏi GitHub:

1. **Xóa thư mục dự án nhỏ & file test:**
   - Xóa toàn bộ thư mục `src/campaigns/tet-lucky/`
   - Xóa file `tests/tet-lucky.test.js`
   - *(Tùy chọn)* Xóa thư mục dữ liệu runtime `server/data/tet-lucky-campaign/` (đã nằm trong `.gitignore`).
2. **Xóa 2 khối gắn kết có đánh dấu rõ `[START/END SEASONAL MINI-PROJECT: TET-LUCKY]`:**
   - Trong `server/index.js`: xóa 2 dòng import & `mountTetLuckyCampaign(app)`.
   - Trong `src/App.jsx`: xóa dòng lazy import `TetLuckyPage`, route `/thu-van-may`, `/tet` và điều kiện ẩn chat trên route này.
3. **Hoàn tất:** Chạy `npm run build` & `npm test` — website chính hoạt động bình thường 100%, không cần rollback database hay dọn bảng SQLite/Supabase.
