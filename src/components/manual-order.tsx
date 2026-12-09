'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { money } from '@/types/commerce';

const customerFields = [
  ['name', 'Full name'],
  ['email', 'Email'],
  ['phone', 'Mobile'],
  ['address', 'Address line 1'],
  ['addressLine2', 'Address line 2'],
  ['landmark', 'Landmark'],
  ['city', 'City'],
  ['state', 'State'],
  ['pincode', 'PIN code'],
];
export function ManualOrder() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const key = useRef('');
  const [quote, setQuote] = useState<{
    total: number;
    subtotal: number;
    shipping: number;
    tax: number;
    discount: number;
  }>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(create: boolean) {
    if (!form.current || !form.current.reportValidity()) return;
    const data = new FormData(form.current);
    const items = String(data.get('items'))
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .map((line) => {
        const [sku, quantity] = line.split('|').map((value) => value.trim());
        return { sku, quantity: Number(quantity) };
      });
    const customer = Object.fromEntries(customerFields.map(([name]) => [name, data.get(name)]));
    const coupon = String(data.get('coupon')).trim() || undefined;
    if (create && !window.confirm('Record a cash-on-delivery order for this customer?')) return;
    if (!key.current) key.current = crypto.randomUUID();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/manual-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer,
          items,
          coupon,
          paymentMethod: 'cod',
          idempotencyKey: key.current,
          expectedTotal: create ? quote?.total : undefined,
          note: data.get('note'),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.retryWithNewKey) {
          key.current = '';
          setQuote(undefined);
        }
        throw new Error(result.error);
      }
      if (create) router.push('/admin/orders/' + result.id);
      else setQuote(result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Order could not be saved.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      ref={form}
      className="studio-panel studio-form"
      onChange={() => {
        setQuote(undefined);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void send(false);
      }}
    >
      {customerFields.map(([name, label]) => (
        <label key={name}>
          {label}
          <input
            name={name}
            required={!['addressLine2', 'landmark'].includes(name)}
            type={name === 'email' ? 'email' : name === 'phone' ? 'tel' : 'text'}
          />
        </label>
      ))}
      <label>
        Coupon code
        <input name="coupon" />
      </label>
      <label className="studio-span">
        Items, one variant SKU | quantity per line
        <textarea name="items" required />
      </label>
      <label className="studio-span">
        Internal ordering note
        <textarea name="note" required minLength={5} maxLength={500} />
      </label>
      {quote && (
        <p className="studio-span">
          Subtotal {money(quote.subtotal)} · Discount {money(quote.discount)} · Shipping{' '}
          {money(quote.shipping)} · Tax {money(quote.tax)} · Total {money(quote.total)}
        </p>
      )}
      <div className="studio-controls studio-span">
        <button disabled={busy}>Price order</button>
        <button type="button" disabled={busy || !quote} onClick={() => void send(true)}>
          Record COD order
        </button>
        {message && <p role="alert">{message}</p>}
      </div>
    </form>
  );
}
