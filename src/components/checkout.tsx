'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useStore } from './store-provider';
import { money } from '@/types/commerce';

export type CheckoutAddress = {
  id: string;
  label: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
};
type Quote = {
  subtotal: number;
  shipping: number;
  tax: number;
  discount: number;
  total: number;
  cod: boolean;
  prepaid?: boolean;
  deliveryDays?: number | null;
};
const shippingFields = [
  { name: 'address', label: 'Address line 1', auto: 'address-line1', wide: true, required: true },
  {
    name: 'addressLine2',
    label: 'Address line 2',
    auto: 'address-line2',
    wide: true,
    required: false,
  },
  { name: 'landmark', label: 'Landmark', auto: 'off', wide: true, required: false },
  { name: 'city', label: 'City', auto: 'address-level2', required: true },
  { name: 'state', label: 'State', auto: 'address-level1', required: true },
  {
    name: 'pincode',
    label: 'PIN code',
    auto: 'postal-code',
    pattern: '[1-9][0-9]{5}',
    required: true,
  },
] as const;
const demoFields: Record<string, string> = {
  name: 'Demo Customer',
  email: 'demo@example.invalid',
  phone: '9876543210',
  address: '123 Test Street, Sample Building',
  city: 'Mumbai',
  state: 'Maharashtra',
  pincode: '400001',
};

export function Checkout({
  enabled,
  shipping,
  demo = false,
  addresses = [],
  email,
  methods = { cod: true, online: false },
}: {
  enabled: boolean;
  shipping: number | null;
  demo?: boolean;
  addresses?: CheckoutAddress[];
  email?: string;
  methods?: { cod: boolean; online: boolean };
}) {
  const { lines, clear } = useStore();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [result, setResult] = useState<{ reference: string; total: number } | null>(null);
  const [coupon, setCoupon] = useState('');
  const [method, setMethod] = useState<'cod' | 'online'>(methods.cod ? 'cod' : 'online');
  const [couponInput, setCouponInput] = useState('');
  const [address, setAddress] = useState<CheckoutAddress>();
  const [state, setState] = useState('');
  const [pin, setPin] = useState('');
  const [billing, setBilling] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [priced, setPriced] = useState<{ key: string; value?: Quote; error?: string }>();
  const items = lines.map(({ sku, quantity }) => ({ sku, quantity }));
  const payload = JSON.stringify({
    quote: true,
    items,
    coupon: coupon || undefined,
    paymentMethod: method,
    destination:
      state || /^[1-9]\d{5}$/.test(pin)
        ? { state, pincode: /^[1-9]\d{5}$/.test(pin) ? pin : undefined }
        : undefined,
  });
  const quoteKey = payload + '#' + refresh;
  const quote = priced?.key === quoteKey ? priced.value : undefined;
  const pricingError = priced?.key === quoteKey ? priced.error : undefined;
  const shouldQuote = enabled && !demo && lines.length > 0;
  useEffect(() => {
    if (!shouldQuote) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        if (!controller.signal.aborted) setPriced({ key: quoteKey, value: data as Quote });
      } catch (error) {
        if (!controller.signal.aborted)
          setPriced({
            key: quoteKey,
            error: error instanceof Error ? error.message : 'Unable to check your bag.',
          });
      }
    })();
    return () => controller.abort();
  }, [shouldQuote, payload, quoteKey]);

  if (result)
    return (
      <div className="empty-state">
        <span className="eyebrow acid-text">DEMO CHECKOUT COMPLETE</span>
        <h2>TEST FLOW VERIFIED.</h2>
        <p>
          {result.reference} · Sample total {money(result.total)}
        </p>
        <p>
          No order was created, payment collected, or supplier contacted. Your demo bag is saved for
          another test.
        </p>
        <button className="button acid" onClick={() => setResult(null)}>
          TEST AGAIN
        </button>
      </div>
    );
  if (!lines.length)
    return (
      <div className="empty-state">
        <h2>YOUR BAG IS EMPTY.</h2>
        <Link href="/shop" className="button acid">
          FIND YOUR FREQUENCY
        </Link>
      </div>
    );
  const subtotal = quote?.subtotal ?? lines.reduce((n, line) => n + line.price * line.quantity, 0);
  const ready = enabled && (demo || Boolean(method === 'cod' ? quote?.cod : quote?.prepaid));
  function deliveryFields(prefix: '' | 'billing-') {
    return shippingFields.map((field) => {
      const saved = address?.[field.name as keyof CheckoutAddress];
      return (
        <label key={field.name} className={'wide' in field && field.wide ? 'span-two' : ''}>
          {field.label}
          <input
            name={prefix + field.name}
            autoComplete={(prefix ? 'billing ' : 'shipping ') + field.auto}
            pattern={'pattern' in field ? field.pattern : undefined}
            required={field.required}
            maxLength={field.name === 'address' ? 500 : 200}
            defaultValue={demo ? demoFields[field.name] : prefix ? undefined : saved}
            onBlur={
              prefix || demo
                ? undefined
                : (event) => {
                    if (field.name === 'state') setState(event.target.value.trim());
                    if (field.name === 'pincode') setPin(event.target.value.trim());
                  }
            }
          />
        </label>
      );
    });
  }
  return (
    <div className="checkout-layout">
      <div>
        {demo && <div className="notice">DEMO CHECKOUT — use the prefilled fictional details.</div>}
        {!enabled && (
          <div className="notice">
            Orders are not open yet. We’re getting the next drop ready. Your bag is saved.
          </div>
        )}
        <form
          className="form-grid checkout-form"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || !ready) return;
            const form = new FormData(event.currentTarget);
            const getAddress = (prefix: string) =>
              Object.fromEntries(shippingFields.map(({ name }) => [name, form.get(prefix + name)]));
            const customer = {
              name: form.get('name'),
              email: form.get('email'),
              phone: form.get('phone'),
              ...getAddress(''),
              ...(billing ? { billing: getAddress('billing-') } : {}),
            };
            setBusy(true);
            setMessage('');
            try {
              const keyName = demo ? 'ss-demo-checkout-key' : 'ss-checkout-key';
              const key = sessionStorage.getItem(keyName) || crypto.randomUUID();
              sessionStorage.setItem(keyName, key);
              const response = await fetch(demo ? '/api/demo/checkout' : '/api/checkout', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  idempotencyKey: key,
                  customer,
                  items,
                  paymentMethod: method,
                  ...(demo
                    ? {}
                    : {
                        coupon: coupon || undefined,
                        termsAccepted: form.has('policy'),
                        expectedTotal: quote?.total,
                      }),
                }),
              });
              const data = await response.json();
              if (!response.ok) {
                if (data.retryWithNewKey) sessionStorage.removeItem(keyName);
                else if (!demo) setRefresh((value) => value + 1);
                throw new Error(data.error);
              }
              if (demo) {
                if (data.demo !== true) throw new Error('Invalid demo response.');
                setResult(data);
                setBusy(false);
                return;
              }
              clear();
              sessionStorage.removeItem(keyName);
              window.location.assign(
                '/orders/' + data.id + '?token=' + encodeURIComponent(data.token),
              );
            } catch (error) {
              setMessage(error instanceof Error ? error.message : 'Unable to place order.');
              setBusy(false);
            }
          }}
        >
          <h2 className="span-two">DELIVERY DETAILS</h2>
          {addresses.length > 0 && (
            <label className="span-two">
              Saved address
              <select
                onChange={(event) => {
                  const saved = addresses.find((entry) => entry.id === event.target.value);
                  setAddress(saved);
                  setState(saved?.state ?? '');
                  setPin(saved?.pincode ?? '');
                }}
              >
                <option value="">Enter a different address</option>
                {addresses.map((entry) => (
                  <option value={entry.id} key={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="span-two">
            Full name
            <input
              name="name"
              autoComplete="name"
              required
              maxLength={100}
              defaultValue={demo ? demoFields.name : undefined}
            />
          </label>
          <label className="span-two">
            Email address
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              defaultValue={demo ? demoFields.email : email}
            />
          </label>
          <label>
            Mobile number
            <input
              key={address?.id}
              name="phone"
              type="tel"
              autoComplete="tel-national"
              required
              pattern="[6-9][0-9]{9}"
              defaultValue={demo ? demoFields.phone : address?.phone}
            />
          </label>
          <label>
            Country
            <input readOnly value="India" autoComplete="country-name" />
          </label>
          <div key={address?.id ?? 'new-address'} style={{ display: 'contents' }}>
            {deliveryFields('')}
          </div>
          {!demo && (
            <label className="span-two checkout-payment-option">
              <input type="checkbox" onChange={(event) => setBilling(event.target.checked)} /> Use a
              different billing address
            </label>
          )}
          {billing && (
            <>
              <h2 className="span-two">BILLING ADDRESS</h2>
              {deliveryFields('billing-')}
            </>
          )}
          <div className="span-two checkout-payment">
            <h2>PAYMENT</h2>
            {demo ? (
              <p className="notice">Demo cash on delivery — no payment will be taken</p>
            ) : (
              <fieldset className="form-stack">
                <legend>Choose a payment method</legend>
                {methods.cod && (
                  <label className="checkout-payment-option">
                    <input
                      type="radio"
                      name="method"
                      checked={method === 'cod'}
                      onChange={() => setMethod('cod')}
                    />{' '}
                    Cash on delivery
                  </label>
                )}
                {methods.online && (
                  <label className="checkout-payment-option">
                    <input
                      type="radio"
                      name="method"
                      checked={method === 'online'}
                      onChange={() => setMethod('online')}
                    />{' '}
                    Online payment via Razorpay
                  </label>
                )}
              </fieldset>
            )}
            {!demo && (
              <label className="checkout-payment-option">
                <input name="policy" type="checkbox" required />
                <span>
                  I agree to the <Link href="/info/terms">terms</Link> and{' '}
                  <Link href="/info/privacy">privacy policy</Link>.
                </span>
              </label>
            )}
            <button className="button acid full" disabled={busy || !ready}>
              {busy
                ? demo
                  ? 'VALIDATING TEST BAG…'
                  : 'SECURING YOUR ORDER…'
                : demo
                  ? 'RUN DEMO CHECKOUT'
                  : method === 'cod'
                    ? 'PLACE COD ORDER'
                    : 'CONTINUE TO PAYMENT'}
            </button>
            {message && (
              <p className="error-message" role="alert">
                {message}
              </p>
            )}
          </div>
        </form>
      </div>
      <aside className="summary-box checkout-summary">
        <h2>YOUR ROTATION</h2>
        {lines.map((line) => (
          <div className="summary-line" key={line.sku}>
            <div>
              {line.name}
              <div className="small muted">
                {line.variant} × {line.quantity}
              </div>
            </div>
          </div>
        ))}
        {shouldQuote && (
          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              setCoupon(couponInput.trim().toUpperCase());
              setMessage('');
            }}
          >
            <label>
              Coupon code
              <input
                value={couponInput}
                maxLength={32}
                pattern="[A-Za-z0-9_\-]{2,32}"
                onChange={(event) => setCouponInput(event.target.value)}
              />
            </label>
            <button className="button light" disabled={busy || !couponInput.trim()}>
              Apply coupon
            </button>
            {coupon && (
              <button
                type="button"
                className="text-link"
                disabled={busy}
                onClick={() => {
                  setCoupon('');
                  setCouponInput('');
                }}
              >
                Remove {coupon}
              </button>
            )}
          </form>
        )}
        {pricingError && (
          <p className="error-message" role="alert">
            {pricingError}{' '}
            <button
              type="button"
              className="text-link"
              onClick={() => setRefresh((value) => value + 1)}
            >
              Retry quote
            </button>
          </p>
        )}
        {shouldQuote && !quote && !pricingError && (
          <p role="status">Checking prices and availability…</p>
        )}
        <div className="summary-line">
          <span>Subtotal</span>
          <span>{money(subtotal)}</span>
        </div>
        {quote && (
          <>
            <div className="summary-line">
              <span>Discount</span>
              <span>{money(quote.discount)}</span>
            </div>
            <div className="summary-line">
              <span>Tax</span>
              <span>{money(quote.tax)}</span>
            </div>
          </>
        )}
        <div className="summary-line">
          <span>Shipping</span>
          <span>{quote ? money(quote.shipping) : shipping === null ? '—' : money(shipping)}</span>
        </div>
        {quote?.deliveryDays && (
          <p className="small muted">
            Estimated delivery in {quote.deliveryDays} days after dispatch.
          </p>
        )}
        <div className="summary-line total">
          <span>Estimated total</span>
          <span>{quote ? money(quote.total) : demo ? money(subtotal + (shipping ?? 0)) : '—'}</span>
        </div>
      </aside>
    </div>
  );
}
