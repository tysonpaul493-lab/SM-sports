import { Global, Injectable, Module } from '@nestjs/common';
import {
  and,
  brands,
  categories,
  eq,
  ilike,
  or,
  productImages,
  products,
  productVariants,
  sql,
} from '@sm-sports/database';
import { DrizzleService } from '../drizzle/drizzle.module';

@Injectable()
export class DatabaseSearchService {
  constructor(private readonly drizzle: DrizzleService) {}

  async autocomplete(rawQuery: string, limit = 8) {
    const q = rawQuery.trim();
    if (!q) {
      return { products: [], categories: [], brands: [] };
    }
    const maxItems = Math.min(15, Math.max(1, Number(limit) || 8));
    const pattern = `%${q}%`;

    const rankExpr = sql<number>`COALESCE(
      ts_rank(
        setweight(to_tsvector('english', coalesce(${products.name}, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(${products.skuPrefix}, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(${products.shortDescription}, '')), 'B'),
        plainto_tsquery('english', ${q})
      ), 0
    )`;

    const matchedProducts = await this.drizzle.db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        skuPrefix: products.skuPrefix,
        pricePaise: products.pricePaise,
        mrpPaise: products.mrpPaise,
        brandName: brands.name,
        categoryName: categories.name,
        rank: rankExpr,
      })
      .from(products)
      .innerJoin(brands, eq(products.brandId, brands.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(
        and(
          eq(products.status, 'PUBLISHED'),
          or(
            ilike(products.name, pattern),
            ilike(products.skuPrefix, pattern),
            ilike(products.shortDescription, pattern),
            ilike(brands.name, pattern),
            ilike(categories.name, pattern),
            sql`EXISTS (
              SELECT 1 FROM "ProductVariant" pv
              WHERE pv."productId" = ${products.id}
                AND pv."isActive" = true
                AND (pv."sku" ILIKE ${pattern} OR pv."title" ILIKE ${pattern})
            )`,
          ),
        ),
      )
      .orderBy(sql`${rankExpr} DESC, ${products.isBestSeller} DESC, ${products.ratingAvg} DESC`)
      .limit(maxItems);

    const productIds = matchedProducts.map((p) => p.id);
    const primaryImages = new Map<string, string>();
    if (productIds.length > 0) {
      const imgs = await this.drizzle.db
        .select({
          productId: productImages.productId,
          url: productImages.url,
          sortOrder: productImages.sortOrder,
        })
        .from(productImages)
        .where(
          sql`${productImages.productId} IN (${sql.join(
            productIds.map((id) => sql`${id}`),
            sql`, `,
          )})`,
        )
        .orderBy(productImages.sortOrder);

      for (const img of imgs) {
        if (!primaryImages.has(img.productId)) {
          primaryImages.set(img.productId, img.url);
        }
      }
    }

    const [matchedCategories, matchedBrands] = await Promise.all([
      this.drizzle.db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          imageUrl: categories.imageUrl,
        })
        .from(categories)
        .where(and(eq(categories.isActive, true), ilike(categories.name, pattern)))
        .limit(4),
      this.drizzle.db
        .select({
          id: brands.id,
          name: brands.name,
          slug: brands.slug,
          logoUrl: brands.logoUrl,
        })
        .from(brands)
        .where(and(eq(brands.isActive, true), ilike(brands.name, pattern)))
        .limit(4),
    ]);

    return {
      products: matchedProducts.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        skuPrefix: p.skuPrefix,
        pricePaise: p.pricePaise,
        mrpPaise: p.mrpPaise,
        brandName: p.brandName,
        categoryName: p.categoryName,
        imageUrl: primaryImages.get(p.id) ?? null,
      })),
      categories: matchedCategories,
      brands: matchedBrands,
    };
  }
}

@Global()
@Module({
  providers: [DatabaseSearchService],
  exports: [DatabaseSearchService],
})
export class DatabaseSearchModule {}
