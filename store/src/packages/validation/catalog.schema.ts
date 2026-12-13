import { z } from 'zod';

export const productVariantSchema = z.object({
  id: z.string().optional(),
  sku: z.string().trim().min(3, 'SKU is required').max(64),
  title: z.string().trim().min(1, 'Variant title is required').max(120),
  size: z.string().trim().max(40).optional().nullable(),
  color: z.string().trim().max(40).optional().nullable(),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color hex must be #RRGGBB')
    .optional()
    .nullable(),
  weight: z.string().trim().max(40).optional().nullable(),
  mrpPaise: z.number().int().positive('MRP must be greater than 0'),
  pricePaise: z.number().int().positive('Selling price must be greater than 0'),
  costPricePaise: z.number().int().nonnegative().default(0),
  initialStock: z.number().int().nonnegative().default(0),
  lowStockThreshold: z.number().int().nonnegative().default(5),
  imageUrl: z.string().trim().optional().nullable(),
  isActive: z.boolean().default(true),
});

export const productSchema = z.object({
  name: z.string().trim().min(3, 'Product name is required').max(180),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(200)
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
  skuPrefix: z.string().trim().min(2).max(32),
  shortDescription: z.string().trim().min(10).max(300),
  description: z.string().trim().min(20),
  categoryId: z.string().min(1, 'Category is required'),
  brandId: z.string().min(1, 'Brand is required'),
  mrpPaise: z.number().int().positive(),
  pricePaise: z.number().int().positive(),
  costPricePaise: z.number().int().nonnegative().default(0),
  gstRateBps: z.number().int().min(0).max(2800).default(1800),
  hsnCode: z.string().trim().min(4).max(12).default('9506'),
  weightGrams: z.number().int().positive().default(500),
  warrantyInfo: z.string().trim().max(300).optional().nullable(),
  videoUrl: z.string().trim().url().optional().nullable().or(z.literal('')),
  specifications: z.record(z.string(), z.string()).default({}),
  sizeGuide: z
    .array(
      z.object({
        size: z.string(),
        chestOrLength: z.string(),
        waistOrWidth: z.string(),
        fitNote: z.string().optional(),
      }),
    )
    .optional()
    .nullable(),
  isFeatured: z.boolean().default(false),
  isTrending: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isNewArrival: z.boolean().default(true),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('PUBLISHED'),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().max(500).optional().nullable(),
  imageUrl: z.string().trim().optional().nullable(),
  icon: z.string().trim().max(40).optional().nullable(),
  parentId: z.string().optional().nullable(),
  sortOrder: z.number().int().default(0),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const brandSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9-]+$/),
  description: z.string().trim().max(500).optional().nullable(),
  logoUrl: z.string().trim().optional().nullable(),
  country: z.string().trim().max(60).optional().nullable(),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export type ProductInput = z.infer<typeof productSchema>;
export type ProductVariantInput = z.infer<typeof productVariantSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type BrandInput = z.infer<typeof brandSchema>;
