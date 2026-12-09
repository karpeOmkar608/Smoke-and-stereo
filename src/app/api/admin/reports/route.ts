import { z } from 'zod';
import { requireAdmin, serviceClient } from '@/lib/supabase/server';
import { apiError } from '@/lib/http';
import { csvCell } from '@/lib/csv-export';

const tables = {
  daily: ['date', 'orders', 'paid'],
  items: ['sku', 'name', 'quantity', 'gross'],
  categories: ['label', 'quantity', 'gross'],
  collections: ['label', 'quantity', 'gross'],
  methods: ['method', 'count'],
  states: ['status', 'count'],
  summary: [
    'orders',
    'customers',
    'returning',
    'gross',
    'discounts',
    'taxes',
    'paid',
    'refunds',
    'average',
    'estimate',
    'costedOrders',
    'feeUnknown',
  ],
} as const;
const schema = z.object({
  from: z.iso.datetime(),
  to: z.iso.datetime(),
  report: z.enum(['daily', 'items', 'categories', 'collections', 'methods', 'states', 'summary']),
});
export async function GET(request: Request) {
  if (!(await requireAdmin('orders').catch(() => null)))
    return apiError(new Error('Administrator access required'), 403);
  const input = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!input.success) return apiError(new Error('Select a valid report and date range.'));
  const { from, to, report } = input.data;
  const duration = new Date(to).getTime() - new Date(from).getTime();
  if (duration <= 0 || duration > 370 * 86400000)
    return apiError(new Error('Report date range is invalid.'));
  const { data, error } = await serviceClient().rpc('store_dashboard', { p_from: from, p_to: to });
  if (error) return apiError(new Error('Report unavailable.'), 503);
  const keys = tables[report];
  const rows: Record<string, unknown>[] = report === 'summary' ? [data] : data[report];
  return new Response(
    keys.join(',') +
      '\r\n' +
      rows.map((row) => keys.map((key) => csvCell(row[key])).join(',')).join('\r\n'),
    {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="smoke-stereo-' + report + '.csv"',
        'Cache-Control': 'no-store',
      },
    },
  );
}
