-- ==============================================================================
-- QUANNGUYENS - EXTENDED SUPABASE SCHEMA (CHỐNG MẤT DỮ LIỆU KHI RENDER SPIN-DOWN)
-- Soạn cho Quan tự chạy trên Supabase Dashboard -> SQL Editor (KHÔNG tự động chạy).
-- Kích hoạt đồng bộ từ backend bằng biến môi trường: SUPABASE_MIRROR_EXTENDED=true
-- Website: https://www.quannguyens.com
-- ==============================================================================

-- 0. Mở rộng bảng public.vouchers hiện có để hỗ trợ voucher Loyalty (cố định, hết hạn)
ALTER TABLE public.vouchers ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'percent';
ALTER TABLE public.vouchers ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.vouchers ADD COLUMN IF NOT EXISTS min_subtotal INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.vouchers ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
ALTER TABLE public.vouchers ADD COLUMN IF NOT EXISTS member_id TEXT;
ALTER TABLE public.vouchers ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'welcome';

-- 1. MARKETING_UNSUBSCRIBES (Ưu tiên pháp lý/uy tín: không gửi lại email cho người đã hủy)
CREATE TABLE IF NOT EXISTS public.marketing_unsubscribes (
  id TEXT PRIMARY KEY,
  token_hash TEXT,
  email TEXT NOT NULL,
  account_id TEXT,
  unsubscribed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_unsub_email ON public.marketing_unsubscribes(LOWER(email));
CREATE INDEX IF NOT EXISTS idx_unsub_at ON public.marketing_unsubscribes(unsubscribed_at);

-- 2. EMAIL_SUPPRESSIONS (Danh sách chặn bounce/khiếu nại bảo vệ uy tín hộp thư gửi - khớp SQLite email_suppressions)
CREATE TABLE IF NOT EXISTS public.email_suppressions (
  email_hash TEXT PRIMARY KEY,
  email_masked TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'HARD_BOUNCE',
  source TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  count INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_email_suppressions_active ON public.email_suppressions(is_active, last_seen_at);

-- 3. ADMIN_REVOKED_TOKENS (Ngăn token admin đã đăng xuất/thu hồi hoạt động lại sau spin-down)
CREATE TABLE IF NOT EXISTS public.admin_revoked_tokens (
  token TEXT PRIMARY KEY,
  revoked_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_revoked_expires ON public.admin_revoked_tokens(expires_at);

-- 4. LOYALTY_MEMBERS (Tách riêng khỏi bảng users.avatar_url khi bật SUPABASE_MIRROR_EXTENDED=true)
CREATE TABLE IF NOT EXISTS public.loyalty_members (
  id TEXT PRIMARY KEY,
  phone TEXT UNIQUE NOT NULL,
  phone_verified_at TIMESTAMPTZ,
  account_id TEXT,
  full_name TEXT NOT NULL,
  email TEXT,
  birth_day INTEGER,
  birth_month INTEGER,
  tier TEXT NOT NULL DEFAULT 'MEMBER',
  tier_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'active',
  consent_version TEXT NOT NULL DEFAULT '1.0.0',
  consent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  marketing_opt_in INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_loyalty_members_phone ON public.loyalty_members(phone);
CREATE INDEX IF NOT EXISTS idx_loyalty_members_updated ON public.loyalty_members(updated_at);

-- 5. LOYALTY_LEDGER (Sổ cái điểm thưởng chỉ thêm - append-only theo idempotency_key)
CREATE TABLE IF NOT EXISTS public.loyalty_ledger (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  type TEXT NOT NULL,
  points_delta INTEGER NOT NULL DEFAULT 0,
  spend_delta BIGINT NOT NULL DEFAULT 0,
  order_id TEXT,
  idempotency_key TEXT UNIQUE NOT NULL,
  reason TEXT,
  actor TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  meta TEXT
);
CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_member ON public.loyalty_ledger(member_id, created_at);
CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_order ON public.loyalty_ledger(order_id);

-- 6. LOYALTY_TIER_HISTORY (Lịch sử thăng/hạ hạng)
CREATE TABLE IF NOT EXISTS public.loyalty_tier_history (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  from_tier TEXT NOT NULL,
  to_tier TEXT NOT NULL,
  reason TEXT,
  actor TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_loyalty_tier_hist_member ON public.loyalty_tier_history(member_id, created_at);

-- 7. PRODUCT_REVIEWS & REVIEW_PHOTOS (khớp SQLite product_reviews)
CREATE TABLE IF NOT EXISTS public.product_reviews (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  order_id TEXT,
  item_key TEXT,
  rating INTEGER NOT NULL,
  body TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved',
  reject_reason TEXT,
  verified_purchase INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'order',
  consent_evidence TEXT,
  shop_reply TEXT,
  shop_replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  moderated_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_reviews_product ON public.product_reviews(product_id, status, created_at);

CREATE TABLE IF NOT EXISTS public.review_photos (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES public.product_reviews(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. BẬT RLS FAIL-CLOSED & CHỈ CẤP QUYỀN SERVICE_ROLE
ALTER TABLE public.marketing_unsubscribes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_revoked_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_tier_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_photos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service Role Only Unsubs" ON public.marketing_unsubscribes;
CREATE POLICY "Service Role Only Unsubs" ON public.marketing_unsubscribes FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Only Suppressions" ON public.email_suppressions;
CREATE POLICY "Service Role Only Suppressions" ON public.email_suppressions FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Only Admin Revoked" ON public.admin_revoked_tokens;
CREATE POLICY "Service Role Only Admin Revoked" ON public.admin_revoked_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Only Loyalty Members" ON public.loyalty_members;
CREATE POLICY "Service Role Only Loyalty Members" ON public.loyalty_members FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Only Loyalty Ledger" ON public.loyalty_ledger;
CREATE POLICY "Service Role Only Loyalty Ledger" ON public.loyalty_ledger FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Only Loyalty Tier History" ON public.loyalty_tier_history;
CREATE POLICY "Service Role Only Loyalty Tier History" ON public.loyalty_tier_history FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Only Product Reviews" ON public.product_reviews;
CREATE POLICY "Service Role Only Product Reviews" ON public.product_reviews FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Only Review Photos" ON public.review_photos;
CREATE POLICY "Service Role Only Review Photos" ON public.review_photos FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;


-- ==============================================================================
-- 9. BỔ SUNG (05/12/2026): Index phân trang, unique review/item, bảng Góp ý & Telegram
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_admin_revoked_at ON public.admin_revoked_tokens(revoked_at DESC, token ASC);
CREATE INDEX IF NOT EXISTS idx_loyalty_ledger_created_id ON public.loyalty_ledger(created_at ASC, id ASC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_order_item ON public.product_reviews(order_id, item_key) WHERE order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.customer_feedbacks (
  id TEXT PRIMARY KEY,
  feedback_type TEXT NOT NULL,
  customer_name TEXT,
  phone TEXT,
  email TEXT,
  order_id TEXT,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  notified_email INTEGER NOT NULL DEFAULT 0,
  notified_telegram INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_customer_feedbacks_created ON public.customer_feedbacks(created_at);

CREATE TABLE IF NOT EXISTS public.loyalty_telegram_users (
  telegram_id TEXT PRIMARY KEY,
  phone TEXT UNIQUE NOT NULL,
  username TEXT,
  first_name TEXT,
  last_name TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

ALTER TABLE public.customer_feedbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_telegram_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service Role Only Customer Feedbacks" ON public.customer_feedbacks;
CREATE POLICY "Service Role Only Customer Feedbacks" ON public.customer_feedbacks FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service Role Only Telegram Users" ON public.loyalty_telegram_users;
CREATE POLICY "Service Role Only Telegram Users" ON public.loyalty_telegram_users FOR ALL TO service_role USING (true) WITH CHECK (true);

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, service_role;
