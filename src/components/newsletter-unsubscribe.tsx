'use client';
import { useState } from 'react';
export function NewsletterUnsubscribe({ token }: { token: string }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <>
      <button
        className="button light"
        disabled={busy || done}
        onClick={async () => {
          setBusy(true);
          try {
            const response = await fetch('/api/newsletter', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'unsubscribe', token }),
            });
            const data = await response.json();
            if (!response.ok || data.ok !== true)
              throw new Error(data.error || 'Unsubscribe unavailable.');
            setDone(true);
            setStatus('You’ve unsubscribed.');
          } catch (error) {
            setStatus(error instanceof Error ? error.message : 'Try again shortly.');
          } finally {
            setBusy(false);
          }
        }}
      >
        UNSUBSCRIBE
      </button>
      {status && <p role="status">{status}</p>}
    </>
  );
}
