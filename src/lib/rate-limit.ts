import 'server-only';
import { createHmac } from 'node:crypto';
import { serviceClient } from './supabase/server';

export async function allowRequest(
  request: Request,
  scope: string,
  limit: number,
  identity?: string,
) {
  const secret = process.env.ORDER_LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Request limits are unavailable');
  // Vercel provides its platform-controlled address. Other hosts are grouped
  // into a shared anonymous bucket unless a verified account is available.
  const subject =
    identity ??
    (process.env.VERCEL === '1'
      ? request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
      : null) ??
    'anonymous';
  const hash = createHmac('sha256', secret).update(subject).digest('hex');
  const { data, error } = await serviceClient().rpc('store_allow_request', {
    p_scope: scope,
    p_subject: hash,
    p_limit: limit,
  });
  if (error) throw new Error('Request limits are unavailable');
  return data === true;
}
