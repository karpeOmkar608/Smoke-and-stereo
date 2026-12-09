import { join } from 'node:path';
import pdfMake, { type TableCell } from 'pdfmake';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import type { OrderAddress, OrderDocument } from './order-access';

export type InvoiceRecord = {
  invoice_number: string;
  issued_at: string;
  payment_status: string;
  business: { name: string; address: string; email?: string; gstin?: string };
};

const dir = join(process.cwd(), 'node_modules', 'pdfmake', 'fonts', 'Roboto');
const regular = join(dir, 'Roboto-Regular.ttf');
const medium = join(dir, 'Roboto-Medium.ttf');
pdfMake.setFonts({ Roboto: { normal: regular, bold: medium } });
pdfMake.setUrlAccessPolicy(() => false);
pdfMake.setLocalAccessPolicy((path) => path === regular || path === medium);

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
});
const money = (paise: number) => currency.format(paise / 100);
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
const formatDate = (time: string) => date.format(new Date(time));
const address = (value: OrderAddress) =>
  [
    value.address,
    value.addressLine2,
    value.landmark,
    [value.city, value.state, value.pincode].filter(Boolean).join(', '),
    'India',
  ]
    .filter(Boolean)
    .join('\n');

export async function renderOrderPdf(order: OrderDocument, invoice?: InvoiceRecord) {
  const title = invoice ? 'Invoice' : 'Packing slip';
  const info = invoice?.business;
  const shipping = address({ ...order, addressLine2: order.address_line_2 });
  const billing = order.billing_address ? address(order.billing_address) : shipping;
  const headings: TableCell[] = ['Item', 'SKU', 'Variant', 'Qty'];
  if (invoice) headings.push('Unit price', 'Amount');
  const rows: TableCell[][] = order.order_items.map((line) => {
    const cells: TableCell[] = [
      line.product_name_snapshot,
      invoice && line.hsn_snapshot
        ? line.external_sku + '\nHSN ' + line.hsn_snapshot
        : line.external_sku,
      line.selected_variant,
      { text: String(line.quantity), alignment: 'right' },
    ];
    if (invoice)
      cells.push(
        { text: money(line.unit_price), alignment: 'right' },
        { text: money(line.total_price), alignment: 'right' },
      );
    return cells;
  });
  const totals = [
    ['Subtotal', money(order.subtotal)],
    ['Discount', money(order.discount_amount)],
    ['Shipping', money(order.shipping_amount)],
    ['Tax', money(order.tax_amount)],
    ['Grand total', money(order.total_amount)],
  ];
  const definition: TDocumentDefinitions = {
    info: {
      title: title + ' ' + (invoice?.invoice_number ?? order.order_number),
      author: 'Smoke & Stereo',
    },
    pageSize: 'A4',
    pageMargins: [42, 42, 42, 55],
    defaultStyle: { font: 'Roboto', fontSize: 10, color: '#18181b' },
    content: [
      { text: 'SMOKE & STEREO', bold: true, fontSize: 22, margin: [0, 0, 0, 12] },
      { text: title, fontSize: 17, margin: [0, 0, 0, 14] },
      {
        columns: [
          {
            width: '*',
            stack: [
              info?.name ?? 'Smoke & Stereo',
              info?.address ?? '',
              info?.email ?? '',
              info?.gstin ? 'GSTIN ' + info.gstin : '',
            ].filter(Boolean),
          },
          {
            width: 'auto',
            alignment: 'right',
            stack: [
              ...(invoice
                ? [invoice.invoice_number, 'Issued ' + formatDate(invoice.issued_at)]
                : []),
              'Order ' + order.order_number,
              'Placed ' + formatDate(order.created_at),
            ],
          },
        ],
        margin: [0, 0, 0, 18],
      },
      {
        columns: [
          {
            width: '*',
            stack: [
              { text: 'Ship to', bold: true },
              order.customer_name,
              shipping,
              order.customer_phone,
            ],
          },
          ...(invoice
            ? [
                {
                  width: '*',
                  stack: [
                    { text: 'Bill to', bold: true },
                    order.customer_name,
                    billing,
                    order.customer_email,
                  ],
                },
              ]
            : []),
        ],
        columnGap: 20,
        margin: [0, 0, 0, 20],
      },
      {
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: invoice ? ['*', 84, 75, 24, 60, 60] : ['*', 120, 90, 30],
          body: [
            headings.map((text) => ({ text: String(text), bold: true, fillColor: '#ededf0' })),
            ...rows,
          ],
        },
        layout: 'lightHorizontalLines',
      },
      ...(invoice
        ? [
            {
              columns: [
                { width: '*', text: '' },
                {
                  width: 235,
                  table: {
                    widths: ['*', 'auto'],
                    body: totals.map(([label, total], i) => [
                      { text: label, bold: i === 4 },
                      { text: total, bold: i === 4, alignment: 'right' as const },
                    ]),
                  },
                  layout: 'lightHorizontalLines',
                },
              ],
              margin: [0, 16, 0, 12] as [number, number, number, number],
            },
            {
              text:
                'Payment method ' +
                (order.payment_method === 'cod' ? 'Cash on delivery' : 'Online') +
                '  ·  ' +
                invoice.payment_status.replaceAll('_', ' '),
              color: '#51515a',
            },
          ]
        : []),
    ],
    footer: (current, total) => ({
      text: current + ' / ' + total,
      alignment: 'right',
      color: '#62626c',
      margin: [0, 0, 42, 0],
    }),
  };
  return pdfMake.createPdf(definition).getBuffer();
}
