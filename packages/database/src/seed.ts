import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';
import { closePool, createDrizzleClient, createPool } from './client';
import { ensureRbacAndSettings } from './rbac-seed';
import {
  articles,
  banners,
  brands,
  categories,
  inventory,
  productImages,
  products,
  productVariants,
  stockMovements,
  suppliers,
  testimonials,
} from './schema/index';
import {
  SEED_ARTICLES,
  SEED_BANNERS,
  SEED_BRANDS,
  SEED_CATEGORY_TREE,
  SEED_PRODUCTS,
  SEED_SUPPLIERS,
  SEED_TESTIMONIALS,
} from './seed-catalog';

dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

async function seedDatabase(): Promise<void> {
  const pool = createPool();
  const db = createDrizzleClient(pool);

  try {
    console.log('[db:seed] Ensuring RBAC roles, permissions, and StoreSettings...');
    await ensureRbacAndSettings(db);

    const isProd = process.env.NODE_ENV === 'production';
    if (isProd && !process.argv.includes('--catalog-only')) {
      console.log(
        '[db:seed] Production mode detected: RBAC & settings initialized. Demo content skipped unless --catalog-only is supplied.',
      );
      return;
    }

    await db.transaction(async (tx) => {
      const categorySlugToId = new Map<string, string>();
      for (let i = 0; i < SEED_CATEGORY_TREE.length; i++) {
        const node = SEED_CATEGORY_TREE[i]!;
        let parent = await tx.query.categories.findFirst({
          where: eq(categories.slug, node.slug),
        });
        if (!parent) {
          const [inserted] = await tx
            .insert(categories)
            .values({
              name: node.name,
              slug: node.slug,
              description: node.description,
              icon: node.icon,
              imageUrl: node.imageUrl,
              sortOrder: i + 1,
              isFeatured: node.isFeatured,
              isActive: true,
            })
            .returning();
          parent = inserted;
        }
        if (!parent) continue;
        categorySlugToId.set(node.slug, parent.id);

        for (let j = 0; j < node.children.length; j++) {
          const child = node.children[j]!;
          let childRow = await tx.query.categories.findFirst({
            where: eq(categories.slug, child.slug),
          });
          if (!childRow) {
            const [insertedChild] = await tx
              .insert(categories)
              .values({
                name: child.name,
                slug: child.slug,
                parentId: parent.id,
                sortOrder: j + 1,
                isFeatured: false,
                isActive: true,
              })
              .returning();
            childRow = insertedChild;
          }
          if (childRow) categorySlugToId.set(child.slug, childRow.id);
        }
      }

      const brandSlugToId = new Map<string, string>();
      for (const b of SEED_BRANDS) {
        let brandRow = await tx.query.brands.findFirst({
          where: eq(brands.slug, b.slug),
        });
        if (!brandRow) {
          const [inserted] = await tx
            .insert(brands)
            .values({
              name: b.name,
              slug: b.slug,
              country: b.country,
              description: b.description,
              isFeatured: b.isFeatured,
              isActive: true,
            })
            .returning();
          brandRow = inserted;
        }
        if (brandRow) brandSlugToId.set(b.slug, brandRow.id);
      }

      for (const p of SEED_PRODUCTS) {
        const categoryId = categorySlugToId.get(p.categorySlug);
        const brandId = brandSlugToId.get(p.brandSlug);
        if (!categoryId || !brandId) {
          throw new Error(
            `Missing category (${p.categorySlug}) or brand (${p.brandSlug}) for ${p.slug}`,
          );
        }

        let productRow = await tx.query.products.findFirst({
          where: eq(products.slug, p.slug),
        });

        if (!productRow) {
          const [insertedProd] = await tx
            .insert(products)
            .values({
              name: p.name,
              slug: p.slug,
              skuPrefix: p.skuPrefix,
              shortDescription: p.shortDescription,
              description: p.description,
              specifications: p.specifications,
              sizeGuide: p.sizeGuide ?? null,
              warrantyInfo: p.warrantyInfo ?? null,
              videoUrl: p.videoUrl ?? null,
              categoryId,
              brandId,
              mrpPaise: p.mrpPaise,
              pricePaise: p.pricePaise,
              costPricePaise: p.costPricePaise,
              gstRateBps: p.gstRateBps,
              hsnCode: p.hsnCode,
              weightGrams: p.weightGrams,
              isFeatured: p.isFeatured,
              isBestSeller: p.isBestSeller,
              isTrending: p.isTrending,
              isNewArrival: p.isNewArrival,
              status: 'PUBLISHED',
              metaTitle: `${p.name} | SM Sports`,
              metaDescription: p.shortDescription,
            })
            .returning();
          productRow = insertedProd;
        }
        if (!productRow) continue;

        const existingImages = await tx
          .select({ id: productImages.id })
          .from(productImages)
          .where(eq(productImages.productId, productRow.id));
        if (existingImages.length === 0 && p.images.length > 0) {
          await tx.insert(productImages).values(
            p.images.map((url, idx) => ({
              productId: productRow!.id,
              url,
              altText: `${p.name} — view ${idx + 1}`,
              sortOrder: idx,
              isPrimary: idx === 0,
            })),
          );
        }

        for (const v of p.variants) {
          let variantRow = await tx.query.productVariants.findFirst({
            where: eq(productVariants.sku, v.sku),
          });
          if (!variantRow) {
            const [insertedVar] = await tx
              .insert(productVariants)
              .values({
                productId: productRow.id,
                sku: v.sku,
                title: v.title,
                size: v.size ?? null,
                color: v.color ?? null,
                colorHex: v.colorHex ?? null,
                weight: v.weight ?? null,
                mrpPaise: v.mrpPaise,
                pricePaise: v.pricePaise,
                costPricePaise: v.costPricePaise,
                isActive: true,
              })
              .returning();
            variantRow = insertedVar;
          }
          if (!variantRow) continue;

          let invRow = await tx.query.inventory.findFirst({
            where: eq(inventory.variantId, variantRow.id),
          });
          if (!invRow) {
            const [insertedInv] = await tx
              .insert(inventory)
              .values({
                variantId: variantRow.id,
                quantityOnHand: v.stock,
                quantityReserved: 0,
                quantityDamaged: 0,
                lowStockThreshold: 5,
                reorderPoint: 10,
                warehouseLocation: 'WH-MUM-01',
              })
              .returning();
            invRow = insertedInv;

            if (invRow && v.stock > 0) {
              await tx.insert(stockMovements).values({
                variantId: variantRow.id,
                inventoryId: invRow.id,
                type: 'STOCK_IN',
                quantityDelta: v.stock,
                balanceAfter: v.stock,
                referenceType: 'SEED_OPENING',
                reason: 'Initial catalog opening stock',
              });
            }
          }
        }
      }

      for (const s of SEED_SUPPLIERS) {
        const existing = await tx.query.suppliers.findFirst({
          where: eq(suppliers.code, s.code),
        });
        if (!existing) {
          await tx.insert(suppliers).values(s);
        }
      }

      const existingBanners = await tx.select({ id: banners.id }).from(banners);
      if (existingBanners.length === 0) {
        await tx.insert(banners).values(
          SEED_BANNERS.map((b) => ({
            id: b.id,
            title: b.title,
            subtitle: b.subtitle,
            badgeText: b.badgeText,
            ctaText: b.ctaText,
            ctaLink: b.ctaLink,
            imageUrl: b.imageUrl,
            placement: b.placement,
            sortOrder: b.sortOrder,
            isActive: true,
          })),
        );
      }

      for (const a of SEED_ARTICLES) {
        const existing = await tx.query.articles.findFirst({
          where: eq(articles.slug, a.slug),
        });
        if (!existing) {
          await tx.insert(articles).values({
            title: a.title,
            slug: a.slug,
            excerpt: a.excerpt,
            content: a.content,
            coverImage: a.coverImage,
            categoryTag: a.categoryTag,
            authorName: a.authorName,
            readMinutes: a.readMinutes,
            publishedAt: new Date(a.publishedAt),
            isPublished: true,
          });
        }
      }

      const existingTestimonials = await tx.select({ id: testimonials.id }).from(testimonials);
      if (existingTestimonials.length === 0) {
        await tx.insert(testimonials).values(
          SEED_TESTIMONIALS.map((t, idx) => ({
            authorName: t.authorName,
            authorRole: t.authorRole,
            sport: t.sport,
            quote: t.quote,
            rating: t.rating,
            sortOrder: idx + 1,
            isActive: true,
          })),
        );
      }
    });

    console.log('[db:seed] SM Sports PostgreSQL catalog, RBAC, and CMS seeded cleanly.');
  } finally {
    await pool.end();
    await closePool();
  }
}

seedDatabase().catch((err) => {
  console.error('[db:seed] Failed:', err);
  process.exit(1);
});
