import { requireAdmin, serviceClient, type AdminArea } from '@/lib/supabase/server';
import { apiError } from '@/lib/http';
import { csvCell } from '@/lib/csv-export';

const datasets = {
  orders_data: [
    'orders',
    'id,order_number,created_at,customer_name,customer_email,customer_phone,address,address_line_2,landmark,city,state,pincode,billing_address,order_status,payment_status,fulfillment_status,subtotal,discount_amount,shipping_amount,tax_amount,total_amount,order_items(*),fulfillments(*,fulfillment_items(*))',
    'id',
    'users',
  ],
  orders: [
    'orders',
    'id,order_number,created_at,customer_name,customer_email,order_status,fulfillment_status,payment_status,total_amount',
    'id',
    'orders',
  ],
  products: ['products', '*,product_variants(*),collection_products(collection_id)', 'id', 'users'],
  inventory: [
    'product_variants',
    'id,sku,product_id,stock,inventory_mode,available,low_stock_threshold',
    'id',
    'users',
  ],
  categories: ['categories', '*', 'id', 'users'],
  collections: ['collections', '*', 'id', 'users'],
  coupons: ['coupons', '*', 'code', 'users'],
  customers: ['profiles', 'id,email,full_name,phone,created_at', 'id', 'users'],
  settings: ['site_settings', 'setting_key,setting_value,updated_at', 'setting_key', 'users'],
  content: ['website_section_versions', 'id,content,created_at', 'id', 'users'],
  newsletter: ['newsletter_subscribers', 'id,email,status,created_at', 'id', 'marketing'],
} as const;
export async function GET(request: Request) {
  const name = new URL(request.url).searchParams.get('dataset') || 'orders';
  if (!Object.hasOwn(datasets, name)) return apiError(new Error('Unknown export dataset'), 404);
  const [table, columns, sort, area] = datasets[name as keyof typeof datasets];
  try {
    await requireAdmin(area as AdminArea);
  } catch {
    return apiError(new Error('Administrator access required'), 403);
  }
  const db = serviceClient();
  const csv = ['orders', 'newsletter', 'inventory', 'customers'].includes(name);
  const { data, error } = await db.from(table).select(columns).order(sort).limit(1);
  if (error) return apiError(new Error('Export unavailable'), 503);
  const keys = csv ? columns.split(',') : [];
  const encoder = new TextEncoder();
  let offset = 0;
  let more = data?.length === 1;
  let started = false;
  const body = new ReadableStream({
    async pull(controller) {
      if (!started) {
        started = true;
        controller.enqueue(
          encoder.encode(csv ? (keys.length ? keys.join(',') + '\r\n' : '') : '['),
        );
        return;
      }
      if (!more) {
        if (!csv) controller.enqueue(encoder.encode(']'));
        controller.close();
        return;
      }
      let query = db
        .from(table)
        .select(columns)
        .order(sort)
        .range(offset, offset + 249);
      if (name === 'settings') query = query.in('setting_key', ['commerce', 'business']);
      const rows = await query;
      if (rows.error) {
        controller.error(new Error('Export interrupted. Retry the download.'));
        return;
      }
      const records = (rows.data ?? []) as unknown as Record<string, unknown>[];
      if (records.length) {
        const chunk = csv
          ? records.map((row) => keys.map((key) => csvCell(row[key])).join(',')).join('\r\n') +
            '\r\n'
          : (offset ? ',' : '') + records.map((row) => JSON.stringify(row)).join(',');
        controller.enqueue(encoder.encode(chunk));
      }
      offset += records.length;
      more = records.length === 250;
      if (!more) {
        if (!csv) controller.enqueue(encoder.encode(']'));
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: {
      'Content-Type': csv ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
      'Content-Disposition':
        'attachment; filename="smoke-stereo-' + name + (csv ? '.csv' : '.json') + '"',
      'Cache-Control': 'no-store',
    },
  });
}
