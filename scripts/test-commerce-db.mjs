import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openCommerceTestDatabase } from './commerce-test-database.mjs';

const { db, migrations } = await openCommerceTestDatabase();
const query = (sql, params) => db.query(sql, params);
const one = async (sql, params) => (await query(sql, params)).rows[0];

try {
  const admin = randomUUID(),
    user = randomUUID(),
    stranger = randomUUID();
  await query('insert into auth.users(id) values($1),($2),($3)', [admin, user, stranger]);
  await query("insert into public.admin_users(user_id,role) values($1,'super_admin')", [admin]);
  const category = (
    await one("select public.store_taxonomy($1,'categories',null,$2) id", [
      admin,
      {
        slug: 'test',
        name: 'Test category',
        description: 'Test',
        image_url: '',
        visible: true,
      },
    ])
  ).id;
  const productData = {
    sku: 'DB-TEST',
    name: 'Test product',
    status: 'active',
    description: 'Fixture',
    category_id: category,
    images: [{ url: 'https://example.invalid/image.webp', alt: 'Test image' }],
    featured: false,
    fabric: '',
    fit: '',
    size_guide: '',
    price_paise: 129900,
    cost_paise: 50000,
  };
  const product = (
    await one('select public.store_product($1,null,$2,$3) id', [admin, productData, []])
  ).id;
  const variantData = {
    product_id: product,
    sku: 'DB-TEST-M',
    size: 'M',
    colour: 'Black',
    colour_hex: '#000000',
    price_paise: null,
    cost_paise: null,
    stock: 2,
    inventory_mode: 'stock',
    available: true,
    low_stock_threshold: 1,
    order_limit: null,
    dispatch_days: null,
  };
  const variant = (
    await one("select public.store_variant($1,null,$2,'initial stock') id", [admin, variantData])
  ).id;
  const draft = { ...productData, sku: 'DB-DRAFT', status: 'draft' };
  await query('select public.store_product($1,null,$2,$3)', [admin, draft, []]);
  const published = (await one('select public.published_catalogue(0) data')).data;
  assert.deepEqual(
    published.map(({ sku }) => sku),
    ['DB-TEST'],
  );
  assert.equal(published[0].variants[0].price, 129900);
  assert.equal(published[0].variants[0].stock, 2);
  assert.equal('cost' in published[0].variants[0], false);

  function items(quantity) {
    return JSON.stringify([{ sku: 'DB-TEST-M', quantity }]);
  }
  const settings = {
    cod: true,
    prepaid: true,
    returnDays: 15,
    shippingPaise: 10000,
    freeThresholdPaise: null,
    minimumPaise: 0,
    taxBps: 500,
    codSurchargePaise: 0,
  };
  await query('select public.store_save_settings($1,$2)', [admin, settings]);
  await query('select public.store_save_coupon($1,$2)', [
    admin,
    {
      code: 'TEST20',
      kind: 'percent',
      value: 20,
      min_subtotal_paise: 0,
      active: true,
      usage_limit: 1,
      starts_at: null,
      ends_at: null,
    },
  ]);
  const quote = (await one('select public.store_checkout($1,$2) data', [items(2), 'TEST20'])).data;
  assert.deepEqual(quote, {
    cod: true,
    prepaid: true,
    deliveryDays: null,
    discount: 51960,
    shipping: 10000,
    subtotal: 259800,
    tax: 10392,
    total: 228232,
  });
  const customer = {
    name: 'Example',
    email: 'orders@example.invalid',
    phone: '9876543210',
    address: '1 Example Road',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400001',
  };
  const key = randomUUID();
  const checkout = (key, fingerprint, total, quantity = 2, coupon = 'TEST20', owner = user) =>
    one('select public.store_checkout($1,$2,$3,$4,$5,$6,$7,$8) data', [
      items(quantity),
      coupon,
      key,
      fingerprint,
      owner,
      customer,
      'opaque',
      total,
    ]).then((row) => row.data);
  await assert.rejects(checkout(key, 'test', 1), /order total changed/);
  assert.equal(
    (await one('select stock from public.product_variants where id=$1', [variant])).stock,
    2,
  );
  const order = await checkout(key, 'test', quote.total);
  assert.match(order.orderNumber, /^SS-\d{4}-\d{6,}$/);
  assert.equal((await checkout(key, 'test', quote.total)).id, order.id);
  assert.deepEqual(await checkout(key, 'changed', quote.total), { conflict: true });
  assert.deepEqual(await checkout(key, 'test', quote.total, 2, 'TEST20', stranger), {
    conflict: true,
  });
  await assert.rejects(checkout(randomUUID(), 'second', quote.total), /quantity is unavailable/);
  assert.equal(
    (await one('select stock from public.product_variants where id=$1', [variant])).stock,
    0,
  );
  await assert.rejects(
    query('select public.store_variant($1,$2,$3,$4)', [
      admin,
      variant,
      { ...variantData, expected_stock: 2 },
      'test',
    ]),
    /Stock changed/,
  );
  await query('select public.store_product($1,$2,$3,$4)', [
    admin,
    product,
    { ...productData, price_paise: 99900, name: 'Edited' },
    [],
  ]);
  const line = await one(
    'select id,unit_price,product_name_snapshot from public.order_items where order_id=$1',
    [order.id],
  );
  assert.equal(Number(line.unit_price), 129900);
  assert.equal(line.product_name_snapshot, 'Test product');

  const createFulfillment = (reference) =>
    one('select public.store_fulfillment($1,$2,null,$3,$4) id', [
      admin,
      order.id,
      { supplier: 'Manual supplier', reference, notes: 'Internal only' },
      JSON.stringify([{ id: line.id, quantity: 1 }]),
    ]).then((row) => row.id);
  const first = await createFulfillment('ref-1');
  await assert.rejects(createFulfillment('ref-1'), /duplicate key/);
  const updateShipment = (id, status) =>
    query('select public.store_fulfillment($1,$2,$3,$4,$5)', [
      admin,
      order.id,
      id,
      {
        status,
        courier: 'Manual courier',
        tracking: 'TEST123',
        trackingUrl: 'https://example.invalid/track',
      },
      '[]',
    ]);
  await updateShipment(first, 'shipped');
  assert.equal(
    (await one('select fulfillment_status from public.orders where id=$1', [order.id]))
      .fulfillment_status,
    'partially_shipped',
  );
  await assert.rejects(
    query("select public.store_cancel_order($1,$2,'test')", [admin, order.id]),
    /ineligible/,
  );
  const second = await createFulfillment('ref-2');
  await assert.rejects(createFulfillment('ref-3'), /exceeds remaining quantity|unassigned/);
  await updateShipment(second, 'shipped');
  await updateShipment(first, 'delivered');
  await updateShipment(second, 'delivered');
  assert.equal(
    (await one('select order_status from public.orders where id=$1', [order.id])).order_status,
    'delivered',
  );
  await assert.rejects(updateShipment(first, 'cancelled'), /Invalid fulfillment transition/);

  await query('select public.store_variant($1,$2,$3,$4)', [
    admin,
    variant,
    { ...variantData, stock: 3, expected_stock: 0 },
    'counted stock',
  ]);
  const secondQuote = (await one('select public.store_checkout($1,null) data', [items(1)])).data;
  await assert.rejects(
    one('select public.store_checkout($1,$2) data', [items(1), 'TEST20']),
    /Coupon is unavailable/,
  );
  const orderB = await checkout(randomUUID(), 'cancel', secondQuote.total, 1, null);
  await query("select public.store_cancel_order($1,$2,'buyer requested')", [admin, orderB.id]);
  await query("select public.store_cancel_order($1,$2,'repeated request')", [admin, orderB.id]);
  assert.equal(
    (await one('select stock from public.product_variants where id=$1', [variant])).stock,
    3,
  );

  const business = {
    name: 'Smoke & Stereo',
    address: '1 Sample Road, Mumbai',
    invoicePrefix: 'SSI',
    email: 'invoice@example.invalid',
    gstin: '',
  };
  await query('select public.store_save_business($1,$2)', [admin, business]);
  await assert.rejects(query('select public.store_issue_invoice($1)', [order.id]), /after payment/);
  await query("select public.store_record_cod($1,$2,'TEST-SETTLEMENT')", [admin, order.id]);
  const invoice = (await one('select public.store_issue_invoice($1) data', [order.id])).data;
  assert.match(invoice.invoice_number, /^SSI-\d{6,}$/);
  await query('select public.store_save_business($1,$2)', [
    admin,
    { ...business, name: 'Changed business' },
  ]);
  assert.deepEqual(
    (await one('select public.store_issue_invoice($1) data', [order.id])).data,
    invoice,
  );
  const review = (
    await one(
      "select public.store_submit_review($1,'DB-TEST',5::smallint,'Verified fixture','This is a verified test.') id",
      [user],
    )
  ).id;
  assert.equal((await one("select public.store_product_reviews('DB-TEST') data")).data.count, 0);
  await query("select public.store_moderate_review($1,$2,'approved')", [admin, review]);
  assert.equal((await one("select public.store_product_reviews('DB-TEST') data")).data.average, 5);
  await query('select public.store_report_review($1,$2)', [review, stranger]);
  assert.equal((await one("select public.store_product_reviews('DB-TEST') data")).data.count, 1);

  const returnRequest = (
    await one("select public.store_customer_request($1,'return','Wrong size',$2) id", [
      order.id,
      JSON.stringify([{ id: line.id, quantity: 1 }]),
    ])
  ).id;
  await assert.rejects(
    query("select public.store_review_request($1,$2,'received','','',true)", [
      admin,
      returnRequest,
    ]),
    /Invalid request status transition/,
  );
  await query("select public.store_review_request($1,$2,'approved','','',false)", [
    admin,
    returnRequest,
  ]);
  await query("select public.store_review_request($1,$2,'received','','',true)", [
    admin,
    returnRequest,
  ]);
  assert.equal(
    (await one('select stock from public.product_variants where id=$1', [variant])).stock,
    4,
  );
  await assert.rejects(
    query("select public.store_record_refund($1,$2,$3,99999999,'upi','excess')", [
      admin,
      order.id,
      returnRequest,
    ]),
    /exceeds/,
  );
  await query("select public.store_record_refund($1,$2,$3,2000,'upi','test refund verified')", [
    admin,
    order.id,
    returnRequest,
  ]);
  assert.equal(
    (await one('select payment_status from public.orders where id=$1', [order.id])).payment_status,
    'partially_refunded',
  );

  const payQuote = (
    await one("select public.store_checkout($1,null,p_method=>'online') data", [items(1)])
  ).data;
  const prepaid = (fingerprint) =>
    one("select public.store_checkout($1,null,$2,$3,null,$4,'test',$5,'online') data", [
      items(1),
      randomUUID(),
      fingerprint,
      customer,
      payQuote.total,
    ]).then((row) => row.data);
  const online = await prepaid('prepaid');
  assert.equal(
    (await one('select state from public.inventory_reservations where order_id=$1', [online.id]))
      .state,
    'held',
  );
  await query("select public.store_prepare_payment_link($1,'razorpay',true)", [online.id]);
  const apply = (id, link, event, status, amount, paid, payment) =>
    one(
      "select public.store_apply_payment_link($1,'razorpay',$2,$3,$4,'INR',$5,$6,$7,'upi') data",
      [id, link, event, status, amount, paid, payment],
    ).then((row) => row.data);
  await assert.rejects(
    apply(online.id, 'plink_test123', 'webhook:bad', 'paid', 1, 1, 'pay_test123'),
    /could not be verified/,
  );
  assert.equal(
    await apply(
      online.id,
      'plink_test123',
      'webhook:test',
      'paid',
      payQuote.total,
      payQuote.total,
      'pay_test123',
    ),
    'paid',
  );
  assert.equal(
    await apply(
      online.id,
      'plink_test123',
      'webhook:test',
      'paid',
      payQuote.total,
      payQuote.total,
      'pay_test123',
    ),
    'replayed',
  );
  assert.equal(
    (await one('select state from public.inventory_reservations where order_id=$1', [online.id]))
      .state,
    'committed',
  );
  const stale = await prepaid('expiry');
  await query(
    "update public.orders set payment_hold_expires_at=now()-interval '20 minutes' where id=$1",
    [stale.id],
  );
  assert.equal((await one('select public.store_expire_unstarted_checkout() data')).data, true);
  assert.equal(
    (await one('select state from public.inventory_reservations where order_id=$1', [stale.id]))
      .state,
    'released',
  );

  assert.equal(
    (await one("select public.store_allow_request('test','subject',1) data")).data,
    true,
  );
  assert.equal(
    (await one("select public.store_allow_request('test','subject',1) data")).data,
    false,
  );
  assert.equal(
    (await one("select public.store_subscribe('join@example.invalid','test','hash') data")).data,
    true,
  );
  assert.equal(
    (await one("select public.store_subscribe('join@example.invalid','test','replacement') data"))
      .data,
    false,
  );
  assert.equal((await one("select public.store_unsubscribe('hash') data")).data, true);
  const report = (
    await one("select public.store_dashboard(now()-interval '1 day',now()+interval '1 day') data")
  ).data;
  assert.equal(report.paid, quote.total + payQuote.total);
  assert.equal(report.refunds, 2000);
  assert.equal(report.items[0].quantity, 3);

  const initial = (await one('select stock from public.product_variants where id=$1', [variant]))
    .stock;
  const importStock = (rows) =>
    one("select public.store_apply_csv($1,'inventory',$2) data", [
      admin,
      JSON.stringify(rows),
    ]).then((row) => row.data);
  await assert.rejects(
    importStock([
      { sku: 'DB-TEST-M', expected_stock: initial, stock: 5, reason: 'cycle count' },
      { sku: 'UNKNOWN', expected_stock: 0, stock: 5, reason: 'cycle count' },
    ]),
    /Unknown inventory SKU/,
  );
  assert.equal(
    (await one('select stock from public.product_variants where id=$1', [variant])).stock,
    initial,
  );
  assert.equal(
    await importStock([
      { sku: 'DB-TEST-M', expected_stock: initial, stock: 5, reason: 'cycle count' },
    ]),
    1,
  );
  assert.equal(
    (await one('select stock from public.product_variants where id=$1', [variant])).stock,
    5,
  );

  const summary = (
    await one("select public.store_customer_summary('orders@example.invalid','registered',0) data")
  ).data;
  await query("update public.profiles set email='orders@example.invalid' where id=$1", [user]);
  assert.equal(summary.count, 0);
  const contacts = (
    await one("select public.store_customer_summary('orders@example.invalid','registered',0) data")
  ).data;
  assert.equal(contacts.rows[0].profile_id, user);
  const guide = (
    await one(
      "select public.store_save_size_guide($1,null,'Boxy','Measure chest across the garment') id",
      [admin],
    )
  ).id;
  await query('select public.store_product($1,$2,$3,$4)', [
    admin,
    product,
    { ...productData, size_guide_id: guide },
    [],
  ]);
  assert.equal(
    (await one('select public.published_catalogue(0) data')).data[0].size_guide,
    'Measure chest across the garment',
  );

  const draftContent = { heroTitle: 'Staged title', heroCopy: 'Draft' };
  await query('select public.store_save_content_draft($1,$2)', [admin, draftContent]);
  assert.equal(
    (await one("select setting_value from public.site_settings where setting_key='content_draft'"))
      .setting_value.heroTitle,
    'Staged title',
  );
  await query('select public.store_publish_content($1,$2)', [admin, draftContent]);
  assert.equal(
    (await one("select setting_value from public.site_settings where setting_key='content'"))
      .setting_value.heroTitle,
    'Staged title',
  );
  assert.equal(
    await one("select id from public.site_settings where setting_key='content_draft'"),
    undefined,
  );

  await db.exec('set role authenticated');
  await query("select set_config('request.jwt.claim.sub',$1,false)", [stranger]);
  assert.equal((await query('select id from public.orders')).rows.length, 0);
  await query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  assert.equal((await query('select id from public.orders')).rows.length, 2);
  await assert.rejects(
    query('select external_response, guest_token_hash from public.orders'),
    /permission denied/,
  );
  await assert.rejects(query('select * from public.fulfillments'), /permission denied/);
  await assert.rejects(
    query('select public.store_checkout($1,null)', [items(1)]),
    /permission denied/,
  );
  await db.exec('reset role');
  console.log(
    'Database checks passed for ' +
      migrations.length +
      ' migrations, catalogue, pricing, coupon limits, idempotency, stock ledger, partial shipment, cancellation, prepaid expiry and replay, invoices, returns and refunds, reviews, CSV rollback, newsletter consent, reporting and RLS.',
  );
} finally {
  await db.close();
}
