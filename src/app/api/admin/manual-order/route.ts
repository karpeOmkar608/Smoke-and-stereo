import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { checkoutSchema } from '@/lib/validation';
import { requireAdmin, serviceClient } from '@/lib/supabase/server';
import { allowRequest } from '@/lib/rate-limit';
import { apiError, sameOrigin } from '@/lib/http';
import { guestToken, sendConfirmation, tokenHash } from '@/lib/orders';
import { isDemoMode, isDemoSku } from '@/lib/demo-mode';

const schema = checkoutSchema.extend({
  paymentMethod: z.literal('cod'),
  note: z.string().trim().min(5).max(500),
});
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await requireAdmin('orders').catch(() => null);
    if (!actor) return apiError(new Error('Administrator access required'), 403);
    if (isDemoMode() || process.env.COD_ENABLED !== 'true')
      return apiError(new Error('COD order placement is closed.'), 503);
    const input = schema.parse(await request.json());
    if (input.items.some(({ sku }) => isDemoSku(sku)))
      return apiError(new Error('Demo SKUs cannot be ordered.'));
    if (!(await allowRequest(request, 'manual-order', 20, actor.id)))
      return apiError(new Error('Too many requests.'), 429);
    const db = serviceClient();
    const itemArgs = {
      p_items: input.items,
      p_coupon: input.coupon ?? null,
      p_customer: input.customer,
      p_admin: actor.id,
      p_note: input.note,
    };
    if (input.expectedTotal === undefined) {
      const { data, error } = await db.rpc('store_checkout', itemArgs);
      if (error)
        return apiError(
          new Error(error.code === 'P0001' ? error.message : 'Cannot price this order.'),
          409,
        );
      return NextResponse.json(data);
    }
    const token = guestToken(input.idempotencyKey);
    const { data, error } = await db.rpc('store_checkout', {
      ...itemArgs,
      p_key: input.idempotencyKey,
      p_fingerprint: createHash('sha256')
        .update(JSON.stringify({ actor: actor.id, input }))
        .digest('hex'),
      p_token_hash: tokenHash(token),
      p_expected_total: input.expectedTotal,
    });
    if (error)
      return apiError(
        new Error(error.code === 'P0001' ? error.message : 'Could not create this order.'),
        409,
      );
    const order = data as {
      id: string;
      orderNumber: string;
      replayed: boolean;
      conflict?: boolean;
    };
    if (order.conflict)
      return NextResponse.json(
        { error: 'The request changed. Price the order again.', retryWithNewKey: true },
        { status: 409 },
      );
    if (!order.replayed) {
      revalidateTag('catalog', { expire: 0 });
      await sendConfirmation(
        { id: order.id, order_number: order.orderNumber, customer_email: input.customer.email },
        token,
      );
    }
    return NextResponse.json({ id: order.id }, { status: order.replayed ? 200 : 201 });
  } catch {
    return apiError(new Error('Check the customer details and item list.'));
  }
}
