import { z } from 'zod';
import { customerOrder, orderDocument } from '@/lib/order-access';
import { requireAdmin, serviceClient } from '@/lib/supabase/server';
import { renderOrderPdf, type InvoiceRecord } from '@/lib/invoice';
import { apiError } from '@/lib/http';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const search = new URL(request.url).searchParams;
  const packingSlip = search.get('type') === 'packing';
  if (!z.uuid().safeParse(id).success) return apiError(new Error('Order not found'), 404);
  try {
    const admin =
      search.get('admin') === '1' && Boolean(await requireAdmin('orders').catch(() => null));
    if ((!admin && packingSlip) || (!admin && !(await customerOrder(id, search.get('token')))))
      return apiError(new Error('Order not found'), 404);
    const order = await orderDocument(id);
    if (!order) return apiError(new Error('Order not found'), 404);
    let invoice: InvoiceRecord | undefined;
    if (!packingSlip) {
      const { data, error } = await serviceClient().rpc('store_issue_invoice', { p_order: id });
      if (error)
        return apiError(
          new Error(error.code === 'P0001' ? error.message : 'Invoice unavailable'),
          409,
        );
      invoice = data as InvoiceRecord;
    }
    const buffer = await renderOrderPdf(order, invoice);
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition':
          'attachment; filename="' +
          (invoice?.invoice_number ?? 'packing-' + order.order_number) +
          '.pdf"',
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch {
    return apiError(new Error('Order document unavailable'), 503);
  }
}
