import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ getUser: vi.fn(), maybeSingle: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }) }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getUser: mocks.getUser } }),
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: mocks.maybeSingle }) }),
    }),
  }),
}));
import { requireAdmin } from '../src/lib/supabase/server';
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.invalid');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test');
  mocks.getUser.mockResolvedValue({
    data: {
      user: {
        id: 'user-id',
        app_metadata: { role: 'admin' },
        user_metadata: { role: 'super_admin' },
      },
    },
  });
});
describe('admin access', () => {
  it('requires an admin membership row even with legacy or user-editable role claims', async () => {
    mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(requireAdmin()).rejects.toThrow('Administrator access required');
  });
  it('denies a deactivated super admin', async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: { role: 'super_admin', active: false },
      error: null,
    });
    await expect(requireAdmin('users')).rejects.toThrow('Administrator access required');
  });
  it('limits an active order manager to the orders area', async () => {
    mocks.maybeSingle.mockResolvedValue({
      data: { role: 'order_manager', active: true },
      error: null,
    });
    await expect(requireAdmin('orders')).resolves.toMatchObject({
      id: 'user-id',
      areas: ['orders'],
    });
    await expect(requireAdmin('settings')).rejects.toThrow('Administrator access required');
  });
});
