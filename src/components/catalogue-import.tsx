'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function CatalogueImport({ dataset }: { dataset: 'products' | 'inventory' }) {
  const router = useRouter();
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<{
    hash: string;
    records: number;
    preview: { sku: string; detail: string }[];
  }>();
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(apply: boolean) {
    if (!file || (apply && !preview)) return;
    setBusy(true);
    setFeedback('');
    try {
      const body = new FormData();
      body.set('dataset', dataset);
      body.set('file', file);
      if (apply && preview) {
        body.set('apply', 'true');
        body.set('hash', preview.hash);
      }
      const response = await fetch('/api/admin/import', { method: 'POST', body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (apply) {
        setPreview(undefined);
        setFeedback(data.processed + ' rows imported.');
        router.refresh();
      } else setPreview(data);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Import unavailable.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="studio-panel">
      <summary>Import {dataset} CSV</summary>
      <a href={'/api/admin/import?dataset=' + dataset}>Download CSV template</a>
      <div className="studio-controls">
        <label>
          CSV file
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={(event) => {
              setFile(event.target.files?.[0]);
              setPreview(undefined);
              setFeedback('');
            }}
          />
        </label>
        <button type="button" disabled={busy || !file} onClick={() => void submit(false)}>
          Validate CSV
        </button>
      </div>
      {preview && (
        <div>
          <p>
            {preview.records}{' '}
            {dataset === 'products'
              ? 'products to create as drafts'
              : 'inventory records to update'}
          </p>
          <ul>
            {preview.preview.map((row) => (
              <li key={row.sku}>
                {row.sku} · {row.detail}
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (window.confirm('Apply the validated changes from this CSV?')) void submit(true);
            }}
          >
            Confirm import
          </button>
        </div>
      )}
      {feedback && <p role="status">{feedback}</p>}
    </details>
  );
}
