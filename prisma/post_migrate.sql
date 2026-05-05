CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_users_email_active
  ON users(email)
  WHERE email IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_users_phone_active
  ON users(phone)
  WHERE phone IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_categories_slug_active
  ON categories(slug)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_brands_slug_active
  ON brands(slug)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_products_slug_active
  ON products(slug)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_products_sku_active
  ON products(sku)
  WHERE sku IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_product_variants_sku_active
  ON product_variants(sku)
  WHERE sku IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_warehouses_code_active
  ON warehouses(code)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_customers_email_active
  ON customers(email)
  WHERE email IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_customers_phone_active
  ON customers(phone)
  WHERE phone IS NOT NULL AND deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_coupons_code_active
  ON coupons(code)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_blog_posts_slug_active
  ON blog_posts(slug)
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_payments_provider_transaction
  ON payments(provider, transaction_id)
  WHERE transaction_id IS NOT NULL;

ALTER TABLE inventory
  ADD CONSTRAINT inventory_quantity_non_negative
  CHECK (quantity_on_hand >= 0 AND quantity_reserved >= 0 AND reorder_level >= 0);

ALTER TABLE inventory
  ADD CONSTRAINT inventory_reserved_not_above_stock
  CHECK (quantity_reserved <= quantity_on_hand);

ALTER TABLE cart_items
  ADD CONSTRAINT cart_items_quantity_positive
  CHECK (quantity > 0);

ALTER TABLE order_items
  ADD CONSTRAINT order_items_quantity_positive
  CHECK (quantity > 0);

ALTER TABLE reviews
  ADD CONSTRAINT reviews_rating_between_1_and_5
  CHECK (rating BETWEEN 1 AND 5);

-- Cleanup expired/revoked refresh tokens index
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_cleanup
  ON refresh_tokens(expires_at)
  WHERE revoked_at IS NULL;
