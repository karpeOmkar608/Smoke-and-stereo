import { z } from 'zod';
import { couponCode } from './validation';
export const slug = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
export const sku = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)
  .refine((value) => !/^demo-/i.test(value), 'Use an independent SKU outside the demo namespace');
export const paise = z.int().min(0).max(100000000);
const httpsUrl = z.url({ protocol: /^https$/ }).max(2000);
const optionalUrl = z.union([z.literal(''), httpsUrl]);
export const productStatus = z.enum(['draft', 'active', 'archived']);
export const fulfillmentStatuses = [
  'submitted',
  'accepted',
  'in_production',
  'ready',
  'shipped',
  'delivered',
  'on_hold',
  'failed',
  'cancelled',
] as const;
export const roles = ['super_admin', 'store_manager', 'order_manager', 'content_manager'] as const;
const category = z.object({
  slug,
  name: z.string().trim().min(1).max(120),
  description: z.string().max(5000),
  image_url: optionalUrl,
  visible: z.boolean(),
  parent_id: z.uuid().nullable().optional(),
  display_order: z.int().min(0).max(10000),
  seo_title: z.string().max(100),
  seo_description: z.string().max(160),
  campaign_url: optionalUrl.optional(),
  drop_number: z.string().max(24).optional(),
  featured: z.boolean().optional(),
  launch_at: z.iso.datetime().nullable().optional(),
  end_at: z.iso.datetime().nullable().optional(),
});

export const productAttributes = z.object({
  brand: z.string().max(120).optional(),
  shortDescription: z.string().max(250).optional(),
  tags: z.string().max(250).optional(),
  composition: z.string().max(300).optional(),
  gsm: z.string().max(12).optional(),
  neck: z.string().max(80).optional(),
  sleeve: z.string().max(80).optional(),
  printing: z.string().max(150).optional(),
  washCare: z.string().max(500).optional(),
  origin: z.string().max(80).optional(),
  manufacturer: z.string().max(400).optional(),
  weight: z.string().max(50).optional(),
  dimensions: z.string().max(80).optional(),
  newArrival: z.boolean().optional(),
  bestseller: z.boolean().optional(),
  limitedEdition: z.boolean().optional(),
  dropExclusive: z.boolean().optional(),
  seoTitle: z.string().max(100).optional(),
  seoDescription: z.string().max(160).optional(),
  videoUrl: optionalUrl.optional(),
  ogImage: optionalUrl.optional(),
});
export const adminAction = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('size_guide'),
    id: z.uuid().nullable(),
    name: z.string().trim().min(2).max(120),
    content: z.string().trim().min(5).max(4000),
  }),

  z.object({
    action: z.literal('product'),
    id: z.uuid().nullable(),
    collectionIds: z.array(z.uuid()).max(40),
    value: z.object({
      sku,
      name: z.string().trim().min(1).max(160),
      status: productStatus,
      description: z.string().max(12000),
      category_id: z.uuid().nullable(),
      images: z.array(z.object({ url: httpsUrl, alt: z.string().trim().min(1).max(180) })).max(20),
      featured: z.boolean(),
      fabric: z.string().max(250),
      fit: z.string().max(100),
      size_guide: z.string().max(4000),
      size_guide_id: z.uuid().nullable(),
      price_paise: paise,
      cost_paise: paise,
      slug: slug.nullable(),
      compare_at_paise: paise.nullable(),
      packaging_paise: paise,
      estimated_fulfillment_paise: paise,
      tax_bps: z.int().min(0).max(10000).nullable(),
      hsn: z.string().regex(/^(?:[0-9]{4,8})?$/),
      attributes: productAttributes,
    }),
  }),
  z.object({
    action: z.literal('variant'),
    id: z.uuid().nullable(),
    reason: z.string().trim().max(400),
    value: z
      .object({
        sku,
        product_id: z.uuid(),
        size: z.string().trim().min(1).max(40),
        colour: z.string().trim().max(80),
        colour_hex: z.string().regex(/^(|#[a-fA-F0-9]{6})$/),
        price_paise: paise.nullable(),
        cost_paise: paise.nullable(),
        stock: z.int().min(0).max(1000000),
        expected_stock: z.int().min(0).nullable(),
        inventory_mode: z.enum(['stock', 'made_to_order']),
        available: z.boolean(),
        low_stock_threshold: z.int().min(0).max(10000),
        order_limit: z.int().min(1).max(10).nullable(),
        dispatch_days: z.int().min(0).max(365).nullable(),
        image_url: optionalUrl,
      })
      .refine(
        (variant) => variant.inventory_mode !== 'made_to_order' || variant.stock === 0,
        'Made-to-order variants must use zero stock',
      ),
  }),
  z.object({
    action: z.literal('duplicate_product'),
    id: z.uuid(),
    sku: sku.refine((value) => value.length <= 80, 'Use 80 characters or fewer'),
  }),
  z.object({ action: z.literal('delete_product'), id: z.uuid() }),
  z.object({
    action: z.literal('generate_variants'),
    id: z.uuid(),
    options: z
      .array(
        z.object({
          size: z
            .string()
            .trim()
            .min(1)
            .max(40)
            .regex(/^[A-Za-z0-9][A-Za-z0-9 _-]*$/),
          colour: z
            .string()
            .trim()
            .max(80)
            .regex(/^(|[A-Za-z0-9][A-Za-z0-9 _-]*)$/),
        }),
      )
      .min(1)
      .max(100),
  }),
  z.object({
    action: z.literal('bulk_products'),
    ids: z.array(z.uuid()).min(1).max(100),
    status: productStatus.nullable(),
    price: paise.nullable(),
  }),
  z.object({
    action: z.literal('taxonomy'),
    table: z.enum(['categories', 'collections']),
    id: z.uuid().nullable(),
    value: category,
  }),
  z.object({
    action: z.literal('cancel'),
    id: z.uuid(),
    reason: z.string().trim().min(5).max(400),
  }),
  z.object({
    action: z.literal('fulfill'),
    id: z.uuid(),
    value: z.object({
      supplier: z.string().trim().min(1).max(120),
      reference: z.string().trim().min(1).max(120),
      notes: z.string().max(1000),
      supplierCost: paise.nullable(),
      supplierShipping: paise.nullable(),
      estimatedDispatch: z.iso.date().nullable(),
      estimatedDelivery: z.iso.date().nullable(),
      supplierPayment: z.enum(['unpaid', 'paid', 'partially_paid']),
    }),
    items: z
      .array(
        z.object({
          id: z.uuid(),
          quantity: z.int().min(1).max(10),
          reference: z.string().max(120).optional(),
        }),
      )
      .min(1)
      .max(30),
  }),
  z.object({
    action: z.literal('shipment'),
    id: z.uuid(),
    fulfillmentId: z.uuid(),
    value: z.object({
      status: z.enum(fulfillmentStatuses),
      courier: z.string().trim().max(120),
      tracking: z.string().trim().max(120),
      trackingUrl: optionalUrl,
      supplierPayment: z.enum(['unpaid', 'paid', 'partially_paid']),
      dispatchedAt: z.iso.datetime().nullable(),
      deliveredAt: z.iso.datetime().nullable(),
    }),
  }),
  z.object({
    action: z.literal('commerce'),
    value: z.object({
      cod: z.boolean(),
      prepaid: z.boolean(),
      shippingPaise: paise,
      freeThresholdPaise: paise.nullable(),
      minimumPaise: paise,
      taxBps: z.int().min(0).max(10000),
      codSurchargePaise: paise,
      returnDays: z.int().min(0).max(365),
      onlineFeeBps: z.int().min(0).max(10000).nullable(),
      codFeeBps: z.int().min(0).max(10000).nullable(),
      prepaidDiscountPaise: paise,
      deliveryDays: z.int().min(1).max(365).nullable(),
      blockedStates: z.array(z.string().trim().min(2).max(100)).max(50),
      blockedPins: z.array(z.string().regex(/^[1-9]\d{5}$/)).max(500),
      zones: z
        .array(
          z.object({
            state: z.string().trim().min(2).max(100),
            paise,
            days: z.int().min(1).max(365),
          }),
        )
        .max(50)
        .refine(
          (zones) => new Set(zones.map((zone) => zone.state.toLowerCase())).size === zones.length,
          'Use one rate per state',
        ),
    }),
  }),
  z.object({
    action: z.literal('coupon'),
    value: z
      .object({
        code: couponCode,
        kind: z.enum(['fixed', 'percent', 'shipping']),
        value: paise,
        min_subtotal_paise: paise,
        active: z.boolean(),
        usage_limit: z.int().min(1).max(1000000).nullable(),
        starts_at: z.iso.datetime().nullable(),
        ends_at: z.iso.datetime().nullable(),
        per_customer_limit: z.int().positive().nullable(),
        first_order_only: z.boolean(),
        max_discount_paise: paise.min(1).nullable(),
        product_id: z.uuid().nullable(),
        collection_id: z.uuid().nullable(),
      })
      .refine(
        (coupon) =>
          coupon.kind === 'shipping'
            ? coupon.value === 0
            : coupon.value > 0 && (coupon.kind !== 'percent' || coupon.value <= 100),
        'Use zero for free shipping, a positive fixed amount, or a percentage from 1 to 100',
      )
      .refine(
        (coupon) => !coupon.product_id || !coupon.collection_id,
        'Choose either one product or one collection',
      ),
  }),
  z.object({
    action: z.literal('business'),
    value: z.object({
      name: z.string().trim().min(1).max(160),
      address: z.string().trim().min(5).max(500),
      email: z.union([z.email(), z.literal('')]),
      gstin: z.string().regex(/^(?:[0-9A-Z]{15})?$/),
      invoicePrefix: z.string().regex(/^[A-Z0-9-]{1,12}$/),
    }),
  }),
  z.object({
    action: z.literal('cod_receipt'),
    id: z.uuid(),
    reference: z.string().trim().min(4).max(100),
  }),
  z.object({
    action: z.literal('gateway_refund'),
    id: z.uuid(),
    requestId: z.uuid(),
    reference: z.string().regex(/^rfnd_[A-Za-z0-9]{5,64}$/),
  }),
  z.object({
    action: z.literal('cod_refund'),
    id: z.uuid(),
    requestId: z.uuid(),
    amount: paise.min(1),
    method: z.enum(['bank_transfer', 'upi', 'cash']),
    reference: z.string().trim().min(4).max(100),
  }),
  z.object({
    action: z.literal('review_request'),
    id: z.uuid(),
    status: z.enum([
      'requested',
      'under_review',
      'approved',
      'rejected',
      'pickup_scheduled',
      'in_transit',
      'received',
      'refund_initiated',
      'completed',
    ]),
    notes: z.string().max(2000),
    pickup: z.string().max(1000),
    restock: z.boolean(),
  }),
  z.object({ action: z.literal('review'), id: z.uuid(), status: z.enum(['approved', 'rejected']) }),
  z.object({
    action: z.literal('order_note'),
    id: z.uuid(),
    note: z.string().trim().min(2).max(2000),
  }),
  z.object({
    action: z.literal('legacy_order'),
    id: z.uuid(),
    note: z.string().trim().min(12).max(2000),
  }),
  z.object({
    action: z.literal('admin_user'),
    id: z.uuid(),
    value: z.object({ role: z.enum(roles), active: z.boolean() }),
  }),
]);
