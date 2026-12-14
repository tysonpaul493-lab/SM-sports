-- PostgreSQL Full-Text Search (GIN) and case-insensitive catalog search indexes
-- Replaces Meilisearch without external search services or elevated extension privileges.

CREATE INDEX IF NOT EXISTS "Product_fts_gin_idx"
ON "Product" USING GIN (
  (
    setweight(to_tsvector('english', coalesce("name", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("skuPrefix", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("shortDescription", '')), 'B') ||
    setweight(to_tsvector('english', coalesce("description", '')), 'C')
  )
);

CREATE INDEX IF NOT EXISTS "ProductVariant_fts_gin_idx"
ON "ProductVariant" USING GIN (
  (
    setweight(to_tsvector('english', coalesce("sku", '')), 'A') ||
    setweight(to_tsvector('english', coalesce("title", '')), 'B')
  )
);

CREATE INDEX IF NOT EXISTS "Brand_fts_gin_idx"
ON "Brand" USING GIN (to_tsvector('english', coalesce("name", '')));

CREATE INDEX IF NOT EXISTS "Category_fts_gin_idx"
ON "Category" USING GIN (to_tsvector('english', coalesce("name", '')));

CREATE INDEX IF NOT EXISTS "Product_name_lower_idx"
ON "Product" (lower("name"));

CREATE INDEX IF NOT EXISTS "ProductVariant_sku_lower_idx"
ON "ProductVariant" (lower("sku"));
