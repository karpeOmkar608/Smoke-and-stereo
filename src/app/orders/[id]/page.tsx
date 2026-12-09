import Link from 'next/link';
import { notFound } from 'next/navigation';
import { configured, serviceClient } from '@/lib/supabase/server';
import { customerOrder } from '@/lib/order-access';
import { OrderRequest } from '@/components/order-request';
import { OrderPayment } from '@/components/order-payment';
import { money } from '@/types/commerce';
export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Your order',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
const format = (value: string) => value.replaceAll('_', ' ');
export default async function Order({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  if (!configured()) notFound();
  const [{ id }, { token }] = await Promise.all([params, searchParams]);
  const order = await customerOrder(id, token);
  if (!order) notFound();
  const db = serviceClient();
  const [tracking, timeline, requests, settings] = await Promise.all([
    db
      .from('fulfillments')
      .select('id,status,courier,tracking_number,tracking_url,estimated_delivery')
      .eq('order_id', id)
      .in('status', ['shipped', 'delivered'])
      .order('created_at'),
    db
      .from('order_status_history')
      .select('id,status,created_at')
      .eq('order_id', id)
      .order('id', { ascending: false })
      .limit(50),
    db
      .from('return_requests')
      .select('id,kind,status,pickup_details')
      .eq('order_id', id)
      .order('created_at'),
    db
      .from('site_settings')
      .select('setting_value')
      .eq('setting_key', 'commerce')
      .maybeSingle()
      .overrideTypes<{ setting_value: { returnDays?: number } }, { merge: false }>(),
  ]);
  const returnDays = settings.data?.setting_value.returnDays ?? 0;
  const canReturn =
    returnDays > 0 &&
    order.delivered_at &&
    new Date(order.delivered_at).getTime() + 86400000 * returnDays >= Date.now() &&
    order.order_status === 'delivered' &&
    requests.data &&
    !requests.data.some(({ kind }) => kind === 'return');
  const canCancel =
    order.fulfillment_status === 'awaiting_submission' &&
    ['confirmed', 'processing'].includes(order.order_status) &&
    requests.data &&
    !requests.data.some(({ kind }) => kind === 'cancellation');
  return (
    <>
      <div className="page-heading">
        <span className="eyebrow acid-text">YOUR ORDER</span>
        <h1>{order.order_number}</h1>
        <p>
          {token
            ? 'Save this private link for updates.'
            : 'Placed ' + date.format(new Date(order.created_at))}
        </p>
      </div>
      <div className="page-content prose">
        <div className="order-card">
          <div className="summary-line">
            <span>Order status</span>
            <strong>{format(order.order_status)}</strong>
          </div>
          <div className="summary-line">
            <span>Payment</span>
            <strong>
              {format(order.payment_status)} / {order.payment_method === 'cod' ? 'COD' : 'Online'}
            </strong>
          </div>
          {order.order_items.map((item) => (
            <div className="summary-line" key={item.id}>
              <span>
                {item.product_name_snapshot} · {item.selected_variant} × {item.quantity}
              </span>
              <span>{money(item.total_price)}</span>
            </div>
          ))}
          <div className="summary-line">
            <span>Discount</span>
            <span>{money(order.discount_amount)}</span>
          </div>
          <div className="summary-line">
            <span>Shipping</span>
            <span>{money(order.shipping_amount)}</span>
          </div>
          <div className="summary-line">
            <span>Tax</span>
            <span>{money(order.tax_amount)}</span>
          </div>
          <div className="summary-line total">
            <span>Total</span>
            <strong>{money(order.total_amount)}</strong>
          </div>
        </div>
        {tracking.data?.map((shipment) => (
          <section className="order-card" key={shipment.id}>
            <h2>
              {shipment.status === 'delivered' ? 'Delivered shipment' : 'Dispatched shipment'}
            </h2>
            <p>
              {shipment.courier} · {shipment.tracking_number}
            </p>
            {shipment.estimated_delivery && (
              <p>Estimated delivery {date.format(new Date(shipment.estimated_delivery))}</p>
            )}
            {shipment.tracking_url?.startsWith('https://') && (
              <a href={shipment.tracking_url} rel="noreferrer" target="_blank">
                Open courier tracking
              </a>
            )}
          </section>
        ))}
        {!!timeline.data?.length && (
          <section className="order-card">
            <h2>Order timeline</h2>
            <ul>
              {timeline.data.map((event) => (
                <li key={event.id}>
                  {date.format(new Date(event.created_at))} · {format(event.status)}
                </li>
              ))}
            </ul>
          </section>
        )}
        {requests.data?.map((entry) => (
          <div className="order-card" key={entry.id}>
            {entry.kind === 'return' ? 'Return' : 'Cancellation'} · {format(entry.status)}
            {entry.pickup_details && <p>{entry.pickup_details}</p>}
          </div>
        ))}
        {order.order_status === 'pending_payment' && order.payment_method === 'online' && (
          <OrderPayment id={id} token={token} />
        )}
        {canCancel && (
          <OrderRequest id={id} token={token} kind="cancellation" items={order.order_items} />
        )}
        {canReturn && (
          <OrderRequest id={id} token={token} kind="return" items={order.order_items} />
        )}
        {['paid', 'partially_refunded', 'refunded'].includes(order.payment_status) && (
          <Link
            prefetch={false}
            href={
              '/api/orders/' +
              id +
              '/document' +
              (token ? '?token=' + encodeURIComponent(token) : '')
            }
          >
            Download invoice
          </Link>
        )}
        <p className="small muted">Confirmation email · {format(order.email_status)}</p>
      </div>
    </>
  );
}
