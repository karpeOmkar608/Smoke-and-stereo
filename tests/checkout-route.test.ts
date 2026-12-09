import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  sendConfirmation: vi.fn(),
  revalidateTag: vi.fn(),
  getUser: vi.fn(),
}));
vi.mock('next/cache', () => ({ revalidateTag: mocks.revalidateTag }));
vi.mock('../src/lib/orders', () => ({
  guestToken: () => 'temporary-guest-token',
  tokenHash: () => 'test-hash',
  sendConfirmation: mocks.sendConfirmation,
}));
vi.mock('../src/lib/supabase/server', () => ({
  serviceClient: () => ({ rpc: mocks.rpc }),
  sessionClient: async () => ({ auth: { getUser: mocks.getUser } }),
}));
vi.mock('../src/lib/rate-limit', () => ({ allowRequest: async () => true }));
import { POST } from '../src/app/api/checkout/route';

const input = {
  idempotencyKey: 'f67cd803-b5ec-40d7-87e9-b93ed1b1b340',
  customer: {
    name: 'Test Buyer',
    email: 'test@example.invalid',
    phone: '9876543210',
    address: '1 Example Street',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400001',
  },
  items: [{ sku: 'TEST-L', quantity: 1 }],
  paymentMethod: 'cod',
  termsAccepted: true,
  expectedTotal: 12251,
};
const request = (body: unknown) =>
  new Request('https://example.invalid/api/checkout', {
    method: 'POST',
    headers: { origin: 'https://example.invalid', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('COD_ENABLED', 'true');
  vi.stubEnv('DEMO_CATALOG_ENABLED', 'false');
  mocks.getUser.mockResolvedValue({ data: { user: null } });
});
afterEach(() => vi.unstubAllEnvs());

describe('first-party checkout routes', () => {
  it('prices a bag without creating an order or touching customer data', async () => {
    mocks.rpc
      .mockResolvedValueOnce({ data: false, error: null })
      .mockResolvedValueOnce({ data: { total: 12251 }, error: null });
    const response = await POST(request({ quote: true, items: input.items, coupon: ' test20 ' }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ total: 12251 });
    expect(mocks.rpc).toHaveBeenCalledWith('store_checkout', {
      p_items: input.items,
      p_coupon: 'TEST20',
      p_method: 'cod',
    });
    expect(mocks.getUser).toHaveBeenCalledOnce();
  });
  it('requires confirmed policies and a current quote', async () => {
    expect((await POST(request({ ...input, termsAccepted: undefined }))).status).toBe(400);
    expect((await POST(request({ ...input, expectedTotal: undefined }))).status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('records authenticated orders via the transactional RPC', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'customer' } } });
    mocks.rpc.mockResolvedValue({
      data: { id: 'order-id', orderNumber: 'SS-2026-001001', replayed: false },
      error: null,
    });
    const response = await POST(request(input));
    expect(response.status).toBe(201);
    expect(mocks.rpc).toHaveBeenCalledWith(
      'store_checkout',
      expect.objectContaining({
        p_items: input.items,
        p_user: 'customer',
        p_token_hash: 'test-hash',
        p_expected_total: 12251,
      }),
    );
    expect(mocks.sendConfirmation).toHaveBeenCalledOnce();
  });
  it('reuses a recorded response without duplicate email or fulfillment work', async () => {
    mocks.rpc.mockResolvedValue({ data: { id: 'order-id', replayed: true }, error: null });
    const response = await POST(request(input));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: 'order-id', token: 'temporary-guest-token' });
    expect(mocks.sendConfirmation).not.toHaveBeenCalled();
  });
  it('returns a conflict when a key is replayed with altered data', async () => {
    mocks.rpc.mockResolvedValue({ data: { conflict: true }, error: null });
    const response = await POST(request(input));
    expect(response.status).toBe(409);
    expect((await response.json()).retryWithNewKey).toBe(true);
  });
});
