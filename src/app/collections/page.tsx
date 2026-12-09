import { catalogState } from '@/lib/catalog';
import { publishedCollections } from '@/lib/collections';
import { CollectionPanels } from '@/components/editorial';
export const metadata = { title: 'Collections' };
export default async function Collections() {
  const [catalog, collections] = await Promise.all([catalogState(), publishedCollections()]);
  return (
    <>
      <div className="page-heading collections-intro">
        <div>
          <span className="eyebrow muted">DIFFERENT EXPRESSIONS. THE SAME SPIRIT.</span>
          <h1>
            FIND YOUR
            <br />
            <span className="outline-text">FREQUENCY.</span>
          </h1>
        </div>
        <p>
          For the sound you carry.
          <br />
          The streets you come from.
          <br />
          The way you choose to show up.
        </p>
      </div>
      <div className="page-content collections-page">
        <CollectionPanels
          products={catalog.products}
          definitions={collections.map((row) => ({
            name: row.name,
            copy: row.description,
            href: '/collections/' + row.slug,
            image: row.campaign_url || row.image_url,
          }))}
        />
      </div>
    </>
  );
}
