-- ShopiGo, phase 2. À exécuter dans la base de la boutique avant le déploiement.
BEGIN;
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS category varchar(60),
  ADD COLUMN IF NOT EXISTS gallery text[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(gallery) <= 5),
  ADD COLUMN IF NOT EXISTS compare_at numeric(10,2)
    CHECK (compare_at IS NULL OR compare_at > price);
COMMIT;
SELECT column_name FROM information_schema.columns
WHERE table_schema = current_schema() AND table_name = 'products'
AND column_name IN ('category','gallery','compare_at') ORDER BY column_name;
