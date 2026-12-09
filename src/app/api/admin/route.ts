import { NextResponse } from 'next/server';
import { revalidateTag, revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireAdmin, serviceClient, type AdminArea } from '@/lib/supabase/server';
import { sameOrigin, apiError } from '@/lib/http';
import { contentSchema } from '@/lib/content-validation';
import { adminAction } from '@/lib/admin-validation';
import { paymentProvider } from '@/lib/payments';

const contentAction = z.object({
  action: z.enum(['content', 'content_draft']),
  value: contentSchema,
});
const areas = {
  content: 'content',
  content_draft: 'content',
  generate_variants: 'catalogue',
  duplicate_product: 'catalogue',
  delete_product: 'catalogue',
  bulk_products: 'catalogue',
  size_guide: 'catalogue',
  product: 'catalogue',
  variant: 'catalogue',
  taxonomy: 'catalogue',
  cancel: 'orders',
  fulfill: 'orders',
  shipment: 'orders',
  commerce: 'settings',
  coupon: 'catalogue',
  admin_user: 'users',
  business: 'settings',
  cod_receipt: 'settings',
  cod_refund: 'settings',
  gateway_refund: 'settings',
  review: 'marketing',
  review_request: 'orders',
  order_note: 'orders',
  legacy_order: 'orders',
} as const satisfies Record<string, AdminArea>;

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const body: unknown = await request.json();
    const input =
      typeof body === 'object' &&
      body &&
      'action' in body &&
      (body.action === 'content' || body.action === 'content_draft')
        ? contentAction.parse(body)
        : adminAction.parse(body);
    const actor = await requireAdmin(areas[input.action]).catch(() => null);
    if (!actor) return apiError(new Error('Administrator access required'), 403);
    const db = serviceClient();
    let result;
    switch (input.action) {
      case 'content':
      case 'content_draft':
        result = await db.rpc(
          input.action === 'content' ? 'store_publish_content' : 'store_save_content_draft',
          { p_actor: actor.id, p_content: input.value },
        );
        break;
      case 'product':
        result = await db.rpc('store_product', {
          p_actor: actor.id,
          p_id: input.id,
          p_product: input.value,
          p_collections: input.collectionIds,
        });
        break;
      case 'variant':
        result = await db.rpc('store_variant', {
          p_actor: actor.id,
          p_id: input.id,
          p_variant: input.value,
          p_reason: input.reason,
        });
        break;
      case 'duplicate_product':
        result = await db.rpc('store_duplicate_product', {
          p_actor: actor.id,
          p_id: input.id,
          p_sku: input.sku,
        });
        break;
      case 'delete_product':
        result = await db.rpc('store_delete_unused_product', { p_actor: actor.id, p_id: input.id });
        if (!result.error) {
          revalidateTag('catalog', { expire: 0 });
          return NextResponse.json({ ok: true, id: 'catalogue' });
        }
        break;
      case 'generate_variants':
        result = await db.rpc('store_generate_variants', {
          p_actor: actor.id,
          p_product: input.id,
          p_options: input.options,
        });
        break;
      case 'bulk_products':
        result = await db.rpc('store_bulk_products', {
          p_actor: actor.id,
          p_ids: input.ids,
          p_status: input.status,
          p_price: input.price,
        });
        break;
      case 'size_guide':
        result = await db.rpc('store_save_size_guide', {
          p_actor: actor.id,
          p_id: input.id,
          p_name: input.name,
          p_content: input.content,
        });
        break;
      case 'taxonomy':
        result = await db.rpc('store_taxonomy', {
          p_actor: actor.id,
          p_table: input.table,
          p_id: input.id,
          p_value: input.value,
        });
        break;
      case 'cancel':
        result = await db.rpc('store_cancel_order', {
          p_actor: actor.id,
          p_order: input.id,
          p_reason: input.reason,
        });
        break;
      case 'fulfill':
      case 'shipment':
        result = await db.rpc('store_fulfillment', {
          p_actor: actor.id,
          p_order: input.id,
          p_id: input.action === 'shipment' ? input.fulfillmentId : null,
          p_data: input.value,
          p_items: input.action === 'fulfill' ? input.items : [],
        });
        break;
      case 'commerce':
        result = await db.rpc('store_save_settings', { p_actor: actor.id, p_value: input.value });
        break;
      case 'coupon':
        result = await db.rpc('store_save_coupon', { p_actor: actor.id, p_value: input.value });
        break;
      case 'business':
        result = await db.rpc('store_save_business', { p_actor: actor.id, p_value: input.value });
        break;
      case 'cod_receipt':
        result = await db.rpc('store_record_cod', {
          p_actor: actor.id,
          p_order: input.id,
          p_reference: input.reference,
        });
        break;
      case 'gateway_refund': {
        const provider = paymentProvider();
        if (!provider) return apiError(new Error('Gateway is unavailable'), 503);
        const refund = await provider.refund(input.reference).catch(() => null);
        if (!refund || refund.id !== input.reference)
          return apiError(new Error('This gateway refund could not be verified.'), 409);
        result = await db.rpc('store_record_refund', {
          p_actor: actor.id,
          p_order: input.id,
          p_request: input.requestId,
          p_amount: refund.amount,
          p_method: 'razorpay',
          p_reference: 'razorpay:' + refund.id,
          p_provider: 'razorpay',
          p_payment: refund.payment_id,
        });
        break;
      }
      case 'cod_refund':
        result = await db.rpc('store_record_refund', {
          p_actor: actor.id,
          p_order: input.id,
          p_request: input.requestId,
          p_amount: input.amount,
          p_method: input.method,
          p_reference: input.reference,
        });
        break;
      case 'review':
        result = await db.rpc('store_moderate_review', {
          p_actor: actor.id,
          p_id: input.id,
          p_status: input.status,
        });
        break;
      case 'review_request':
        result = await db.rpc('store_review_request', {
          p_actor: actor.id,
          p_id: input.id,
          p_status: input.status,
          p_notes: input.notes,
          p_pickup: input.pickup,
          p_restock: input.restock,
        });
        break;
      case 'order_note':
      case 'legacy_order':
        result = await db.rpc('store_order_admin_note', {
          p_actor: actor.id,
          p_order: input.id,
          p_note: input.note,
          p_adopt: input.action === 'legacy_order',
        });
        break;
      case 'admin_user':
        result = await db.rpc('store_admin_access', {
          p_actor: actor.id,
          p_user: input.id,
          p_value: input.value,
        });
        break;
    }
    if (result.error) {
      const message =
        result.error.code === '23505'
          ? 'This SKU, slug or reference already exists.'
          : result.error.code === 'P0001'
            ? result.error.message
            : 'Could not save. Check the selected records and database connection.';
      return apiError(new Error(message));
    }
    if (
      areas[input.action] === 'catalogue' ||
      input.action === 'cancel' ||
      input.action === 'review_request'
    )
      revalidateTag('catalog', { expire: 0 });
    if (input.action === 'content') revalidatePath('/', 'layout');
    if (input.action === 'review') revalidatePath('/product/[sku]', 'page');
    return NextResponse.json({
      ok: true,
      id: typeof result.data === 'string' ? result.data : null,
    });
  } catch (error) {
    if (error instanceof z.ZodError)
      return apiError(
        new Error(
          error.issues
            .map((issue) => [issue.path.join('.'), issue.message].filter(Boolean).join(' · '))
            .slice(0, 3)
            .join('. '),
        ),
      );
    return apiError(new Error('Action could not be completed.'));
  }
}
