import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { revalidateTag } from 'next/cache';
import { serviceClient } from './supabase/server';
import { guestToken, sendConfirmation } from './orders';

const linkId = z.string().regex(/^plink_[A-Za-z0-9]{5,64}$/);
const transactionId = z.string().regex(/^pay_[A-Za-z0-9]{5,64}$/);
const paymentReference = z
  .string()
  .startsWith('SS-')
  .refine((value) => z.uuid().safeParse(value.slice(3)).success);
const referenceOrder = (reference: string) => reference.slice(3);
const refundSchema = z.object({
  id: z.string().regex(/^rfnd_[A-Za-z0-9]{5,64}$/),
  payment_id: transactionId,
  amount: z.int().positive(),
  currency: z.literal('INR'),
  status: z.literal('processed'),
});
const linkSchema = z.object({
  id: linkId,
  reference_id: paymentReference,
  amount: z.int().positive(),
  amount_paid: z.int().nonnegative(),
  currency: z.literal('INR'),
  expire_by: z.int().positive(),
  accept_partial: z.literal(false),
  status: z.enum(['created', 'partially_paid', 'expired', 'cancelled', 'paid']),
  short_url: z.url({
    protocol: /^https$/,
    hostname: /^(?:rzp\.io|(?:[a-z0-9-]+\.)*razorpay\.com)$/,
  }),
  payments: z
    .array(
      z.object({
        payment_id: transactionId,
        plink_id: linkId,
        amount: z.int().positive(),
        method: z.string().max(40),
        status: z.literal('captured'),
      }),
    )
    .nullable()
    .optional(),
});
type HostedLink = z.infer<typeof linkSchema>;
type Preparation = {
  orderNumber: string;
  total: number;
  expires: string;
  linkId: string | null;
  started: boolean;
};
export interface HostedPaymentProvider {
  name: string;
  find(reference: string): Promise<HostedLink | null>;
  fetch(id: string): Promise<HostedLink>;
  create(input: {
    id: string;
    orderNumber: string;
    amount: number;
    expires: number;
  }): Promise<HostedLink>;
  refund(id: string): Promise<z.infer<typeof refundSchema>>;
  verifyWebhook(body: string, signature: string | null): boolean;
  verifyCallback(fields: string[], signature: string | null): boolean;
}

export function validHmac(secret: string, data: string, signature: string | null) {
  if (!signature || !/^[0-9a-fA-F]{64}$/.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(data).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
export function paymentProvider(): HostedPaymentProvider | null {
  const key = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  const webhook = process.env.RAZORPAY_WEBHOOK_SECRET;
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!key || !secret || !webhook || !site || !site.startsWith('https://')) return null;
  async function request(path: string, body?: unknown) {
    const response = await fetch('https://api.razorpay.com/v1' + path, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64'),
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw new Error('Payment provider unavailable');
    return response.json() as Promise<unknown>;
  }
  return {
    name: 'razorpay',
    async find(reference) {
      const response = await request(
        '/payment_links?reference_id=' + encodeURIComponent('SS-' + reference),
      );
      const schema = z.union([
        z.object({ payment_links: z.array(linkSchema) }),
        z.object({ items: z.array(linkSchema) }),
      ]);
      const result = schema.parse(response);
      return (
        ('payment_links' in result ? result.payment_links : result.items).find(
          (link) => link.reference_id === 'SS-' + reference,
        ) ?? null
      );
    },
    async fetch(id) {
      return linkSchema.parse(await request('/payment_links/' + linkId.parse(id)));
    },
    async create({ id, orderNumber, amount, expires }) {
      return linkSchema.parse(
        await request('/payment_links', {
          amount,
          currency: 'INR',
          description: 'Smoke & Stereo order ' + orderNumber,
          reference_id: 'SS-' + id,
          accept_partial: false,
          expire_by: expires,
          notify: { sms: false, email: false },
          reminder_enable: false,
          callback_url: new URL('/api/payments/callback', site).href,
          callback_method: 'get',
        }),
      );
    },
    async refund(id) {
      return refundSchema.parse(await request('/refunds/' + refundSchema.shape.id.parse(id)));
    },
    verifyWebhook(body, signature) {
      return validHmac(webhook, body, signature);
    },
    verifyCallback(fields, signature) {
      return validHmac(secret, fields.join('|'), signature);
    },
  };
}

export async function applyVerifiedLink(
  link: HostedLink,
  event: string,
  expectedOrder?: string,
  expectedPayment?: string,
) {
  if (expectedOrder && expectedOrder !== referenceOrder(link.reference_id))
    throw new Error('Payment reference mismatch');
  const payment =
    link.status === 'paid'
      ? link.payments?.find(
          (entry) =>
            entry.plink_id === link.id &&
            entry.amount === link.amount &&
            (!expectedPayment || entry.payment_id === expectedPayment),
        )
      : undefined;
  if (link.status === 'paid' && !payment) throw new Error('Could not verify captured payment');
  const db = serviceClient();
  const { data, error } = await db.rpc('store_apply_payment_link', {
    p_order: referenceOrder(link.reference_id),
    p_provider: 'razorpay',
    p_link: link.id,
    p_event: event,
    p_status: link.status,
    p_currency: link.currency,
    p_amount: link.amount,
    p_paid: link.amount_paid,
    p_payment: payment?.payment_id ?? null,
    p_method: payment?.method ?? null,
  });
  if (error) throw new Error('Payment event could not be reconciled');
  if (data === 'released') revalidateTag('catalog', { expire: 0 });
  if (data === 'paid') {
    const { data: order } = await db
      .from('orders')
      .select('id,order_number,customer_email,idempotency_key')
      .eq('id', referenceOrder(link.reference_id))
      .single();
    if (order) await sendConfirmation(order, guestToken(order.idempotency_key));
  }
  return data as string;
}
export async function paymentLinkFor(id: string, allowCreate: boolean) {
  const provider = paymentProvider();
  if (!provider) throw new Error('Online payment is unavailable');
  const db = serviceClient();
  const result = await db.rpc('store_prepare_payment_link', {
    p_order: id,
    p_provider: provider.name,
    p_create: allowCreate,
  });
  if (result.error)
    throw new Error(
      result.error.code === 'P0001' ? result.error.message : 'Online payment is unavailable',
    );
  const preparation = result.data as Preparation;
  const expires = Math.floor(new Date(preparation.expires).getTime() / 1000);
  const remaining = expires * 1000 - Date.now();
  let link = preparation.linkId
    ? await provider.fetch(preparation.linkId)
    : preparation.started
      ? await provider.find(id)
      : null;
  if (!link && allowCreate && preparation.started && remaining > 16 * 60000) {
    try {
      link = await provider.create({
        id,
        orderNumber: preparation.orderNumber,
        amount: preparation.total,
        expires,
      });
    } catch (error) {
      link = await provider.find(id);
      if (!link) throw error;
    }
  }
  if (!link) {
    if (remaining > -10 * 60000) throw new Error('Payment link is unavailable. Try again shortly.');
    const expiry = await db.rpc('store_apply_payment_link', {
      p_order: id,
      p_provider: provider.name,
      p_link: null,
      p_event: 'unused:' + id,
      p_status: 'expired',
      p_currency: 'INR',
      p_amount: preparation.total,
      p_paid: 0,
      p_payment: null,
      p_method: null,
    });
    if (expiry.error) throw new Error('Payment status needs reconciliation');
    if (expiry.data === 'released') revalidateTag('catalog', { expire: 0 });
    return { status: 'expired' };
  }
  if (
    referenceOrder(link.reference_id) !== id ||
    link.amount !== preparation.total ||
    link.expire_by !== expires
  )
    throw new Error('Payment link details could not be verified');
  const state = await applyVerifiedLink(link, 'lookup:' + link.id + ':' + link.status, id);
  if (state === 'reconciliation_required') return { status: 'reconciliation_required' };
  return {
    status: link.status,
    url: allowCreate && link.status === 'created' && remaining > 0 ? link.short_url : undefined,
  };
}

export const paymentWebhook = z.object({
  event: z.string().max(80),
  payload: z
    .object({
      payment_link: z
        .object({ entity: z.object({ id: linkId, reference_id: z.string().max(40) }) })
        .optional(),
    })
    .optional(),
});
export const paymentCallback = z.object({
  razorpay_payment_link_id: linkId,
  razorpay_payment_link_reference_id: paymentReference,
  razorpay_payment_link_status: z.literal('paid'),
  razorpay_payment_id: transactionId,
  razorpay_signature: z.string().length(64),
});
