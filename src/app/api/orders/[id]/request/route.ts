import { NextResponse } from 'next/server';
import { z } from 'zod';
import { customerOrder, orderToken } from '@/lib/order-access';
import { serviceClient } from '@/lib/supabase/server';
import { apiError, sameOrigin } from '@/lib/http';

const schema = z.strictObject({
  token: orderToken.optional(),
  kind: z.enum(['return', 'cancellation']),
  reason: z.string().trim().min(5).max(500),
  items: z.array(z.strictObject({ id: z.uuid(), quantity: z.int().min(1).max(10) })).max(30),
});
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    sameOrigin(request);
    const { id } = await params;
    const input = schema.parse(await request.json());
    if (!(await customerOrder(id, input.token))) return apiError(new Error('Order not found'), 404);
    const { error } = await serviceClient().rpc('store_customer_request', {
      p_order: id,
      p_kind: input.kind,
      p_reason: input.reason,
      p_items: input.items,
    });
    if (error)
      return apiError(
        new Error(
          error.code === '23505'
            ? 'A request has already been filed.'
            : error.code === 'P0001'
              ? error.message
              : 'Could not record the request.',
        ),
        409,
      );
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch {
    return apiError(new Error('Check your request and try again.'));
  }
}
