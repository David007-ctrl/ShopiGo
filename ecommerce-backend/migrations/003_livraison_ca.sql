BEGIN;
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS shipping_cents integer CHECK (shipping_cents >= 0),
  ADD COLUMN IF NOT EXISTS shipping_address jsonb CHECK (shipping_address->>'country' = 'CA'),
  ADD COLUMN IF NOT EXISTS shipping_status text CHECK (shipping_status IN ('preparing','shipped','delivered')),
  ADD COLUMN IF NOT EXISTS shipping_tracking varchar(100);
COMMIT;
SELECT column_name FROM information_schema.columns
WHERE table_schema = current_schema() AND table_name = 'orders'
AND column_name IN ('shipping_cents','shipping_address','shipping_status','shipping_tracking')
ORDER BY column_name;
