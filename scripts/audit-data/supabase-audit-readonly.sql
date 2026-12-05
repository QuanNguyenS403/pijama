-- ==============================================================================
-- QUANNGUYENS - TRUY VẤN CHẨN ĐOÁN SUPABASE (CHỈ ĐỌC / READ-ONLY)
-- Dành cho Quan chạy thủ công trên Supabase SQL Editor để kiểm tra dữ liệu thật.
-- Tuyệt đối KHÔNG chứa INSERT / UPDATE / DELETE.
-- ==============================================================================

-- 1. Kiểm tra tổng số bản ghi trên 3 bảng cốt lõi (so với ngưỡng phân trang 1000)
SELECT 'users' AS table_name, COUNT(*) AS row_count FROM public.users
UNION ALL
SELECT 'orders', COUNT(*) FROM public.orders
UNION ALL
SELECT 'vouchers', COUNT(*) FROM public.vouchers;

-- 2. Kiểm tra đơn hàng test / giá bất thường / tổng tiền âm
SELECT order_id, order_status, payment_status, subtotal, discount_amount, shipping_fee, total, created_at
FROM public.orders
WHERE order_id ~* '^(TEST-|QNS-ADV-|QNS-REPRO-|QNS-TR)'
   OR total < 0
   OR subtotal < 0
   OR discount_amount > subtotal
ORDER BY created_at DESC
LIMIT 50;

-- 3. Kiểm tra tài khoản trùng email (case-insensitive) hoặc thiếu full_name
SELECT LOWER(email) AS normalized_email, COUNT(*) AS duplicates
FROM public.users
WHERE email IS NOT NULL AND TRIM(email) <> ''
GROUP BY LOWER(email)
HAVING COUNT(*) > 1;

-- 4. Kiểm tra hội viên Loyalty lưu tạm trong bảng users (role = 'loyalty_member')
SELECT COUNT(*) AS loyalty_member_rows_in_users
FROM public.users
WHERE role = 'loyalty_member';

-- 5. Kiểm tra voucher có trùng code hoặc giảm giá bất thường (> 100% hoặc < 0%)
SELECT code, account_id, discount_percent, freeship, used, order_id, created_at
FROM public.vouchers
WHERE discount_percent < 0 OR discount_percent > 100
LIMIT 50;

-- 6. Kiểm tra dung lượng sử dụng trên Supabase Free (giới hạn 500 MB)
SELECT
  relname AS table_name,
  pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
  pg_total_relation_size(relid) AS total_bytes,
  n_live_tup AS estimated_rows
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(relid) DESC;
