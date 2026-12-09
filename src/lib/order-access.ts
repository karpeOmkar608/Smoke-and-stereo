import 'server-only';
import { z } from 'zod';
import { serviceClient, sessionClient } from './supabase/server';
import { tokenHash } from './orders';

export const orderToken = z.string().regex(/^[a-f0-9]{64}$/);
const itemColumns =
  'order_items(id,external_sku,product_name_snapshot,product_image_snapshot,selected_variant,quantity,unit_price,total_price)';
const orderColumns =
  'id,order_number,order_status,payment_status,fulfillment_status,payment_method,created_at,delivered_at,email_status,subtotal,shipping_amount,discount_amount,tax_amount,total_amount';

export type CustomerOrder = {
  id: string;
  order_number: string;
  order_status: string;
  payment_status: string;
  fulfillment_status: string;
  payment_method: string;
  created_at: string;
  delivered_at: string | null;
  email_status: string;
  subtotal: number;
  shipping_amount: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  order_items: {
    id: string;
    external_sku: string;
    product_name_snapshot: string;
    selected_variant: string;
    quantity: number;
    unit_price: number;
    total_price: number;
    hsn_snapshot?: string | null;
  }[];
};
export type OrderAddress = {
  address: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
};
export type OrderDocument = CustomerOrder &
  OrderAddress & {
    customer_name: string;
    customer_phone: string;
    customer_email: string;
    address_line_2: string;
    billing_address: OrderAddress | null;
  };

export async function customerOrder(
  id: string,
  token: string | null | undefined,
): Promise<CustomerOrder | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const db = serviceClient();
  let query = db
    .from('orders')
    .select(orderColumns + ',' + itemColumns)
    .eq('id', id);
  if (token) {
    if (!orderToken.safeParse(token).success) return null;
    query = query.eq('guest_token_hash', tokenHash(token));
  } else {
    const auth = await sessionClient();
    const {
      data: { user },
    } = await auth.auth.getUser();
    if (!user) return null;
    query = query.eq('user_id', user.id);
  }
  const { data, error } = await query
    .maybeSingle()
    .overrideTypes<CustomerOrder, { merge: false }>();
  if (error) throw new Error('Order unavailable');
  return data;
}
export async function orderDocument(id: string) {
  const { data, error } = await serviceClient()
    .from('orders')
    .select(
      orderColumns +
        ',' +
        itemColumns.replace('total_price)', 'total_price,hsn_snapshot)') +
        ',customer_name,customer_email,customer_phone,address,address_line_2,landmark,city,state,pincode,billing_address',
    )
    .eq('id', id)
    .maybeSingle()
    .overrideTypes<OrderDocument, { merge: false }>();
  if (error) throw new Error('Order unavailable');
  return data;
}
