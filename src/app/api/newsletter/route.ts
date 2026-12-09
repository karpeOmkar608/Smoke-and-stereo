import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { NextResponse } from 'next/server';
import { serviceClient } from '@/lib/supabase/server';
import { sameOrigin, apiError } from '@/lib/http';
import { tokenHash } from '@/lib/orders';
import { isDemoMode } from '@/lib/demo-mode';
import { allowRequest } from '@/lib/rate-limit';
const schema = z.strictObject({
  email: z.email().max(254),
  consent: z.literal(true),
  action: z.literal('unsubscribe').optional(),
});
const unsubscribe = z.strictObject({
  action: z.literal('unsubscribe'),
  token: z.string().regex(/^[a-f0-9]{64}$/),
});

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    if (isDemoMode()) return NextResponse.json({ demo: true });
    if (Number(request.headers.get('content-length')) > 8192)
      return apiError(new Error('Invalid request.'), 413);
    const body: unknown = await request.json();
    const removal = unsubscribe.safeParse(body);
    const db = serviceClient();
    if (removal.success) {
      const { data, error } = await db.rpc('store_unsubscribe', {
        p_hash: tokenHash(removal.data.token),
      });
      if (error || !data) return apiError(new Error('This unsubscribe link is invalid.'), 404);
      return NextResponse.json({ ok: true });
    }
    const { email } = schema.parse(body);
    if (!(await allowRequest(request, 'newsletter', 10)))
      return apiError(new Error('Too many attempts. Try again shortly.'), 429);
    const token = randomBytes(32).toString('hex');
    const { data, error } = await db.rpc('store_subscribe', {
      p_email: email.toLowerCase(),
      p_source: 'storefront',
      p_hash: tokenHash(token),
    });
    if (error) throw new Error('Subscriptions unavailable');
    const unsubscribeUrl = data
      ? new URL('/newsletter/unsubscribe?token=' + token, request.url).href
      : undefined;
    return NextResponse.json(
      { ok: true, unsubscribeUrl },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return apiError(new Error('Check your email and consent, then try again.'));
  }
}
