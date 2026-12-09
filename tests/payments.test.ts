import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), fetcher: vi.fn() }));
vi.mock('../src/lib/supabase/server', () => ({ serviceClient: () => ({ rpc: mocks.rpc }) }));
vi.mock('../src/lib/orders', () => ({ guestToken: vi.fn(), sendConfirmation: vi.fn() }));
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));
import { POST } from '../src/app/api/payments/webhook/route';
import { validHmac } from '../src/lib/payments';

const id = 'f67cd803-b5ec-40d7-87e9-b93ed1b1b340';
const reference = 'SS-' + id;
const link = 'plink_Test1234';
const secret = 'test-webhook-key';
const event = JSON.stringify({
  event: 'payment_link.paid',
  payload: { payment_link: { entity: { id: link, reference_id: reference } } },
});
const signature = (body: string) => createHmac('sha256', secret).update(body).digest('hex');
const signed = (body = event, mac = signature(body)) =>
  new Request('https://example.invalid/api/payments/webhook', {
    method: 'POST',
    headers: { 'x-razorpay-event-id': 'evt_duplicate', 'x-razorpay-signature': mac },
    body,
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('RAZORPAY_KEY_ID', 'rzp_test_fixture');
  vi.stubEnv('RAZORPAY_KEY_SECRET', 'test-api-secret');
  vi.stubEnv('RAZORPAY_WEBHOOK_SECRET', secret);
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.invalid');
  vi.stubEnv('DEMO_CATALOG_ENABLED', 'false');
  vi.stubGlobal('fetch', mocks.fetcher);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Razorpay webhook verification', () => {
  it('uses the exact raw body and rejects invalid signatures', async () => {
    expect(validHmac(secret, event, signature(event))).toBe(true);
    expect((await POST(signed(' ' + event, signature(event)))).status).toBe(401);
    expect(mocks.fetcher).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('requires an independently retrieved captured payment and uses the replay key', async () => {
    mocks.fetcher.mockImplementation(async () =>
      Response.json({
        id: link,
        reference_id: reference,
        amount: 150000,
        amount_paid: 150000,
        currency: 'INR',
        expire_by: 1900000000,
        accept_partial: false,
        status: 'paid',
        short_url: 'https://rzp.io/i/Test1234',
        payments: [
          {
            payment_id: 'pay_Test1234',
            plink_id: link,
            amount: 150000,
            method: 'upi',
            status: 'captured',
          },
        ],
      }),
    );
    mocks.rpc.mockResolvedValue({ data: 'replayed', error: null });
    expect((await POST(signed())).status).toBe(200);
    expect((await POST(signed())).status).toBe(200);
    expect(mocks.rpc).toHaveBeenNthCalledWith(
      2,
      'store_apply_payment_link',
      expect.objectContaining({
        p_order: id,
        p_link: link,
        p_event: 'webhook:evt_duplicate',
        p_payment: 'pay_Test1234',
        p_currency: 'INR',
        p_paid: 150000,
      }),
    );
  });
  it('does not accept the claimed paid status when the gateway still reports created', async () => {
    mocks.fetcher.mockResolvedValue(
      Response.json({
        id: link,
        reference_id: reference,
        amount: 150000,
        amount_paid: 0,
        currency: 'INR',
        expire_by: 1900000000,
        accept_partial: false,
        status: 'created',
        short_url: 'https://rzp.io/i/Test1234',
        payments: null,
      }),
    );
    expect((await POST(signed())).status).toBe(503);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
