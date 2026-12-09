import 'server-only';
import { createHash } from 'node:crypto';
import { serviceClient } from './supabase/server';

export function guestToken(key: string) {
  const secret = process.env.ORDER_LINK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Orders are not configured');
  return createHash('sha256').update(`${secret}:${key}`).digest('hex');
}
export function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
export async function sendConfirmation(
  order: { id: string; order_number: string; customer_email: string },
  token: string,
) {
  if (!process.env.RESEND_API_KEY || !process.env.ORDER_EMAIL_FROM) return;
  const db = serviceClient();
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `confirmation-${order.id}`,
      },
      body: JSON.stringify({
        from: process.env.ORDER_EMAIL_FROM,
        to: order.customer_email,
        subject: `Your Smoke & Stereo order ${order.order_number}`,
        text: `We've received your order ${order.order_number}. Track its current status: ${process.env.NEXT_PUBLIC_SITE_URL}/orders/${order.id}?token=${token}`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    await db
      .from('orders')
      .update({ email_status: r.ok ? 'sent' : 'failed' })
      .eq('id', order.id);
  } catch {
    await db.from('orders').update({ email_status: 'failed' }).eq('id', order.id);
  }
}
