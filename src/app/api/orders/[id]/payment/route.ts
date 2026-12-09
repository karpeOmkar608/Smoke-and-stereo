import { z } from 'zod';
import { NextResponse } from 'next/server';
import { customerOrder, orderToken } from '@/lib/order-access';
import { requireAdmin } from '@/lib/supabase/server';
import { paymentLinkFor } from '@/lib/payments';
import { apiError, sameOrigin } from '@/lib/http';
import { isDemoMode } from '@/lib/demo-mode';

const schema = z.strictObject({
  token: orderToken.optional(),
  admin: z.boolean().optional(),
  resume: z.boolean().optional(),
});
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    sameOrigin(request);
    if (isDemoMode()) return apiError(new Error('Online payment is unavailable.'), 503);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) return apiError(new Error('Order not found.'), 404);
    const body = schema.parse(await request.json());
    if (body.admin) {
      if (!(await requireAdmin('settings').catch(() => null)))
        return apiError(new Error('Administrator access required'), 403);
    } else if (!(await customerOrder(id, body.token)))
      return apiError(new Error('Order not found.'), 404);
    const result = await paymentLinkFor(id, !body.admin && body.resume === true);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return apiError(
      new Error('Payment status is unavailable. Check your order before trying again.'),
      503,
    );
  }
}
