import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { requireAdmin, serviceClient, type AdminArea } from '@/lib/supabase/server';
import { defaults, getContent, type SiteContent } from '@/lib/content';
import { campaignAssets, CampaignSection } from '@/components/editorial';
import { CinematicHero } from '@/components/cinematic-hero';
import { money } from '@/types/commerce';
import { AdminContent } from '@/components/admin';
import { AdminShell } from '@/components/admin-session';
import { DailyCharts } from '@/components/admin-charts';
import { OrderPayment } from '@/components/order-payment';
import { CatalogueImport } from '@/components/catalogue-import';
import { ManualOrder } from '@/components/manual-order';
import {
  AdminMemberForm,
  CancelForm,
  CommerceForm,
  CopyButton,
  CouponForm,
  FulfillmentForm,
  ProductForm,
  SizeGuideForm,
  type SizeGuide,
  ShipmentForm,
  TaxonomyForm,
  VariantForm,
  BusinessForm,
  OrderNoteForm,
  RecordCodForm,
  ReviewRequestForm,
  RecordCodRefundForm,
  RecordGatewayRefundForm,
  ReviewModeration,
  MediaUploadPanel,
  GenerateVariants,
  BulkProducts,
  ProductActions,
  type BusinessSettings,
  type CustomerRequest,
  type CommerceSettings,
  type AdminOrder,
  type AdminProduct,
  type AdminVariant,
  type Coupon,
  type Taxonomy,
} from '@/components/admin-forms';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Store administration', robots: { index: false, follow: false } };
const links = [
  ['Overview', 'Dashboard', 'dashboard', 'orders'],
  ['Overview', 'Analytics', 'analytics', 'orders'],
  ['Catalogue', 'Products', 'products', 'catalogue'],
  ['Catalogue', 'Add product', 'products/new', 'catalogue'],
  ['Catalogue', 'Categories', 'categories', 'catalogue'],
  ['Catalogue', 'Collections', 'collections', 'catalogue'],
  ['Catalogue', 'Drops', 'drops', 'catalogue'],
  ['Catalogue', 'Inventory', 'inventory', 'catalogue'],
  ['Catalogue', 'Size guides', 'size-guides', 'catalogue'],
  ['Sales', 'Orders', 'orders', 'orders'],
  ['Sales', 'Manual fulfillment', 'fulfillment', 'orders'],
  ['Sales', 'Shipments', 'shipments', 'orders'],
  ['Sales', 'Customers', 'customers', 'orders'],
  ['Sales', 'Returns & refunds', 'returns', 'orders'],
  ['Marketing', 'Discounts & coupons', 'discounts', 'catalogue'],
  ['Marketing', 'Product reviews', 'reviews', 'marketing'],
  ['Marketing', 'Newsletter subscribers', 'newsletter', 'marketing'],
  ['Website', 'Media library', 'media', 'content'],
  ['Website', 'Homepage & editorial', 'content/homepage', 'content'],
  ['Website', 'Navigation', 'content/navigation', 'content'],
  ['Website', 'Policy pages', 'content/pages', 'content'],
  ['Website', 'Content preview', 'content/preview', 'content'],
  ['Settings', 'Store, payments & shipping', 'settings', 'settings'],
  ['Settings', 'Admin users', 'settings/users', 'users'],
  ['Settings', 'Activity log', 'settings/activity', 'users'],
  ['Settings', 'Backup & export', 'settings/backup', 'users'],
] as const satisfies readonly (readonly [string, string, string, AdminArea])[];
type Filters = Record<string, string | string[] | undefined>;
type Db = ReturnType<typeof serviceClient>;
const pageSize = 25;
const dates = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
const pretty = (value: string) => value.replaceAll('_', ' ');
const localDate = (value: string) => dates.format(new Date(value));
const text = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value.slice(0, 120) : '';
const pageOf = (filters: Filters) =>
  Math.min(10000, Math.max(1, Number.parseInt(text(filters.page), 10) || 1));
const range = (page: number) => [(page - 1) * pageSize, page * pageSize - 1] as const;
const validId = (id: string) => z.uuid().safeParse(id).success;

function Pagination({
  base,
  page,
  count,
  filters,
}: {
  base: string;
  page: number;
  count: number;
  filters: Filters;
}) {
  function href(value: number) {
    const params = new URLSearchParams();
    for (const [key, field] of Object.entries(filters))
      if (typeof field === 'string' && key !== 'page') params.set(key, field);
    params.set('page', String(value));
    return base + '?' + params.toString();
  }
  return (
    <div className="studio-controls studio-pagination">
      {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
      <span>
        Page {page} · {count} records
      </span>
      {page * pageSize < count && <Link href={href(page + 1)}>Next</Link>}
    </div>
  );
}
function checkedRows<T>(result: { data: T | null; error: unknown }) {
  if (result.error || result.data === null) throw new Error('Admin data unavailable');
  return result.data;
}
function DataTable({
  head,
  rows,
  empty = 'No records.',
}: {
  head: string[];
  rows: React.ReactNode[][];
  empty?: string;
}) {
  if (!rows.length) return <div className="studio-panel">{empty}</div>;
  return (
    <div className="studio-table">
      <table>
        <thead>
          <tr>
            {head.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function rangeDates(filters: Filters) {
  const now = new Date();
  const dateString = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const today = new Date(dateString + 'T00:00:00+05:30');
  const day = 86400000;
  const year = Number(dateString.slice(0, 4));
  const month = Number(dateString.slice(5, 7));
  const monthStart = (offset: number) => new Date(Date.UTC(year, month - 1 + offset, 1) - 19800000);
  const end = new Date(today.getTime() + day);
  const preset = text(filters.period) || '30';
  const starts = {
    today,
    yesterday: new Date(+today - day),
    '7': new Date(+today - 6 * day),
    '30': new Date(+today - 29 * day),
    month: monthStart(0),
    previous_month: monthStart(-1),
    year: new Date(Date.UTC(year, 0, 1) - 19800000),
  };
  const from = z.iso.date().safeParse(text(filters.from));
  const to = z.iso.date().safeParse(text(filters.to));
  if (
    preset === 'custom' &&
    from.success &&
    to.success &&
    from.data <= to.data &&
    new Date(to.data).getTime() - new Date(from.data).getTime() <= 366 * day
  )
    return {
      preset,
      from: new Date(from.data + 'T00:00:00+05:30'),
      to: new Date(+new Date(to.data + 'T00:00:00+05:30') + day),
    };
  return {
    preset,
    from: starts[preset as keyof typeof starts] ?? starts['30'],
    to: preset === 'yesterday' ? today : preset === 'previous_month' ? monthStart(0) : end,
  };
}
async function Dashboard({
  db,
  filters,
  analytics,
}: {
  db: Db;
  filters: Filters;
  analytics: boolean;
}) {
  const period = rangeDates(filters);
  const { data, error } = await db.rpc('store_dashboard', {
    p_from: period.from.toISOString(),
    p_to: period.to.toISOString(),
  });
  if (error) throw new Error('Dashboard unavailable');
  type SalesBreakdown = { label: string; quantity: number; gross: number };
  const totals = data as Record<string, number> & {
    daily: { date: string; orders: number; paid: number }[];
    items: { sku: string; name: string; quantity: number; gross: number }[];
    categories: SalesBreakdown[];
    collections: SalesBreakdown[];
    states: { status: string; count: number }[];
    methods: { method: string; count: number }[];
  };
  const counts = [
    ['Orders', totals.orders],
    ['Customers with orders', totals.customers],
    ['Active products', totals.products],
    ['Recorded paid revenue', money(totals.paid)],
    ['Gross paid merchandise sales', money(totals.gross)],
    ['Discounts on paid orders', money(totals.discounts)],
    ['Tax on paid orders', money(totals.taxes)],
    ['Net paid merchandise sales', money(totals.gross - totals.discounts)],
    ['Recorded refunds', money(totals.refunds)],
    ['Net payment receipts', money(totals.paid - totals.refunds)],
    ['Average paid order', money(totals.average)],
    ['Estimated merchandise contribution', totals.costedOrders ? money(totals.estimate) : '—'],
    ['Returning customers', totals.returning],
    ['New customers', totals.customers - totals.returning],
    ['Pending orders', totals.pending],
    ['Awaiting fulfillment', totals.awaiting],
    ['Shipped', totals.shipped],
    ['Delivered', totals.delivered],
    ['Cancelled', totals.cancelled],
    ['Low-stock variants', totals.low],
    ['Out-of-stock variants', totals.out],
  ];
  return (
    <>
      <form
        className="studio-controls studio-filters"
        action={analytics ? '/admin/analytics' : '/admin/dashboard'}
      >
        <label>
          Period
          <select name="period" defaultValue={period.preset}>
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="month">This month</option>
            <option value="previous_month">Last month</option>
            <option value="year">This year</option>
            <option value="custom">Custom range</option>
          </select>
        </label>
        <label>
          From
          <input type="date" name="from" defaultValue={text(filters.from)} />
        </label>
        <label>
          Through
          <input type="date" name="to" defaultValue={text(filters.to)} />
        </label>
        <button>Apply dates</button>
      </form>
      <div className="studio-metrics">
        {counts.map(([name, value]) => (
          <div className="studio-panel" key={name}>
            <span>{name}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <DailyCharts data={totals.daily} />
      {totals.costedOrders > 0 && (
        <p>
          Contribution uses immutable item costs for {totals.costedOrders} paid orders, before
          refunds.{' '}
          {totals.feeUnknown > 0 && `${totals.feeUnknown} orders have no configured fee estimate.`}
        </p>
      )}
      <h2>Daily recorded sales</h2>
      <DataTable
        head={['Date (IST)', 'Orders', 'Recorded paid revenue']}
        rows={totals.daily.map((day) => [day.date, day.orders, money(day.paid)])}
        empty="No orders in this period."
      />
      {analytics && (
        <>
          <div className="studio-controls">
            {['daily', 'summary', 'items', 'categories', 'collections', 'methods', 'states'].map(
              (report) => (
                <a
                  key={report}
                  href={
                    '/api/admin/reports?' +
                    new URLSearchParams({
                      report,
                      from: period.from.toISOString(),
                      to: period.to.toISOString(),
                    }).toString()
                  }
                >
                  Download {report} CSV
                </a>
              ),
            )}
          </div>
          <h2>Bestsellers by units</h2>
          <DataTable
            head={['Product', 'SKU', 'Units', 'Gross item sales']}
            rows={totals.items.map((item) => [
              item.name,
              item.sku,
              item.quantity,
              money(item.gross),
            ])}
          />
          <h2>Sales by current category</h2>
          <DataTable
            head={['Category', 'Units', 'Gross item sales']}
            rows={totals.categories.map((row) => [row.label, row.quantity, money(row.gross)])}
          />
          <h2>Sales by current collection</h2>
          <DataTable
            head={['Collection', 'Units', 'Gross item sales']}
            rows={totals.collections.map((row) => [row.label, row.quantity, money(row.gross)])}
          />
          <h2>Order statuses</h2>
          <DataTable
            head={['Status', 'Orders']}
            rows={totals.states.map((row) => [pretty(row.status), row.count])}
          />
          <h2>Recorded payment methods</h2>
          <DataTable
            head={['Method', 'Payments']}
            rows={totals.methods.map((row) => [pretty(row.method), row.count])}
          />
        </>
      )}
      <div className="studio-controls">
        <Link href="/admin/orders">Browse orders</Link>
        <Link href="/admin/fulfillment">Open fulfillment queue</Link>
      </div>
    </>
  );
}
async function Products({ db, filters }: { db: Db; filters: Filters }) {
  const page = pageOf(filters);
  const q = text(filters.q).replace(/[%_]/g, '');
  const status = text(filters.status);
  let query = db
    .from('products')
    .select('id,sku,name,status,price_paise,product_variants(count)', { count: 'exact' });
  if (q) query = query.ilike('name', '%' + q + '%');
  if (['active', 'archived', 'draft'].includes(status)) query = query.eq('status', status);
  const result = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(...range(page));
  const products = checkedRows(result);
  return (
    <>
      <form className="studio-controls studio-filters">
        <label>
          Product name
          <input name="q" defaultValue={q} />
        </label>
        <label>
          Status
          <select name="status" defaultValue={status}>
            <option value="">All statuses</option>
            <option>draft</option>
            <option>active</option>
            <option>archived</option>
          </select>
        </label>
        <button>Filter</button>
        <Link href="/admin/products/new">Add product</Link>
      </form>
      <CatalogueImport dataset="products" />
      <DataTable
        head={['Product', 'SKU', 'Status', 'Base price', 'Variants']}
        rows={products.map((p) => [
          <Link key={p.id} href={'/admin/products/' + p.id}>
            {p.name}
          </Link>,
          p.sku,
          p.status,
          money(p.price_paise),
          p.product_variants[0]?.count ?? 0,
        ])}
      />
      {!!products.length && (
        <details className="studio-panel">
          <summary>Bulk update products on this page</summary>
          <BulkProducts rows={products} />
        </details>
      )}
      <Pagination base="/admin/products" page={page} count={result.count ?? 0} filters={filters} />
    </>
  );
}
async function ProductEditor({ db, id }: { db: Db; id: string }) {
  if (id !== 'new' && !validId(id)) notFound();
  const [categories, collections, guides, product, variants] = await Promise.all([
    db.from('categories').select('*').order('name').limit(1000),
    db.from('collections').select('*').order('name').limit(1000),
    db.from('size_guides').select('id,name,content').order('name').limit(1000),
    id === 'new'
      ? null
      : db
          .from('products')
          .select('*,collection_products(collection_id)')
          .eq('id', id)
          .maybeSingle(),
    id === 'new'
      ? null
      : db.from('product_variants').select('*').eq('product_id', id).order('sku').limit(250),
  ]);
  if (product?.error) throw new Error('Product unavailable');
  if (product && !product.data) notFound();
  return (
    <>
      <section className="studio-panel">
        <ProductForm
          product={product?.data as AdminProduct | undefined}
          categories={checkedRows(categories) as Taxonomy[]}
          collections={checkedRows(collections) as Taxonomy[]}
          guides={checkedRows(guides) as SizeGuide[]}
        />
      </section>
      {product?.data && (
        <ProductActions
          id={id}
          canDelete={product.data.status === 'draft' && variants?.data?.length === 0}
        />
      )}
      {variants && (
        <>
          <h2>Variants</h2>
          <details className="studio-panel">
            <summary>Generate sizes and colours</summary>
            <GenerateVariants id={id} />
          </details>
          {checkedRows(variants).map((row: AdminVariant) => (
            <details key={row.id} className="studio-panel">
              <summary>
                {row.sku} · {row.size} {row.colour} ·{' '}
                {row.inventory_mode === 'stock' ? row.stock + ' in stock' : 'made to order'}
              </summary>
              <VariantForm productId={id} variant={row} />
            </details>
          ))}
          <details className="studio-panel">
            <summary>Add variant</summary>
            <VariantForm productId={id} />
          </details>
        </>
      )}
    </>
  );
}
async function TaxonomyPage({
  db,
  table,
  filters,
  drops = false,
}: {
  db: Db;
  table: 'categories' | 'collections';
  filters: Filters;
  drops?: boolean;
}) {
  const page = pageOf(filters);
  let query = db.from(table).select('*', { count: 'exact' });
  if (drops) query = query.neq('drop_number', '');
  const [result, parentRows] = await Promise.all([
    query
      .order('display_order')
      .order('name')
      .order('id')
      .range(...range(page)),
    table === 'categories' ? db.from('categories').select('*').order('name').limit(1000) : null,
  ]);
  const parents = parentRows ? (checkedRows(parentRows) as Taxonomy[]) : [];
  return (
    <>
      <details className="studio-panel">
        <summary>{table === 'categories' ? 'Add category' : 'Add collection'}</summary>
        <TaxonomyForm table={table} parents={parents} />
      </details>
      {checkedRows(result).map((row: Taxonomy) => (
        <details key={row.id} className="studio-panel">
          <summary>
            {row.name} · {row.visible ? 'Visible' : 'Hidden'}
          </summary>
          <TaxonomyForm table={table} row={row} parents={parents} />
        </details>
      ))}
      <Pagination
        base={'/admin/' + (drops ? 'drops' : table)}
        page={page}
        count={result.count ?? 0}
        filters={filters}
      />
    </>
  );
}
async function Inventory({ db, filters }: { db: Db; filters: Filters }) {
  const page = pageOf(filters);
  const [stock, history] = await Promise.all([
    db
      .from('product_variants')
      .select(
        'id,sku,stock,inventory_mode,available,low_stock_threshold,products(id,name),inventory_reservations(quantity)',
        { count: 'exact' },
      )
      .eq('inventory_reservations.state', 'held')
      .order('sku')
      .range(...range(page)),
    db
      .from('inventory_movements')
      .select('id,delta,balance,reason,created_at,product_variants(sku)')
      .order('id', { ascending: false })
      .limit(25),
  ]);
  return (
    <>
      <CatalogueImport dataset="inventory" />
      <DataTable
        head={['SKU', 'Product', 'Mode', 'Units available', 'Reserved', 'State']}
        rows={checkedRows(stock).map((row) => {
          const product = row.products as unknown as { id: string; name: string };
          return [
            row.sku,
            <Link key={product.id} href={'/admin/products/' + product.id}>
              {product.name}
            </Link>,
            pretty(row.inventory_mode),
            row.inventory_mode === 'stock' ? (row.available ? row.stock : 0) : 'Made to order',
            row.inventory_reservations.reduce((sum, hold) => sum + hold.quantity, 0),
            !row.available
              ? 'Unavailable'
              : row.inventory_mode === 'made_to_order'
                ? 'Available'
                : row.stock === 0
                  ? 'Out of stock'
                  : row.stock <= row.low_stock_threshold
                    ? 'Low stock'
                    : 'Available',
          ];
        })}
      />
      <Pagination base="/admin/inventory" page={page} count={stock.count ?? 0} filters={filters} />
      <h2>Recent stock movements</h2>
      <DataTable
        head={['Date', 'SKU', 'Change', 'Balance', 'Reason']}
        rows={checkedRows(history).map((row) => [
          localDate(row.created_at),
          (row.product_variants as unknown as { sku: string })?.sku,
          row.delta,
          row.balance,
          row.reason,
        ])}
      />
    </>
  );
}
async function Orders({
  db,
  filters,
  mode,
}: {
  db: Db;
  filters: Filters;
  mode: 'orders' | 'fulfillment' | 'shipments';
}) {
  const page = pageOf(filters);
  const q = text(filters.q).replace(/[^\p{L}\p{N} @.+-]/gu, '');
  const state = text(filters.status);
  const payment = text(filters.payment);
  const day = z.iso.date().safeParse(text(filters.date));
  let query = db
    .from('orders')
    .select(
      'id,order_number,customer_name,customer_phone,fulfillment_status,order_status,payment_status,total_amount,created_at',
      { count: 'exact' },
    );
  if (mode === 'fulfillment')
    query = query
      .in('fulfillment_status', [
        'awaiting_submission',
        'submitted',
        'partially_shipped',
        'legacy_review',
      ])
      .not('order_status', 'in', '(cancelled,refunded,delivered)');
  if (mode === 'shipments')
    query = query.in('fulfillment_status', ['partially_shipped', 'shipped', 'delivered']);
  if (q)
    query = query.or(
      ['order_number', 'customer_name', 'customer_phone', 'customer_email']
        .map((field) => field + '.ilike.%' + q + '%')
        .join(','),
    );
  if (
    [
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled',
      'refunded',
      'pending_payment',
    ].includes(state)
  )
    query = query.eq('order_status', state);
  if (['unpaid', 'pending', 'paid', 'failed', 'refunded'].includes(payment))
    query = query.eq('payment_status', payment);
  if (day.success) {
    const start = new Date(day.data + 'T00:00:00+05:30');
    query = query
      .gte('created_at', start.toISOString())
      .lt('created_at', new Date(+start + 86400000).toISOString());
  }
  const result = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(...range(page));
  return (
    <>
      <form className="studio-controls studio-filters">
        <label>
          Order or customer
          <input name="q" defaultValue={q} />
        </label>
        <label>
          Order status
          <select name="status" defaultValue={state}>
            <option value="">All</option>
            {[
              'confirmed',
              'processing',
              'shipped',
              'delivered',
              'cancelled',
              'refunded',
              'pending_payment',
            ].map((s) => (
              <option key={s} value={s}>
                {pretty(s)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Payment
          <select name="payment" defaultValue={payment}>
            <option value="">All</option>
            {['unpaid', 'pending', 'paid', 'failed', 'refunded'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Order date
          <input type="date" name="date" defaultValue={text(filters.date)} />
        </label>
        <button>Filter</button>
        <Link href="/api/admin/export">Download orders CSV</Link>
        {mode === 'orders' && <Link href="/admin/orders/new">Add manual order</Link>}
      </form>
      <DataTable
        head={[
          'Order',
          'Placed (IST)',
          'Customer',
          'Amount',
          'Payment',
          'Order status',
          'Fulfillment',
        ]}
        rows={checkedRows(result).map((row) => [
          <Link key={row.id} href={'/admin/orders/' + row.id}>
            {row.order_number}
          </Link>,
          localDate(row.created_at),
          row.customer_name,
          money(row.total_amount),
          pretty(row.payment_status),
          pretty(row.order_status),
          pretty(row.fulfillment_status),
        ])}
      />
      <Pagination base={'/admin/' + mode} page={page} count={result.count ?? 0} filters={filters} />
    </>
  );
}
async function OrderDetail({
  db,
  id,
  canReconcile,
}: {
  db: Db;
  id: string;
  canReconcile: boolean;
}) {
  if (!validId(id)) notFound();
  const [result, timeline, notes, legacy] = await Promise.all([
    db
      .from('orders')
      .select(
        'id,order_number,order_status,fulfillment_status,payment_status,payment_method,customer_name,customer_phone,customer_email,address,address_line_2,landmark,city,state,pincode,total_amount,created_at,order_items(id,external_sku,product_name_snapshot,selected_variant,quantity,unit_price),fulfillments(id,supplier_name,supplier_reference,status,courier,tracking_number,tracking_url,supplier_payment_status,dispatched_at,delivered_at,fulfillment_items(order_item_id,quantity))',
      )
      .eq('id', id)
      .maybeSingle(),
    db
      .from('order_status_history')
      .select('id,status,reason,created_at')
      .eq('order_id', id)
      .order('id', { ascending: false })
      .limit(100),
    db
      .from('order_admin_notes')
      .select('id,note,created_at')
      .eq('order_id', id)
      .order('created_at', { ascending: false })
      .limit(50),
    db
      .from('integration_attempts')
      .select('id,status,created_at')
      .eq('order_id', id)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);
  if (result.error) throw new Error('Order unavailable');
  if (!result.data) notFound();
  const order = result.data as AdminOrder & { payment_method: string };
  const destination = [
    order.address,
    order.address_line_2,
    order.landmark,
    order.city,
    order.state,
    order.pincode,
    'India',
  ]
    .filter(Boolean)
    .join(', ');
  const items = order.order_items
    .map(
      (i) =>
        i.product_name_snapshot +
        ' · ' +
        i.external_sku +
        ' · ' +
        i.selected_variant +
        ' × ' +
        i.quantity,
    )
    .join('\n');
  const canFulfill =
    order.fulfillment_status !== 'legacy_review' &&
    ['confirmed', 'processing'].includes(order.order_status) &&
    (order.payment_method === 'cod' || order.payment_status === 'paid');
  const canCancel =
    canFulfill &&
    order.payment_status === 'unpaid' &&
    order.fulfillments.every((row) => ['failed', 'cancelled'].includes(row.status));
  return (
    <>
      <section className="studio-panel">
        <h2>{order.order_number}</h2>
        <p>
          {localDate(order.created_at)} · {money(order.total_amount)} · {pretty(order.order_status)}{' '}
          · {pretty(order.payment_status)} / {order.payment_method.toUpperCase()}
        </p>
        <p>
          {order.customer_name} · {order.customer_email} · {order.customer_phone}
          <br />
          {destination}
        </p>
        <div className="studio-controls">
          <CopyButton label="Copy name" value={order.customer_name} />
          <CopyButton label="Copy mobile" value={order.customer_phone} />
          <CopyButton label="Copy address" value={destination} />
          <CopyButton label="Copy PIN" value={order.pincode} />
          <CopyButton label="Copy items" value={items} />
          <CopyButton
            label="Copy fulfillment summary"
            value={[
              order.order_number,
              order.customer_name,
              order.customer_phone,
              destination,
              items,
            ].join('\n')}
          />
          <a href={'/api/orders/' + id + '/document?admin=1&type=packing'}>Download packing slip</a>
          {['paid', 'partially_refunded', 'refunded'].includes(order.payment_status) && (
            <a href={'/api/orders/' + id + '/document?admin=1'}>Download invoice</a>
          )}
        </div>
      </section>
      <DataTable
        head={['Item', 'SKU', 'Variant', 'Quantity', 'Unit price']}
        rows={order.order_items.map((item) => [
          item.product_name_snapshot,
          item.external_sku,
          item.selected_variant,
          item.quantity,
          money(item.unit_price),
        ])}
      />
      {order.fulfillment_status === 'legacy_review' && (
        <details className="studio-panel">
          <summary>Review legacy supplier activity</summary>
          <p>
            Confirm any previous submission on the supplier’s website before moving this order to
            the manual queue.
          </p>
          {checkedRows(legacy).map((attempt) => (
            <p key={attempt.id}>
              {localDate(attempt.created_at)} · {pretty(attempt.status)}
            </p>
          ))}
          {['confirmed', 'processing'].includes(order.order_status) && (
            <OrderNoteForm id={id} legacy />
          )}
        </details>
      )}
      <h2>Manual fulfillment</h2>
      {order.fulfillments.map((row) => (
        <details className="studio-panel" key={row.id}>
          <summary>
            {row.supplier_name} · {row.supplier_reference} · {pretty(row.status)}
          </summary>
          <p>
            {row.fulfillment_items
              .map(
                (line) =>
                  (order.order_items.find((item) => item.id === line.order_item_id)?.external_sku ??
                    '') +
                  ' × ' +
                  line.quantity,
              )
              .join(', ')}
          </p>
          <ShipmentForm orderId={order.id} row={row} />
        </details>
      ))}
      {canFulfill && (
        <details className="studio-panel">
          <summary>Record a supplier submission</summary>
          <FulfillmentForm order={order} />
        </details>
      )}
      {canCancel && (
        <details className="studio-panel">
          <summary>Cancel eligible order</summary>
          <CancelForm id={id} />
        </details>
      )}
      {canReconcile && order.order_status === 'pending_payment' && (
        <section className="studio-panel">
          <OrderPayment id={id} admin />
        </section>
      )}
      {canReconcile &&
        order.payment_method === 'cod' &&
        order.payment_status === 'unpaid' &&
        order.fulfillment_status === 'delivered' && (
          <details className="studio-panel">
            <summary>Reconcile cash on delivery</summary>
            <RecordCodForm id={id} />
          </details>
        )}
      <h2>Internal notes</h2>
      <section className="studio-panel">
        {checkedRows(notes).map((entry) => (
          <p key={entry.id}>
            <small>{localDate(entry.created_at)}</small> · {entry.note}
          </p>
        ))}
        <OrderNoteForm id={id} />
      </section>
      <h2>Order timeline</h2>
      <DataTable
        head={['Date (IST)', 'Status', 'Reason']}
        rows={checkedRows(timeline).map((event) => [
          localDate(event.created_at),
          pretty(event.status),
          event.reason ?? '',
        ])}
      />
    </>
  );
}
async function Other({
  db,
  section,
  filters,
  canReconcile,
}: {
  db: Db;
  section: string;
  filters: Filters;
  canReconcile: boolean;
}) {
  const page = pageOf(filters);
  if (section.startsWith('content/')) {
    const [published, result] = await Promise.all([
      getContent(),
      db
        .from('site_settings')
        .select('setting_value,updated_at')
        .eq('setting_key', 'content_draft')
        .maybeSingle()
        .overrideTypes<
          { setting_value: Partial<SiteContent>; updated_at: string },
          { merge: false }
        >(),
    ]);
    if (result.error) throw new Error('Content draft unavailable');
    const draft = result.data ? { ...defaults, ...result.data.setting_value } : null;
    const content = draft ?? published;
    if (section === 'content/preview')
      return (
        <div>
          <p className="studio-panel">
            {draft ? 'Saved draft preview' : 'Currently published content'}
          </p>
          <p className="studio-panel">{content.announcement}</p>
          <CinematicHero
            image={content.heroImage || campaignAssets.hero}
            title={content.heroTitle}
            copy={content.heroCopy}
          />
          <CampaignSection image={content.campaignImage || campaignAssets.campaign} />
        </div>
      );
    return (
      <AdminContent
        key={result.data?.updated_at ?? 'published'}
        content={content}
        draft={Boolean(draft)}
        fields={
          section === 'content/navigation'
            ? ['headerLinks', 'footerLinks']
            : section === 'content/pages'
              ? [
                  'about',
                  'contactEmail',
                  'shippingPolicy',
                  'returnsPolicy',
                  'privacyPolicy',
                  'termsPolicy',
                  'cancellationPolicy',
                  'sizeGuide',
                  'manifesto',
                  'faqCopy',
                ]
              : undefined
        }
      />
    );
  }
  if (section === 'size-guides') {
    const result = await db
      .from('size_guides')
      .select('id,name,content', { count: 'exact' })
      .order('name')
      .range(...range(page));
    return (
      <>
        <details className="studio-panel">
          <summary>Add reusable size guide</summary>
          <SizeGuideForm />
        </details>
        {checkedRows(result).map((row: SizeGuide) => (
          <details className="studio-panel" key={row.id}>
            <summary>{row.name}</summary>
            <SizeGuideForm row={row} />
          </details>
        ))}
        <Pagination
          base="/admin/size-guides"
          page={page}
          count={result.count ?? 0}
          filters={filters}
        />
      </>
    );
  }
  if (section === 'settings') {
    const row = checkedRows(
      await db
        .from('site_settings')
        .select('setting_value')
        .eq('setting_key', 'commerce')
        .single()
        .overrideTypes<{ setting_value: CommerceSettings }, { merge: false }>(),
    );
    const result = await db
      .from('site_settings')
      .select('setting_value')
      .eq('setting_key', 'business')
      .maybeSingle()
      .overrideTypes<{ setting_value: BusinessSettings }, { merge: false }>();
    if (result.error) throw new Error('Business settings unavailable');
    return (
      <>
        <section className="studio-panel">
          <CommerceForm row={row.setting_value} />
        </section>
        <h2>Invoice business details</h2>
        <section className="studio-panel">
          <BusinessForm row={result.data?.setting_value} />
        </section>
      </>
    );
  }
  if (section === 'settings/backup')
    return (
      <div className="studio-panel studio-controls">
        {[
          'orders',
          'orders_data',
          'products',
          'inventory',
          'categories',
          'collections',
          'coupons',
          'customers',
          'settings',
          'content',
        ].map((key) => (
          <Link key={key} href={'/api/admin/export?dataset=' + key}>
            Export {key}
          </Link>
        ))}
      </div>
    );
  if (section === 'settings/users') {
    const result = await db
      .from('admin_users')
      .select('user_id,role,active', { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('user_id')
      .range(...range(page));
    return (
      <>
        <details className="studio-panel">
          <summary>Grant admin access</summary>
          <AdminMemberForm />
        </details>
        {checkedRows(result).map((row) => (
          <details className="studio-panel" key={row.user_id}>
            <summary>
              {row.user_id} · {pretty(row.role)} · {row.active ? 'Active' : 'Deactivated'}
            </summary>
            <AdminMemberForm row={row} />
          </details>
        ))}
        <Pagination
          base="/admin/settings/users"
          page={page}
          count={result.count ?? 0}
          filters={filters}
        />
      </>
    );
  }
  if (section === 'settings/activity') {
    const result = await db
      .from('admin_audit')
      .select('id,actor_id,action,target,created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id')
      .range(...range(page));
    return (
      <>
        <DataTable
          head={['Date (IST)', 'Actor', 'Action', 'Target']}
          rows={checkedRows(result).map((row) => [
            localDate(row.created_at),
            row.actor_id,
            pretty(row.action),
            row.target,
          ])}
        />
        <Pagination
          base="/admin/settings/activity"
          page={page}
          count={result.count ?? 0}
          filters={filters}
        />
      </>
    );
  }
  if (section === 'discounts') {
    const [result, productRows, collectionRows] = await Promise.all([
      db
        .from('coupons')
        .select('*', { count: 'exact' })
        .order('code')
        .range(...range(page)),
      db.from('products').select('id,name').order('name').limit(1000),
      db.from('collections').select('id,name').order('name').limit(1000),
    ]);
    const products = checkedRows(productRows),
      collections = checkedRows(collectionRows);
    return (
      <>
        <details className="studio-panel">
          <summary>Add coupon</summary>
          <CouponForm products={products} collections={collections} />
        </details>
        {checkedRows(result).map((row: Coupon) => (
          <details className="studio-panel" key={row.code}>
            <summary>
              {row.code} · {row.active ? 'Active' : 'Inactive'}
            </summary>
            <CouponForm row={row} products={products} collections={collections} />
          </details>
        ))}
        <Pagination
          base="/admin/discounts"
          page={page}
          count={result.count ?? 0}
          filters={filters}
        />
      </>
    );
  }
  const q = text(filters.q).replace(/[%_]/g, '');
  if (section === 'media') {
    let query = db
      .from('media_assets')
      .select('id,url,filename,bytes,width,height,created_at', { count: 'exact' });
    if (q) query = query.ilike('filename', '%' + q + '%');
    const result = await query
      .order('created_at', { ascending: false })
      .order('id')
      .range(...range(page));
    return (
      <>
        <section className="studio-panel">
          <MediaUploadPanel />
        </section>
        <form className="studio-controls studio-filters">
          <label>
            Filename
            <input name="q" defaultValue={q} />
          </label>
          <button>Search</button>
        </form>
        <DataTable
          head={['Preview', 'File', 'Dimensions', 'Size', 'URL']}
          rows={checkedRows(result).map((row) => [
            <img
              key={row.id}
              width="54"
              height="54"
              loading="lazy"
              src={row.url}
              alt={row.filename}
            />,
            row.filename,
            row.width + ' × ' + row.height,
            Math.ceil(row.bytes / 1024) + ' KB',
            <CopyButton key={row.id} value={row.url} label="Copy image URL" />,
          ])}
        />
        <Pagination base="/admin/media" page={page} count={result.count ?? 0} filters={filters} />
      </>
    );
  }
  if (section === 'reviews') {
    const state = text(filters.status);
    let query = db
      .from('product_reviews')
      .select(
        'id,rating,title,body,status,created_at,products(name),product_review_reports(count)',
        { count: 'exact' },
      );
    if (['pending', 'approved', 'rejected'].includes(state)) query = query.eq('status', state);
    const result = await query
      .order('created_at', { ascending: false })
      .order('id')
      .range(...range(page));
    const rows = checkedRows(result) as unknown as {
      id: string;
      rating: number;
      title: string;
      body: string;
      status: string;
      created_at: string;
      products: { name: string };
      product_review_reports: { count: number }[];
    }[];
    return (
      <>
        <form className="studio-controls studio-filters">
          <label>
            Status
            <select name="status" defaultValue={state}>
              <option value="">All</option>
              <option>pending</option>
              <option>approved</option>
              <option>rejected</option>
            </select>
          </label>
          <button>Filter</button>
        </form>
        {!rows.length && <p className="studio-panel">No product reviews.</p>}
        {rows.map((row) => (
          <details className="studio-panel" key={row.id}>
            <summary>
              {row.products.name} · {row.rating} / 5 · {row.status} ·{' '}
              {row.product_review_reports[0]?.count ?? 0} reports
            </summary>
            <h3>{row.title}</h3>
            <p>{row.body}</p>
            <p>{localDate(row.created_at)}</p>
            <ReviewModeration id={row.id} status={row.status} />
          </details>
        ))}
        <Pagination base="/admin/reviews" page={page} count={result.count ?? 0} filters={filters} />
      </>
    );
  }
  if (section === 'returns') {
    const result = await db
      .from('return_requests')
      .select(
        'id,order_id,kind,reason,status,pickup_details,internal_notes,created_at,return_items(order_item_id,quantity,order_items(external_sku)),orders(order_number,payment_method,payment_status)',
        { count: 'exact' },
      )
      .order('created_at', { ascending: false })
      .order('id')
      .range(...range(page));
    const requests = checkedRows(result) as unknown as (CustomerRequest & {
      orders: { order_number: string; payment_method: string; payment_status: string };
    })[];
    return (
      <>
        {!requests.length && <p className="studio-panel">No return or cancellation requests.</p>}
        {requests.map((row) => (
          <details className="studio-panel" key={row.id}>
            <summary>
              {row.orders.order_number} · {row.kind} · {pretty(row.status)}
            </summary>
            <p>
              <Link href={'/admin/orders/' + row.order_id}>Open order</Link> ·{' '}
              {localDate(row.created_at)}
            </p>
            <p>{row.reason}</p>
            {row.return_items.map((line) => (
              <p key={line.order_item_id}>
                {line.order_items.external_sku} × {line.quantity}
              </p>
            ))}
            <ReviewRequestForm row={row} />
            {canReconcile &&
              row.kind === 'return' &&
              ['received', 'refund_initiated', 'completed'].includes(row.status) &&
              ['paid', 'partially_refunded'].includes(row.orders.payment_status) && (
                <>
                  <h2>Refund reconciliation</h2>
                  {row.orders.payment_method === 'cod' ? (
                    <RecordCodRefundForm row={row} />
                  ) : (
                    <RecordGatewayRefundForm row={row} />
                  )}
                </>
              )}
          </details>
        ))}
        <Pagination base="/admin/returns" page={page} count={result.count ?? 0} filters={filters} />
      </>
    );
  }
  if (section === 'newsletter') {
    let query = db
      .from('newsletter_subscribers')
      .select('id,email,status,created_at', { count: 'exact' });
    if (q) query = query.ilike('email', '%' + q + '%');
    const result = await query
      .order('created_at', { ascending: false })
      .order('id')
      .range(...range(page));
    return (
      <>
        <form className="studio-controls">
          <label>
            Email
            <input name="q" defaultValue={q} />
          </label>
          <button>Search</button>
          <Link href="/api/admin/export?dataset=newsletter">Download CSV</Link>
        </form>
        <DataTable
          head={['Email', 'Status', 'Subscribed (IST)']}
          rows={checkedRows(result).map((row) => [
            row.email,
            row.status,
            localDate(row.created_at),
          ])}
        />
        <Pagination
          base="/admin/newsletter"
          page={page}
          count={result.count ?? 0}
          filters={filters}
        />
      </>
    );
  }
  const segment = text(filters.segment);
  const result = await db.rpc('store_customer_summary', {
    p_query: q,
    p_segment: segment,
    p_offset: range(page)[0],
  });
  if (result.error) throw new Error('Customers unavailable');
  const data = result.data as {
    count: number;
    rows: {
      email: string;
      name: string;
      phone: string;
      profile_id: string | null;
      registered: string | null;
      last_order: string | null;
      orders: number;
      spending: number;
    }[];
  };
  return (
    <>
      <form className="studio-controls studio-filters">
        <label>
          Customer name, email or mobile
          <input name="q" defaultValue={q} />
        </label>
        <label>
          Segment
          <select name="segment" defaultValue={segment}>
            <option value="">All customers</option>
            <option value="registered">Registered</option>
            <option value="guest">Guests</option>
            <option value="returning">Returning</option>
          </select>
        </label>
        <button>Search</button>
      </form>
      <DataTable
        head={[
          'Name',
          'Email',
          'Mobile',
          'Account',
          'Orders',
          'Recorded net spending',
          'Last order',
        ]}
        rows={data.rows.map((row) => [
          row.name,
          <Link key={row.email} href={'/admin/orders?q=' + encodeURIComponent(row.email)}>
            {row.email}
          </Link>,
          row.phone,
          row.profile_id ? 'Registered' : 'Guest',
          row.orders,
          money(row.spending),
          row.last_order ? localDate(row.last_order) : '—',
        ])}
      />
      <Pagination base="/admin/customers" page={page} count={data.count} filters={filters} />
    </>
  );
}
export default async function AdminSection({
  params,
  searchParams,
}: {
  params: Promise<{ section: string[] }>;
  searchParams: Promise<Filters>;
}) {
  const [{ section }, filters] = await Promise.all([params, searchParams]);
  const path = section.join('/');
  const item =
    links.find((entry) => entry[2] === path) ??
    (section.length === 2 && ['products', 'orders'].includes(section[0])
      ? links.find((entry) => entry[2] === section[0])
      : undefined);
  if (!item) notFound();
  const actor = await requireAdmin().catch(() => null);
  if (!actor) redirect('/admin/login?denied=1');
  const nav = links
    .filter((entry) => actor.areas.includes(entry[3]))
    .map(([group, label, href]) => ({ group, label, href: '/admin/' + href }));
  const hasAccess = actor.areas.includes(item[3]);
  if (!hasAccess && path === 'dashboard' && nav.length) redirect(nav[0].href);
  const db = serviceClient();
  const editProduct = section.length === 2 && section[0] === 'products';
  const viewOrder = section.length === 2 && section[0] === 'orders';
  let body: React.ReactNode;
  if (!hasAccess)
    body = (
      <p role="alert" className="studio-panel">
        Your role does not have access to this section.
      </p>
    );
  else if (path === 'orders/new') body = <ManualOrder />;
  else if (viewOrder)
    body = <OrderDetail db={db} id={section[1]} canReconcile={actor.areas.includes('settings')} />;
  else if (editProduct) body = <ProductEditor db={db} id={section[1]} />;
  else if (path === 'dashboard' || path === 'analytics')
    body = <Dashboard db={db} filters={filters} analytics={path === 'analytics'} />;
  else if (path === 'products') body = <Products db={db} filters={filters} />;
  else if (path === 'categories' || path === 'collections')
    body = <TaxonomyPage db={db} table={path} filters={filters} />;
  else if (path === 'drops')
    body = <TaxonomyPage db={db} table="collections" filters={filters} drops />;
  else if (path === 'inventory') body = <Inventory db={db} filters={filters} />;
  else if (path === 'orders' || path === 'fulfillment' || path === 'shipments')
    body = <Orders db={db} filters={filters} mode={path} />;
  else
    body = (
      <Other
        db={db}
        filters={filters}
        section={path}
        canReconcile={actor.areas.includes('settings')}
      />
    );
  return (
    <AdminShell current={'/admin/' + item[2]} nav={nav} role={actor.role}>
      <h1>
        {path === 'orders/new'
          ? 'Create manual order'
          : viewOrder
            ? 'Order details'
            : editProduct && section[1] !== 'new'
              ? 'Edit product'
              : item[1]}
      </h1>
      {body}
    </AdminShell>
  );
}
