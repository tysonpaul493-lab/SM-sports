import { Global, Injectable, Logger, Module, OnModuleInit } from '@nestjs/common';
import type { Meilisearch, Index } from 'meilisearch';
import { PrismaService } from '../prisma/prisma.module';

export interface ProductSearchDocument {
  id: string;
  name: string;
  slug: string;
  skuPrefix: string;
  shortDescription: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  pricePaise: number;
  mrpPaise: number;
  ratingAvg: number;
  reviewCount: number;
  isFeatured: boolean;
  isTrending: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  inStock: boolean;
  sizes: string[];
  colors: string[];
  imageUrl: string | null;
  createdAtTimestamp: number;
}

@Injectable()
export class SearchService implements OnModuleInit {
  private readonly logger = new Logger(SearchService.name);
  private client: Meilisearch | null = null;
  private indexName = 'products';
  private isConfigured = false;

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    if (process.env.DISABLE_MEILISEARCH === 'true') {
      this.logger.log('Meilisearch disabled via DISABLE_MEILISEARCH; using PostgreSQL search fallback.');
      return;
    }
    const host = process.env.MEILISEARCH_HOST?.trim();
    if (host) {
      let mod: typeof import('meilisearch');
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        mod = require('meilisearch') as typeof import('meilisearch');
      } catch {
        mod = await (Function('return import("meilisearch")')() as Promise<
          typeof import('meilisearch')
        >);
      }
      this.client = new mod.Meilisearch({
        host,
        apiKey: process.env.MEILISEARCH_API_KEY || undefined,
      });
    }
    await this.ensureIndexSettings();
  }

  private getIndex(): Index<ProductSearchDocument> | null {
    return this.client ? this.client.index<ProductSearchDocument>(this.indexName) : null;
  }

  async ensureIndexSettings(): Promise<void> {
    const index = this.getIndex();
    if (!index) return;

    try {
      await index.updateSettings({
        searchableAttributes: [
          'name',
          'brandName',
          'categoryName',
          'shortDescription',
          'skuPrefix',
        ],
        filterableAttributes: [
          'categorySlug',
          'brandSlug',
          'pricePaise',
          'ratingAvg',
          'inStock',
          'sizes',
          'colors',
          'isFeatured',
          'isTrending',
          'isBestSeller',
          'isNewArrival',
        ],
        sortableAttributes: [
          'pricePaise',
          'ratingAvg',
          'createdAtTimestamp',
          'reviewCount',
        ],
      });
      this.isConfigured = true;
      const stats = await index.getStats();
      if (stats.numberOfDocuments === 0) {
        await this.reindexAllProducts();
      }
      this.logger.log('Meilisearch products index configured');
    } catch (err) {
      this.logger.warn(
        `Meilisearch index configuration deferred: ${(err as Error).message}`,
      );
    }
  }

  async reindexAllProducts(): Promise<{ indexed: number }> {
    const index = this.getIndex();
    const products = await this.prisma.product.findMany({
      where: { status: 'PUBLISHED' },
      include: {
        category: { include: { parent: true } },
        brand: true,
        images: { orderBy: { sortOrder: 'asc' } },
        variants: {
          where: { isActive: true },
          include: { inventory: true },
        },
      },
    });

    if (!index) return { indexed: 0 };

    const docs: ProductSearchDocument[] = products.map((p) => {
      const sizes = Array.from(
        new Set(p.variants.map((v) => v.size).filter((s): s is string => Boolean(s))),
      );
      const colors = Array.from(
        new Set(p.variants.map((v) => v.color).filter((c): c is string => Boolean(c))),
      );
      const totalAvail = p.variants.reduce((sum, v) => {
        const inv = v.inventory;
        if (!inv) return sum;
        return sum + Math.max(0, inv.quantityOnHand - inv.quantityReserved);
      }, 0);

      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        skuPrefix: p.skuPrefix,
        shortDescription: p.shortDescription,
        categoryId: p.categoryId,
        categoryName: p.category.name,
        categorySlug: p.category.slug,
        brandId: p.brandId,
        brandName: p.brand.name,
        brandSlug: p.brand.slug,
        pricePaise: p.pricePaise,
        mrpPaise: p.mrpPaise,
        ratingAvg: p.ratingAvg,
        reviewCount: p.reviewCount,
        isFeatured: p.isFeatured,
        isTrending: p.isTrending,
        isBestSeller: p.isBestSeller,
        isNewArrival: p.isNewArrival,
        inStock: totalAvail > 0,
        sizes,
        colors,
        imageUrl: p.images[0]?.url ?? null,
        createdAtTimestamp: p.createdAt.getTime(),
      };
    });

    if (docs.length > 0) {
      await index.addDocuments(docs);
    }
    return { indexed: docs.length };
  }

  async syncProduct(productId: string): Promise<void> {
    const index = this.getIndex();
    if (!index) return;
    try {
      const p = await this.prisma.product.findUnique({
        where: { id: productId },
        include: {
          category: true,
          brand: true,
          images: { orderBy: { sortOrder: 'asc' } },
          variants: { where: { isActive: true }, include: { inventory: true } },
        },
      });
      if (!p || p.status !== 'PUBLISHED') {
        await index.deleteDocument(productId);
        return;
      }
      const totalAvail = p.variants.reduce(
        (sum, v) =>
          sum +
          Math.max(
            0,
            (v.inventory?.quantityOnHand ?? 0) - (v.inventory?.quantityReserved ?? 0),
          ),
        0,
      );
      await index.addDocuments([
        {
          id: p.id,
          name: p.name,
          slug: p.slug,
          skuPrefix: p.skuPrefix,
          shortDescription: p.shortDescription,
          categoryId: p.categoryId,
          categoryName: p.category.name,
          categorySlug: p.category.slug,
          brandId: p.brandId,
          brandName: p.brand.name,
          brandSlug: p.brand.slug,
          pricePaise: p.pricePaise,
          mrpPaise: p.mrpPaise,
          ratingAvg: p.ratingAvg,
          reviewCount: p.reviewCount,
          isFeatured: p.isFeatured,
          isTrending: p.isTrending,
          isBestSeller: p.isBestSeller,
          isNewArrival: p.isNewArrival,
          inStock: totalAvail > 0,
          sizes: Array.from(
            new Set(p.variants.map((v) => v.size).filter((s): s is string => Boolean(s))),
          ),
          colors: Array.from(
            new Set(p.variants.map((v) => v.color).filter((c): c is string => Boolean(c))),
          ),
          imageUrl: p.images[0]?.url ?? null,
          createdAtTimestamp: p.createdAt.getTime(),
        },
      ]);
    } catch (err) {
      this.logger.warn(`Failed to sync product ${productId} to Meilisearch: ${(err as Error).message}`);
    }
  }

  async autocomplete(query: string, limit = 8) {
    const trimmed = query.trim();
    if (!trimmed) {
      return { products: [], categories: [], brands: [] };
    }

    const index = this.getIndex();
    if (index && this.isConfigured) {
      try {
        const [searchRes, categories, brands] = await Promise.all([
          index.search(trimmed, { limit }),
          this.prisma.category.findMany({
            where: { isActive: true, name: { contains: trimmed, mode: 'insensitive' } },
            select: { id: true, name: true, slug: true },
            take: 5,
          }),
          this.prisma.brand.findMany({
            where: { isActive: true, name: { contains: trimmed, mode: 'insensitive' } },
            select: { id: true, name: true, slug: true },
            take: 5,
          }),
        ]);
        if (searchRes.hits.length > 0) {
          return {
            products: searchRes.hits,
            categories,
            brands,
          };
        }
      } catch {
        // Fallback to PostgreSQL below
      }
    }

    const [products, categories, brands] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          status: 'PUBLISHED',
          OR: [
            { name: { contains: trimmed, mode: 'insensitive' } },
            { shortDescription: { contains: trimmed, mode: 'insensitive' } },
            { brand: { name: { contains: trimmed, mode: 'insensitive' } } },
            { category: { name: { contains: trimmed, mode: 'insensitive' } } },
          ],
        },
        include: {
          category: { select: { name: true, slug: true } },
          brand: { select: { name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        },
        take: limit,
      }),
      this.prisma.category.findMany({
        where: { isActive: true, name: { contains: trimmed, mode: 'insensitive' } },
        select: { id: true, name: true, slug: true },
        take: 5,
      }),
      this.prisma.brand.findMany({
        where: { isActive: true, name: { contains: trimmed, mode: 'insensitive' } },
        select: { id: true, name: true, slug: true },
        take: 5,
      }),
    ]);

    return {
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        pricePaise: p.pricePaise,
        mrpPaise: p.mrpPaise,
        categoryName: p.category.name,
        brandName: p.brand.name,
        imageUrl: p.images[0]?.url ?? null,
      })),
      categories,
      brands,
    };
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      const h = await this.client.health();
      return h.status === 'available';
    } catch {
      return false;
    }
  }

  async status(): Promise<'up' | 'down' | 'disabled'> {
    if (!process.env.MEILISEARCH_HOST?.trim() || !this.client) return 'disabled';
    return (await this.ping()) ? 'up' : 'down';
  }
}

@Global()
@Module({
  providers: [SearchService],
  exports: [SearchService],
})
export class SearchModule {}
