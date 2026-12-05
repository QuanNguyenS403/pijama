-- ==============================================================================
-- QUANNGUYENS - TỐI ƯU HIỆU NĂNG & DUNG LƯỢNG SUPABASE FREE TIER (500 MB)
-- Soạn cho Quan tự chạy trên Supabase Dashboard -> SQL Editor (KHÔNG tự động chạy).
-- ==============================================================================

-- 1. Index bổ sung phục vụ phân trang ổn định .order('updated_at').order('id').range()
CREATE INDEX IF NOT EXISTS idx_orders_updated_id ON public.orders(updated_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_orders_status_payment ON public.orders(order_status, payment_status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_updated_id ON public.users(updated_at ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_vouchers_created_code ON public.vouchers(created_at ASC, code ASC);

-- 2. Trigger tự động cập nhật cột updated_at khi UPDATE hàng
CREATE OR REPLACE FUNCTION public.qns_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Chỉ tự gán NOW() khi ứng dụng không tự cung cấp updated_at mới (giữ timestamp lịch sử khi di trú)
  IF NEW.updated_at IS NOT DISTINCT FROM OLD.updated_at THEN
    NEW.updated_at = NOW();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_touch_updated_at ON public.orders;
CREATE TRIGGER trg_orders_touch_updated_at
  BEFORE UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.qns_touch_updated_at();

DROP TRIGGER IF EXISTS trg_users_touch_updated_at ON public.users;
CREATE TRIGGER trg_users_touch_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.qns_touch_updated_at();

-- 3. Kiểm tra dung lượng thực tế so với giới hạn 500 MB của Supabase Free
-- (Chạy câu SELECT dưới đây trong SQL Editor để theo dõi dung lượng các bảng)
SELECT
  relname AS table_name,
  pg_size_pretty(pg_total_relation_size(relid)) AS total_size,
  pg_total_relation_size(relid) AS total_bytes,
  n_live_tup AS estimated_rows
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(relid) DESC;

-- 4. Gợi ý kiểm tra bảng chiếm dung lượng bất thường (ví dụ base64 ảnh chứng từ trong metadata->rawOrder):
-- SELECT COUNT(*) AS orders_with_inline_base64,
--        pg_size_pretty(SUM(pg_column_size(metadata))) AS total_metadata_size
-- FROM public.orders
-- WHERE metadata->'rawOrder' ? 'paymentProofBackup' OR metadata::text LIKE '%data:image%';
