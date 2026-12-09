import type { MetadataRoute } from 'next';
import { catalogState } from '@/lib/catalog';
import { isDemoMode } from '@/lib/demo-mode';
import { productPath } from '@/types/commerce';
import { publishedCollections } from '@/lib/collections';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const publicPages = ['', '/shop', '/new-drops', '/collections', '/culture', '/about', '/contact'];
  const [catalog, collections] = await Promise.all([
    isDemoMode() ? { products: [] } : catalogState(),
    publishedCollections(),
  ]);
  return [
    ...publicPages,
    ...catalog.products.map(productPath),
    ...collections.map((row) => '/collections/' + row.slug),
  ].map((path) => ({ url: new URL(path || '/', base).href }));
}
