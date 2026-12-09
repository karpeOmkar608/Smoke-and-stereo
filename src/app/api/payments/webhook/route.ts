import { NextResponse } from 'next/server';
import { applyVerifiedLink, paymentProvider, paymentWebhook } from '@/lib/payments';
import { isDemoMode } from '@/lib/demo-mode';
import { apiError } from '@/lib/http';

export async function POST(request: Request) {
  const provider = paymentProvider();
  if (!provider || isDemoMode())
    return apiError(new Error('Online payment provider is not configured.'), 503);
  try {
    const id = request.headers.get('x-razorpay-event-id');
    if (
      !id ||
      !/^[A-Za-z0-9_-]{5,150}$/.test(id) ||
      Number(request.headers.get('content-length')) > 128000
    )
      return apiError(new Error('Invalid webhook'), 400);
    const body = await request.text();
    if (
      body.length > 128000 ||
      !provider.verifyWebhook(body, request.headers.get('x-razorpay-signature'))
    )
      return apiError(new Error('Invalid webhook signature'), 401);
    const { event, payload } = paymentWebhook.parse(JSON.parse(body));
    if (!['payment_link.paid', 'payment_link.expired', 'payment_link.cancelled'].includes(event))
      return NextResponse.json({ ok: true });
    if (!payload?.payment_link) return apiError(new Error('Invalid payment event'), 400);
    const reference = payload.payment_link.entity.reference_id;
    if (!reference.startsWith('SS-')) return NextResponse.json({ ok: true });
    const link = await provider.fetch(payload.payment_link.entity.id);
    if (
      (event === 'payment_link.expired' &&
        !['expired', 'cancelled', 'paid'].includes(link.status)) ||
      (event === 'payment_link.cancelled' &&
        !['expired', 'cancelled', 'paid'].includes(link.status))
    )
      return apiError(new Error('Awaiting gateway confirmation'), 503);
    if (event === 'payment_link.paid' && link.status !== 'paid')
      return apiError(new Error('Awaiting gateway confirmation'), 503);
    await applyVerifiedLink(link, 'webhook:' + id, reference.slice(3));
    return NextResponse.json({ ok: true });
  } catch {
    return apiError(new Error('Payment event could not be reconciled'), 503);
  }
}
