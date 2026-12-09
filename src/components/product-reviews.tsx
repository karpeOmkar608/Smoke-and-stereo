'use client';
import Link from 'next/link';
import { useState } from 'react';

export type Reviews = {
  average: number | null;
  count: number;
  rows: { id: string; rating: number; title: string; body: string; created_at: string }[];
};
export function ProductReviews({ sku, reviews }: { sku: string; reviews: Reviews }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(input: unknown, message: string) {
    setBusy(true);
    setStatus('');
    try {
      const response = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setStatus(message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="prose" aria-labelledby="product-reviews">
      <h2 id="product-reviews">REVIEWS</h2>
      <p>
        {reviews.count
          ? reviews.average + ' / 5 · ' + reviews.count + ' verified reviews'
          : 'No approved reviews yet.'}
      </p>
      {reviews.rows.map((row) => (
        <article className="order-card" key={row.id}>
          <strong>{row.title}</strong>
          <p>{row.rating} / 5 · Verified purchase</p>
          <p>{row.body}</p>
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => void send({ action: 'report', id: row.id }, 'Report received.')}
          >
            Report review
          </button>
        </article>
      ))}
      <details className="order-card">
        <summary>Write a review</summary>
        <p>
          <Link href="/account">Sign in</Link> with the account used for your purchase.
        </p>
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void send(
              {
                action: 'submit',
                sku,
                rating: Number(form.get('rating')),
                title: form.get('title'),
                body: form.get('body'),
              },
              'Review submitted for moderation.',
            );
          }}
        >
          <label>
            Rating
            <select name="rating" defaultValue="5">
              {[5, 4, 3, 2, 1].map((rating) => (
                <option key={rating} value={rating}>
                  {rating} / 5
                </option>
              ))}
            </select>
          </label>
          <label>
            Title
            <input name="title" minLength={2} maxLength={100} required />
          </label>
          <label>
            Review
            <textarea name="body" minLength={5} maxLength={1200} required />
          </label>
          <button className="button light" disabled={busy}>
            Submit review
          </button>
        </form>
      </details>
      {status && <p role="status">{status}</p>}
    </section>
  );
}
