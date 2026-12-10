import 'server-only';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import type { Product, Variant } from '@/types/commerce';
import { configured, serviceClient } from './supabase/server';
import { isDemoMode } from './demo-mode';
import { demoProducts } from './demo/catalog';

type CatalogueRow = {
  sku: string;
  name: string;
  description: string;
  images: { url: string; alt: string }[];
  featured: boolean;
  fabric: string;
  fit: string;
  size_guide: string;
  created_at: string;
  category: string | null;
  slug?: string | null;
  aliases?: string[];
  compare_at_paise?: number | null;
  attributes?: Product['attributes'];
  collections: string[];
  variants: (Omit<Variant, 'stock'> & { stock: number | null })[];
};
export function catalogueProduct(row: CatalogueRow): Product {
  return {
    sku: row.sku,
    slug: row.slug,
    aliases: row.aliases,
    compareAt: row.compare_at_paise,
    attributes: row.attributes,
    name: row.name,
    description: row.description,
    images: row.images.map(({ url }) => url),
    imageAlts: row.images.map(({ alt }) => alt),
    featured: row.featured,
    fabric: row.fabric,
    fit: row.fit,
    sizeGuide: row.size_guide,
    createdAt: row.created_at,
    category: row.category ?? undefined,
    collections: row.collections,
    variants: row.variants.map((variant) => ({ ...variant, stock: variant.stock ?? undefined })),
  };
}
async function fetchProducts() {
  const db = serviceClient();
  const products: Product[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await db.rpc('published_catalogue', { p_offset: offset });
    if (error || !Array.isArray(data)) throw new Error('Catalogue unavailable');
    products.push(...(data as CatalogueRow[]).map(catalogueProduct));
    if (data.length < 100) return products;
  }
}
// Keep one published snapshot so offset pages are refreshed together.
const liveCatalogue = unstable_cache(
  fetchProducts,
  ['first-party-catalogue', process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''],
  { revalidate: 120, tags: ['catalog'] },
);
export const getCatalog = cache(() =>
  isDemoMode() ? Promise.resolve(demoProducts) : liveCatalogue(),
);
export const freshCatalog = () => (isDemoMode() ? Promise.resolve(demoProducts) : fetchProducts());
export const catalogState = cache(async () => {
  if (isDemoMode())
    return { products: demoProducts, message: 'Demo catalogue — fictional test products.' };
  if (!configured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return {
      products: [],
      message: 'Our next drop is being tuned. Join the list for first access.',
    };
  }
  try {
    const products = await getCatalog();
    return {
      products,
      message: products.length
        ? ''
        : 'Our next drop is being tuned. Join the list for first access.',
    };
  } catch {
    return {
      products: [],
      message: 'The catalogue is temporarily unavailable. Please try again shortly.',
    };
  }
});
