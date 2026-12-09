import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isDemoMode } from '@/lib/demo-mode';
import { apiError, sameOrigin } from '@/lib/http';
import { serviceClient, sessionClient } from '@/lib/supabase/server';
import { allowRequest } from '@/lib/rate-limit';

const create = z.strictObject({
  action: z.literal('submit'),
  sku: z.string().min(1).max(100),
  rating: z.int().min(1).max(5),
  title: z.string().trim().min(2).max(100),
  body: z.string().trim().min(5).max(1200),
});
const report = z.strictObject({ action: z.literal('report'), id: z.uuid() });
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    if (isDemoMode()) return apiError(new Error('Reviews are unavailable in demo mode.'), 503);
    const input = z.discriminatedUnion('action', [create, report]).parse(await request.json());
    const auth = await sessionClient();
    const {
      data: { user },
    } = await auth.auth.getUser();
    if (!user) return apiError(new Error('Sign in to continue.'), 401);
    if (!(await allowRequest(request, 'reviews', 8, user.id)))
      return apiError(new Error('Too many review requests.'), 429);
    const db = serviceClient();
    const result =
      input.action === 'submit'
        ? await db.rpc('store_submit_review', {
            p_user: user.id,
            p_sku: input.sku,
            p_rating: input.rating,
            p_title: input.title,
            p_body: input.body,
          })
        : await db.rpc('store_report_review', { p_id: input.id, p_user: user.id });
    if (result.error)
      return apiError(
        new Error(
          result.error.code === '23505'
            ? 'Your review is already on file.'
            : result.error.code === 'P0001'
              ? result.error.message
              : 'Review service is unavailable.',
        ),
        409,
      );
    if (input.action === 'submit') revalidatePath('/product/' + encodeURIComponent(input.sku));
    return NextResponse.json({ ok: true });
  } catch {
    return apiError(new Error('Check your review and try again.'));
  }
}
