import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { checkoutSchema, quoteSchema } from '@/lib/validation';
import { serviceClient, sessionClient } from '@/lib/supabase/server';
import { guestToken, tokenHash, sendConfirmation } from '@/lib/orders';
import { apiError, sameOrigin } from '@/lib/http';
import { isDemoMode, isDemoSku } from '@/lib/demo-mode';
import { paymentProvider } from '@/lib/payments';
import { allowRequest } from '@/lib/rate-limit';

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    if (isDemoMode())
      return apiError(new Error('Use demo checkout. Real orders are blocked in demo mode.'), 403);

    if (Number(request.headers.get('content-length')) > 65536)
      return apiError(new Error('Checkout is too large.'), 413);
    const body: unknown = await request.json();
    const quote = quoteSchema.safeParse(body);
    const input = quote.success ? quote.data : checkoutSchema.parse(body);
    if (input.items.some((item) => isDemoSku(item.sku)))
      return apiError(new Error('Demo products cannot be purchased.'));
    const method = input.paymentMethod ?? 'cod';
    const enabled =
      method === 'online'
        ? process.env.PREPAID_ENABLED === 'true' && Boolean(paymentProvider())
        : process.env.COD_ENABLED === 'true';
    if (!enabled) return apiError(new Error('This payment method is unavailable.'), 503);
    const db = serviceClient();
    const isQuote = !('idempotencyKey' in input);
    if (!(await allowRequest(request, isQuote ? 'quote' : 'checkout', isQuote ? 90 : 15)))
      return apiError(new Error('Too many requests. Try again shortly.'), 429);
    if (isQuote) {
      const { data: released } = await db.rpc('store_expire_unstarted_checkout');
      if (released) revalidateTag('catalog', { expire: 0 });
    }
    const args = { p_items: input.items, p_coupon: input.coupon ?? null, p_method: method };
    if (!('idempotencyKey' in input)) {
      const account = input.coupon ? await (await sessionClient()).auth.getUser() : null;
      const { data, error } = await db.rpc('store_checkout', {
        ...args,
        ...(input.destination ? { p_customer: input.destination } : {}),
        ...(account?.data.user ? { p_user: account.data.user.id } : {}),
      });
      if (error)
        return apiError(
          new Error(error.code === 'P0001' ? error.message : 'Unable to price your bag.'),
        );
      return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (!input.termsAccepted || input.expectedTotal === undefined)
      return apiError(new Error('Accept the policies and confirm the order total.'));
    const auth = await sessionClient();
    const {
      data: { user },
    } = await auth.auth.getUser();
    const token = guestToken(input.idempotencyKey);
    const { data, error } = await db.rpc('store_checkout', {
      ...args,
      p_key: input.idempotencyKey,
      p_fingerprint: createHash('sha256').update(JSON.stringify(input)).digest('hex'),
      p_user: user?.id ?? null,
      p_customer: input.customer,
      p_token_hash: tokenHash(token),
      p_expected_total: input.expectedTotal,
    });
    if (error)
      return apiError(
        new Error(
          error.code === 'P0001'
            ? error.message
            : 'Could not securely record the order. Try again with the same bag.',
        ),
      );
    const order = data as {
      id: string;
      orderNumber: string;
      replayed: boolean;
      conflict?: boolean;
    };
    if (order.conflict)
      return NextResponse.json(
        {
          error: 'Your bag or address changed. Submit again to start a new order.',
          retryWithNewKey: true,
        },
        { status: 409 },
      );
    if (!order.replayed) {
      revalidateTag('catalog', { expire: 0 });
      if (method === 'cod')
        await sendConfirmation(
          { id: order.id, order_number: order.orderNumber, customer_email: input.customer.email },
          token,
        );
    }
    return NextResponse.json(
      { id: order.id, token },
      {
        status: order.replayed ? 200 : 201,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch {
    return apiError(new Error('Please check your delivery details and bag.'));
  }
}
