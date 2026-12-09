import type { Metadata } from 'next';
import { catalogState } from '@/lib/catalog';
import { isDemoMode } from '@/lib/demo-mode';
import { serviceClient } from '@/lib/supabase/server';
import { ProductReviews, type Reviews } from '@/components/product-reviews';
import { notFound, permanentRedirect } from 'next/navigation';
import { productPath } from '@/types/commerce';
import { ProductDetail } from '@/components/products';
import Link from 'next/link';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ sku: string }>;
}): Promise<Metadata> {
  const { sku } = await params;
  const { products } = await catalogState();
  const product = products.find(
    (item) => item.sku === sku || item.slug === sku || item.aliases?.includes(sku),
  );
  if (!product) return { title: 'Product', robots: { index: false, follow: false } };
  const path = productPath(product);
  return {
    title: product.attributes?.seoTitle || product.name,
    description: product.attributes?.seoDescription || product.description.slice(0, 160),
    alternates: { canonical: path },
    openGraph: {
      title: product.name,
      description: product.description.slice(0, 160),
      images: product.attributes?.ogImage
        ? [product.attributes.ogImage]
        : product.images.slice(0, 1),
    },
    robots: isDemoMode() ? { index: false, follow: false } : undefined,
  };
}
export default async function ProductPage({ params }: { params: Promise<{ sku: string }> }) {
  const { sku } = await params;
  const { products } = await catalogState();
  const product = products.find(
    (item) => item.sku === sku || item.slug === sku || item.aliases?.includes(sku),
  );
  if (!product) notFound();
  if ((product.slug && product.slug !== sku) || (!product.slug && product.sku !== sku))
    permanentRedirect(productPath(product));
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const url = new URL(productPath(product), base).href;
  const reviews: Reviews | null = isDemoMode()
    ? null
    : await serviceClient()
        .rpc('store_product_reviews', { p_sku: product.sku })
        .then(({ data, error }) => (error ? null : (data as Reviews)));
  const structured = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Product',
        name: product.name,
        sku: product.sku,
        url,
        description: product.description,
        image: product.images,
        brand: { '@type': 'Brand', name: product.attributes?.brand || 'Smoke & Stereo' },
        aggregateRating: reviews?.count
          ? { '@type': 'AggregateRating', ratingValue: reviews.average, reviewCount: reviews.count }
          : undefined,
        offers: product.variants.map((variant) => ({
          '@type': 'Offer',
          sku: variant.sku,
          priceCurrency: 'INR',
          url,
          price: (variant.price / 100).toFixed(2),
          availability: 'https://schema.org/' + (variant.available ? 'InStock' : 'OutOfStock'),
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Shop', item: new URL('/shop', base).href },
          { '@type': 'ListItem', position: 2, name: product.name, item: url },
        ],
      },
    ],
  };
  return (
    <div className="page-content">
      {!isDemoMode() && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structured).replaceAll('<', '\\u003c'),
          }}
        />
      )}
      <div className="small muted" style={{ paddingTop: 25 }}>
        <Link href="/shop">THE ROTATION</Link> / {product.name}
      </div>
      <ProductDetail product={product} />
      {reviews && <ProductReviews sku={product.sku} reviews={reviews} />}
    </div>
  );
}
