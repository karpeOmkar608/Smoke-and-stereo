'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { CustomerOrder } from '@/lib/order-access';

export function OrderRequest({
  id,
  token,
  kind,
  items,
}: {
  id: string;
  token?: string;
  kind: 'return' | 'cancellation';
  items: CustomerOrder['order_items'];
}) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <details className="order-card">
      <summary>{kind === 'return' ? 'Request a return' : 'Request cancellation'}</summary>
      <form
        className="form-stack"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          setBusy(true);
          setMessage('');
          try {
            const response = await fetch('/api/orders/' + id + '/request', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                token,
                kind,
                reason: form.get('reason'),
                items:
                  kind === 'return'
                    ? items
                        .map((item) => ({ id: item.id, quantity: Number(form.get(item.id)) }))
                        .filter((item) => item.quantity > 0)
                    : [],
              }),
            });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error);
            router.refresh();
          } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Request could not be saved.');
          } finally {
            setBusy(false);
          }
        }}
      >
        {kind === 'return' &&
          items.map((item) => (
            <label key={item.id}>
              {item.product_name_snapshot} · {item.selected_variant}
              <input
                name={item.id}
                type="number"
                min={0}
                max={item.quantity}
                step={1}
                defaultValue={0}
                required
              />
            </label>
          ))}
        <label>
          Reason
          <textarea name="reason" required minLength={5} maxLength={500} />
        </label>
        <button className="button acid" disabled={busy}>
          {busy ? 'Sending…' : 'Submit request'}
        </button>
        {message && (
          <p role="alert" className="error-message">
            {message}
          </p>
        )}
      </form>
    </details>
  );
}
