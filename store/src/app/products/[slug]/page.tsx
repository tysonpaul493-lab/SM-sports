import { notFound } from 'next/navigation';
import {
  ProductDetailClient,
  type ProductDetailData,
} from '@/components/product/product-detail-client';
import { serverFetch } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function ProductPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const product = await serverFetch<ProductDetailData>(`/products/${slug}`, {
    noStore: true,
  });

  if (!product) {
    notFound();
  }

  return <ProductDetailClient product={product} />;
}
