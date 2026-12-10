import type { Metadata } from 'next';
import Link from 'next/link';
import { catalogState } from '@/lib/catalog';
import { getContent } from '@/lib/content';
import { collectionState, publishedCollections } from '@/lib/collections';
import { getNewDrops } from '@/lib/new-drops';
import { DropBrowser } from '@/components/drop-browser';
import { money, productPath } from '@/types/commerce';
import { productImageProps } from '@/lib/product-images';
export const metadata: Metadata = {
  title: 'New Drops',
  description:
    'The latest Smoke & Stereo releases. New streetwear, independent expression, and a different frequency.',
  alternates: { canonical: '/new-drops' },
};
export default async function NewDropsPage() {
  const [catalog, content, collections] = await Promise.all([
    catalogState(),
    getContent(),
    publishedCollections(),
  ]);
  const drops = collections.filter((row) => row.drop_number && row.launch_at);
  const live = drops.filter((row) => collectionState(row) === 'live').map((row) => row.name);
  const ended = drops.filter((row) => collectionState(row) === 'ended').map((row) => row.name);
  const upcoming = drops
    .filter((row) => collectionState(row) === 'upcoming')
    .sort((a, b) => a.launch_at!.localeCompare(b.launch_at!))[0];
  const current = drops.length
    ? catalog.products.filter((product) => product.collections.some((name) => live.includes(name)))
    : getNewDrops(catalog.products);
  const latest = current[0];
  return (
    <>
      <header className="drop-heading">
        <div>
          <span className="eyebrow muted">FRESH OFF THE FREQUENCY.</span>
          <h1>
            THE NEW
            <br />
            <span className="outline-text">ROTATION.</span>
          </h1>
        </div>
        <div className="drop-heading-copy">
          <p>
            New expressions. Same independent spirit. Explore what just entered the Smoke & Stereo
            rotation.
          </p>
          <a href="#drop-lineup" className="text-link">
            EXPLORE THE DROP
          </a>
        </div>
      </header>
      {latest && (
        <section className="drop-spotlight">
          <Link className="drop-spotlight-photo" href={productPath(latest)}>
            {latest.images[0] && (
              <img
                {...productImageProps(latest.images[0], '(max-width: 760px) 100vw, 50vw')}
                alt={latest.imageAlts?.[0] || latest.name}
                fetchPriority="high"
              />
            )}
          </Link>
          <div className="drop-spotlight-content">
            <span className="eyebrow">IN THE SPOTLIGHT / CURRENT DROP</span>
            <h2>{latest.name}</h2>
            <p>{money(Math.min(...latest.variants.map((variant) => variant.price)))}</p>
            <Link className="button" href={productPath(latest)}>
              EXPLORE THE PIECE
            </Link>
          </div>
        </section>
      )}
      <section className="section" id="drop-lineup">
        <DropBrowser
          current={current}
          archive={catalog.products.filter((product) =>
            product.collections.some((name) => name === 'ARCHIVE' || ended.includes(name)),
          )}
          upcoming={{
            title: upcoming?.name || content.upcomingDropTitle,
            date: upcoming?.launch_at || content.upcomingDropDate,
            image: upcoming?.campaign_url || upcoming?.image_url || content.upcomingDropImage,
            copy: upcoming?.description || content.upcomingDropCopy,
          }}
        />
      </section>
    </>
  );
}
