'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { SiteContent } from '@/lib/content';
import { parseStories } from '@/lib/editorial';
import { EditorialEditor } from './editorial-editor';
import { useAdminSave } from './admin-forms';

const longFields = new Set([
  'about',
  'upcomingDropCopy',
  'headerLinks',
  'footerLinks',
  'faqCopy',
  'sizeGuide',
  'manifesto',
]);
const humanLabels: Record<string, string> = {
  headerLinks: 'Header links, one per line as label | URL',
  footerLinks: 'Footer links, one per line as label | URL',
  hideNewsletter: 'Newsletter visibility',
};
export function AdminContent({
  content,
  draft,
  fields,
}: {
  content: SiteContent;
  draft: boolean;
  fields?: string[];
}) {
  const [stories, setStories] = useState(() => parseStories(content.editorialStories));
  const { save, busy, feedback } = useAdminSave();
  return (
    <section className="studio-panel">
      <div className="studio-controls">
        <p>{draft ? 'Editing saved draft' : 'Editing published content'}</p>
        {draft && <Link href="/admin/content/preview">Preview saved draft</Link>}
      </div>
      <form
        className="studio-form"
        onSubmit={(event) => {
          event.preventDefault();
          const submitter = (event.nativeEvent as SubmitEvent)
            .submitter as HTMLButtonElement | null;
          const publish = submitter?.value === 'publish';
          if (publish && !window.confirm('Publish these changes to the storefront?')) return;
          void save({
            action: publish ? 'content' : 'content_draft',
            value: { ...content, ...Object.fromEntries(new FormData(event.currentTarget)) },
          });
        }}
      >
        {Object.entries(content)
          .filter(([key]) => key !== 'editorialStories' && (!fields || fields.includes(key)))
          .map(([key, value]) => {
            const multiline = value.length > 150 || key.endsWith('Policy') || longFields.has(key);
            return (
              <label key={key} className={multiline ? 'studio-span' : undefined}>
                {humanLabels[key] ?? key.replace(/([A-Z])/g, ' $1')}
                {key === 'hideNewsletter' ? (
                  <select name={key} defaultValue={value}>
                    <option value="">Show</option>
                    <option value="hide">Hide</option>
                  </select>
                ) : multiline ? (
                  <textarea name={key} defaultValue={value} />
                ) : (
                  <input name={key} defaultValue={value} />
                )}
              </label>
            );
          })}
        {!fields && (
          <div className="studio-span">
            <EditorialEditor stories={stories} onChange={setStories} />
          </div>
        )}
        <div className="studio-controls studio-span">
          <button disabled={busy} value="draft">
            Save draft
          </button>
          <button disabled={busy} value="publish">
            Publish content
          </button>
          {feedback}
        </div>
      </form>
    </section>
  );
}
