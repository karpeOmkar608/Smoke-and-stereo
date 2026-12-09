'use client';
import { useState } from 'react';
export function Newsletter() {
  const [message, setMessage] = useState('');
  const [unsubscribe, setUnsubscribe] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="newsletter-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const form = new FormData(e.currentTarget);
        try {
          const response = await fetch('/api/newsletter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: form.get('email'), consent: form.has('consent') }),
          });
          const data = await response.json();
          setMessage(
            response.ok
              ? data.demo
                ? 'Demo mode. No subscription was saved.'
                : 'Subscription recorded.'
              : data.error,
          );
          setUnsubscribe(response.ok ? (data.unsubscribeUrl ?? '') : '');
        } catch {
          setMessage('Connection interrupted. Please try again.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="sr-only" htmlFor="newsletter-email">
        Email address
      </label>
      <div className="email-row">
        <input
          id="newsletter-email"
          name="email"
          type="email"
          placeholder="YOUR EMAIL ADDRESS"
          required
          maxLength={254}
        />
        <button disabled={busy}>{busy ? 'JOINING…' : 'TUNE IN'}</button>
      </div>
      <label className="small">
        <input name="consent" type="checkbox" required /> I agree to receive Smoke & Stereo
        marketing emails.
      </label>
      {unsubscribe && (
        <p className="small">
          <a href={unsubscribe}>Save your unsubscribe link</a>
        </p>
      )}
      <p className="small" role="status">
        {message || ''}
      </p>
    </form>
  );
}
