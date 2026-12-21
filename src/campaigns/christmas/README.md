# Chiến Dịch Theo Mùa: Christmas Collection (`christmas`)

Chiến dịch Giáng Sinh được **cô lập hoàn toàn** trong `src/campaigns/christmas/` và `public/campaigns/christmas/` để có thể bật/tắt tức thì hoặc xóa bỏ 100% mà **không ảnh hưởng đến dữ liệu khóa (`PROTECTED-DATA.md`), cơ sở dữ liệu (SQLite, Supabase, Google Sheets), cấu trúc hay các bộ kiểm thử cốt lõi của website**.

---

## 1. Kiến trúc cô lập

| Tầng hệ thống | Cam kết cô lập |
| :--- | :--- |
| **Tệp dữ liệu khóa (`PROTECTED-DATA.md`)** | **0 chỉnh sửa** `src/data/products.js`, `server/lib/pricingValidator.js`, `server/lib/stockValidator.js`, `server/lib/email*.js`, `.env.example`. |
| **Database** | **0 thay đổi schema**, **0 tạo bảng/cột mới** trên SQLite (`accounts.db`), Supabase hay Google Sheets. Đơn hàng phát sinh trong mùa Giáng Sinh được ghi nhận theo đúng chuẩn `orders` hiện hữu với tổng tiền đã xác thực chính xác 0đ. |
| **Media & Hero Banner** | Toàn bộ video desktop (`1920×1080`), video mobile (`1080×1200`) và poster nằm riêng trong `public/campaigns/christmas/` và component `src/campaigns/christmas/client/ChristmasHeroBanner.jsx` (vòng lặp 5 giây/slide, banner desktop gọn vừa tầm mắt). |
| **Giá ưu đãi -30%** | Áp dụng động qua lớp phủ chỉ-đọc `src/campaigns/christmas/shared/christmasCatalog.js` và validator riêng `src/campaigns/christmas/server/christmasPricing.js` (hiển thị giá gốc `originalPrice` nhỏ hơn bên cạnh giá đã giảm, tính toán nhất quán 0đ từ sản phẩm → giỏ hàng → checkout → VietQR → webhook → lưu đơn → chatbot). |
| **Bộ test cốt lõi** | Giữ nguyên 100% toàn bộ bộ test gốc của website. Bộ test riêng của chiến dịch nằm tại `tests/christmas-campaign.test.js`. |

---

## 2. Tắt nhanh không cần sửa code (Instant Kill-Switch)

Trên Render Dashboard hoặc file `.env`:
```env
CHRISTMAS_CAMPAIGN_ENABLED=false
VITE_CHRISTMAS_CAMPAIGN_ENABLED=false
```
Khi tắt, website tự động quay về banner ảnh gốc và toàn bộ giá niêm yết gốc (`498.000đ` / `698.000đ` / `989.000đ`) trên cả Frontend, Checkout, Backend Validator và Chatbot.

---

## 3. Hướng dẫn gỡ bỏ hoàn toàn sau mùa Giáng Sinh (< 1 phút)

1. **Xóa toàn bộ thư mục & test của chiến dịch:**
   - Xóa thư mục `src/campaigns/christmas/`
   - Xóa thư mục `public/campaigns/christmas/`
   - Xóa file `tests/christmas-campaign.test.js`
2. **Xóa các khối gắn kết có đánh dấu rõ `[START/END SEASONAL CAMPAIGN: CHRISTMAS]`:**
   - `src/components/sections/Section2Hero.jsx`
   - `src/components/sections/Section3FeaturedProducts.jsx`
   - `src/hooks/useProduct.js`
   - `src/components/ui/WishlistDrawer.jsx`
   - `src/store/cartStore.js`
   - `server/apiHandler.js`
   - `server/lib/chat/knowledgeBase.js`, `liveFacts.js`, `localAdvisor.js`, `outputGuard.js`
3. **Hoàn tất:** Chạy `npm run build` và `npm test` — website chính trở về trạng thái nguyên bản 100%, không bị lỗi biến hay hỏng cấu trúc nào.
