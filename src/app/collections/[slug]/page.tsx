import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { catalogState } from '@/lib/catalog';
import { collectionState, publishedCollections } from '@/lib/collections';
import { Shop } from '@/components/products';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const row = (await publishedCollections()).find((collection) => collection.slug === slug);
  if (!row) return { robots: { index: false, follow: false } };
  return {
    title: row.seo_title || row.name,
    description: row.seo_description || row.description.slice(0, 160),
    alternates: { canonical: '/collections/' + encodeURIComponent(slug) },
    openGraph: { images: [row.campaign_url || row.image_url].filter(Boolean) },
  };
}
export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [collections, catalog] = await Promise.all([publishedCollections(), catalogState()]);
  const row = collections.find((collection) => collection.slug === slug);
  if (!row) notFound();
  const state = collectionState(row);
  return (
    <>
      <div className="page-heading">
        {row.drop_number && (
          <span className="eyebrow muted">
            Drop {row.drop_number} · {state}
          </span>
        )}
        <h1>{row.name}</h1>
        {row.description && <p>{row.description}</p>}
        {state === 'upcoming' && row.launch_at && (
          <p>
            Launches{' '}
            {new Intl.DateTimeFormat('en-IN', {
              dateStyle: 'long',
              timeStyle: 'short',
              timeZone: 'Asia/Kolkata',
            }).format(new Date(row.launch_at))}{' '}
            IST
          </p>
        )}
      </div>
      <div className="page-content">
        {(row.campaign_url || row.image_url) && (
          <img src={row.campaign_url || row.image_url} alt={row.name + ' collection'} />
        )}
        {state !== 'upcoming' && (
          <Shop
            products={catalog.products.filter((product) => product.collections.includes(row.name))}
          />
        )}
      </div>
    </>
  );
}
