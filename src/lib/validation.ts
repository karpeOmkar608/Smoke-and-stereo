import { z } from 'zod';
const addressFields = {
  address: z.string().trim().min(10).max(500),
  addressLine2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: z.string().regex(/^[1-9]\d{5}$/),
};
const bagItems = z
  .array(
    z
      .object({ sku: z.string().min(1).max(200), quantity: z.number().int().min(1).max(10) })
      .strict(),
  )
  .min(1)
  .max(30);
export const couponCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{2,32}$/);
export const quoteSchema = z.strictObject({
  quote: z.literal(true),
  items: bagItems,
  coupon: couponCode.optional(),
  paymentMethod: z.enum(['cod', 'online']).optional(),
  destination: z
    .strictObject({
      state: z.string().trim().max(100).optional(),
      pincode: z
        .string()
        .regex(/^[1-9]\d{5}$/)
        .optional(),
    })
    .optional(),
});
export const checkoutSchema = z
  .object({
    idempotencyKey: z.uuid(),
    customer: z.object({
      name: z.string().trim().min(2).max(100),
      email: z.email().max(254),
      phone: z.string().regex(/^[6-9]\d{9}$/),
      ...addressFields,
      billing: z.object(addressFields).optional(),
    }),
    items: bagItems,
    coupon: couponCode.optional(),
    termsAccepted: z.literal(true).optional(),
    expectedTotal: z.int().min(0).max(500000000).optional(),
    paymentMethod: z.enum(['cod', 'online']),
  })
  .strict();
export function validateLines(
  items: { sku: string; quantity: number }[],
  products: import('@/types/commerce').Product[],
) {
  const seen = new Set<string>();
  return items.map((line) => {
    if (seen.has(line.sku)) throw new Error('Duplicate SKU in bag');
    seen.add(line.sku);
    const product = products.find((p) => p.variants.some((v) => v.sku === line.sku));
    const variant = product?.variants.find((v) => v.sku === line.sku);
    if (
      !product ||
      !variant ||
      !variant.available ||
      (variant.stock !== undefined && variant.stock < line.quantity)
    )
      throw new Error('A selected item is unavailable. Please update your bag.');
    if (!Number.isSafeInteger(variant.price) || variant.price < 0)
      throw new Error('Invalid catalogue price');
    return { ...line, product, variant, total: variant.price * line.quantity };
  });
}
