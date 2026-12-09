import { NextResponse } from 'next/server';
import { paymentProvider, paymentCallback, applyVerifiedLink } from '@/lib/payments';
import { isDemoMode } from '@/lib/demo-mode';
export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = new URL('/checkout/payment-result', url);
  const provider = paymentProvider();
  try {
    if (!provider || isDemoMode()) throw new Error('Payments unavailable');
    const parsed = paymentCallback.parse(Object.fromEntries(url.searchParams));
    const fields = [
      parsed.razorpay_payment_link_id,
      parsed.razorpay_payment_link_reference_id,
      parsed.razorpay_payment_link_status,
      parsed.razorpay_payment_id,
    ];
    if (!provider.verifyCallback(fields, parsed.razorpay_signature))
      throw new Error('Invalid signature');
    const link = await provider.fetch(parsed.razorpay_payment_link_id);
    if (link.status === 'paid')
      await applyVerifiedLink(
        link,
        'callback:' + parsed.razorpay_payment_id,
        parsed.razorpay_payment_link_reference_id.slice(3),
        parsed.razorpay_payment_id,
      );
  } catch {
    // The private order page and webhook remain available for reconciliation.
  }
  return NextResponse.redirect(result, {
    headers: { 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' },
  });
}
