'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function OrderPayment({
  id,
  token,
  admin = false,
}: {
  id: string;
  token?: string;
  admin?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [link, setLink] = useState('');
  const router = useRouter();
  async function run(resume: boolean) {
    setBusy(true);
    setLink('');
    setMessage('');
    try {
      const response = await fetch('/api/orders/' + id + '/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, admin, resume }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (data.url) setLink(data.url);
      else if (data.status === 'created') setMessage('Payment is still pending.');
      else if (data.status === 'reconciliation_required')
        setMessage('Payment requires review. Contact support before paying again.');
      else router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to check payment.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={admin ? 'studio-controls' : 'order-card form-stack'}>
      {!admin && (
        <button
          type="button"
          className="button acid"
          disabled={busy}
          onClick={() => void run(true)}
        >
          Get secure payment link
        </button>
      )}
      <button
        type="button"
        className={admin ? 'studio-button' : 'button light'}
        disabled={busy}
        onClick={() => void run(false)}
      >
        Refresh payment status
      </button>
      {link && (
        <a href={link} target="_blank" rel="noreferrer" className="button acid">
          Open Razorpay checkout
        </a>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
