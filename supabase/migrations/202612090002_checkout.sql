create table public.coupons (
  code text primary key check (code ~ '^[A-Z0-9_-]{2,32}$'),
  kind text not null check (kind in ('fixed','percent','shipping')),
  value integer not null check ((kind='shipping' and value=0) or (kind<>'shipping' and value>0 and (kind<>'percent' or value<=100))),
  min_subtotal_paise bigint not null default 0 check (min_subtotal_paise >= 0),
  active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit integer check (usage_limit > 0),
  per_customer_limit integer check(per_customer_limit>0),
  first_order_only boolean not null default false,
  max_discount_paise bigint check(max_discount_paise>0),
  product_id uuid references public.products(id),
  collection_id uuid references public.collections(id),
  check(product_id is null or collection_id is null),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
alter table public.orders add column coupon_code text references public.coupons(code),
  add column terms_accepted_at timestamptz;
create index orders_coupon on public.orders(coupon_code) where coupon_code is not null and order_status <> 'cancelled';
alter table public.coupons enable row level security;
revoke all on public.coupons from public, anon, authenticated;
grant select, insert, update on public.coupons to service_role;

-- An admin changes this row through server-side validation. The deployment flag also gates checkout.
insert into public.site_settings(setting_key, setting_value)
values ('commerce', '{"cod":false,"shippingPaise":0,"freeThresholdPaise":null,"minimumPaise":0,"taxBps":0,"codSurchargePaise":0}')
on conflict do nothing;

create function public.store_checkout(
  p_items jsonb, p_coupon text, p_key uuid default null, p_fingerprint text default null,
  p_user uuid default null, p_customer jsonb default null, p_token_hash text default null, p_expected_total bigint default null, p_method text default 'cod',
  p_admin uuid default null,p_note text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  existing public.orders;
  item record;
  settings jsonb;
  snapshots jsonb := '[]';
  subtotal bigint := 0;
  shipping bigint;
  shipping_days integer;
  zone jsonb;
  tax bigint;
  discount bigint := 0;
  eligible_subtotal bigint;
  total bigint;
  coupon public.coupons;
  inserted public.orders;
  balance integer;
begin
  if p_admin is not null and not exists(
    select 1 from public.admin_users where user_id=p_admin and active and role in ('super_admin','store_manager','order_manager')
  ) then raise exception 'Order manager access required' using errcode='P0001'; end if;
  if p_key is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_key::text, 0));
    select * into existing from public.orders where idempotency_key = p_key;
    if found then
      if p_fingerprint is distinct from existing.request_fingerprint or p_user is distinct from existing.user_id then
        return jsonb_build_object('conflict', true);
      end if;
      return jsonb_build_object('id', existing.id, 'orderNumber', existing.order_number, 'replayed', true);
    end if;
  end if;

  if p_key is not null and p_user is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_user::text,4127));
  end if;

  select setting_value into strict settings from public.site_settings where setting_key = 'commerce';
  if p_method not in ('cod','online') or (p_key is not null and
    (settings->>(case p_method when 'online' then 'prepaid' else 'cod' end))::boolean is distinct from true) then
    raise exception 'Orders are not open yet' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30
    or (select count(distinct x->>'sku') from jsonb_array_elements(p_items) x) <> jsonb_array_length(p_items) then
    raise exception 'Invalid bag items' using errcode = 'P0001';
  end if;

  -- Stable lock order for the stock adjustment and for competing checkouts.
  for item in
    select v.id, v.product_id, v.sku, v.size, v.colour, v.stock, v.inventory_mode, v.order_limit,
      coalesce(v.price_paise, p.price_paise) price, coalesce(v.cost_paise, p.cost_paise) cost,
      p.name, coalesce(nullif(v.image_url,''),p.images->0->>'url') image, p.hsn,
      p.packaging_paise+p.estimated_fulfillment_paise+coalesce(v.cost_paise,p.cost_paise) estimated_cost,
      coalesce(p.tax_bps,(settings->>'taxBps')::integer,0) tax_bps, (line->>'quantity')::integer quantity
    from jsonb_array_elements(p_items) line
    join public.product_variants v on v.sku = line->>'sku'
    join public.products p on p.id = v.product_id
    where p.status = 'active' and v.available and public.store_product_released(p.id,p.attributes)
    order by v.id
    for share of p for update of v
  loop
    if item.quantity not between 1 and coalesce(item.order_limit, 10)
      or (item.inventory_mode = 'stock' and item.stock < item.quantity) then
      raise exception 'Requested quantity is unavailable' using errcode = 'P0001';
    end if;
    subtotal := subtotal + item.price * item.quantity;
    snapshots := snapshots || to_jsonb(item);
  end loop;
  if jsonb_array_length(snapshots) <> jsonb_array_length(p_items) then
    raise exception 'A selected item is unavailable' using errcode = 'P0001';
  end if;
  if subtotal > 100000000 or subtotal < coalesce((settings->>'minimumPaise')::bigint, 0) then
    raise exception 'Bag total is outside the supported order range' using errcode = 'P0001';
  end if;

  if nullif(p_coupon, '') is not null then
    select * into coupon from public.coupons where code = p_coupon for update;
    if not found or not coupon.active or subtotal < coupon.min_subtotal_paise
      or (coupon.starts_at is not null and coupon.starts_at > now())
      or (coupon.ends_at is not null and coupon.ends_at <= now())
      or (coupon.usage_limit is not null and coupon.usage_limit <=
        (select count(*) from public.orders where coupon_code = coupon.code and order_status <> 'cancelled')) then
      raise exception 'Coupon is unavailable for this bag' using errcode = 'P0001';
    end if;
    if (coupon.first_order_only or coupon.per_customer_limit is not null) and (
      p_user is null or
      (coupon.first_order_only and exists(select 1 from public.orders where user_id=p_user and order_status<>'cancelled')) or
      (coupon.per_customer_limit is not null and coupon.per_customer_limit <=
        (select count(*) from public.orders where user_id=p_user and coupon_code=coupon.code and order_status<>'cancelled'))
    ) then raise exception 'Coupon is unavailable for this account' using errcode='P0001'; end if;
    select coalesce(sum(i.price*i.quantity),0) into eligible_subtotal
    from jsonb_to_recordset(snapshots) as i(product_id uuid,price bigint,quantity integer)
    where (coupon.product_id is null or i.product_id=coupon.product_id)
      and (coupon.collection_id is null or exists(select 1 from public.collection_products
        where product_id=i.product_id and collection_id=coupon.collection_id));
    if eligible_subtotal=0 and (coupon.product_id is not null or coupon.collection_id is not null) then
      raise exception 'Coupon does not apply to these items' using errcode='P0001';
    end if;
    discount := least(eligible_subtotal,coalesce(coupon.max_discount_paise,eligible_subtotal),
      case coupon.kind when 'fixed' then coupon.value when 'percent' then (eligible_subtotal*coupon.value)/100 else 0 end);
  end if;

  if p_customer is not null and (
    exists(select 1 from jsonb_array_elements_text(coalesce(settings->'blockedStates','[]'::jsonb)) x
      where lower(x)=lower(trim(p_customer->>'state')))
    or exists(select 1 from jsonb_array_elements_text(coalesce(settings->'blockedPins','[]'::jsonb)) x
      where x=p_customer->>'pincode')
  ) then raise exception 'Shipping is unavailable for this destination' using errcode='P0001'; end if;
  select entry into zone from jsonb_array_elements(coalesce(settings->'zones','[]'::jsonb)) entry
    where lower(entry->>'state')=lower(trim(p_customer->>'state')) limit 1;
  shipping := coalesce((zone->>'paise')::bigint,(settings->>'shippingPaise')::bigint,0);
  shipping_days := coalesce((zone->>'days')::integer,(settings->>'deliveryDays')::integer);
  if subtotal - discount >= (settings->>'freeThresholdPaise')::bigint then shipping := 0; end if;
  if p_method='cod' then shipping := shipping + coalesce((settings->>'codSurchargePaise')::bigint,0);
  else shipping := greatest(0,shipping-coalesce((settings->>'prepaidDiscountPaise')::bigint,0)); end if;
  if coupon.kind='shipping' then shipping := greatest(0,shipping-coalesce(coupon.max_discount_paise,shipping)); end if;
  -- Attribute the discount proportionally before applying each item's tax rate.
  -- Cumulative allocation accounts for every paise without floating point.
  select coalesce(sum(((line_total-discount_share)*tax_bps+5000)/10000),0) into tax
  from (
    select line_total,tax_bps,
      (running * discount / greatest(coalesce(eligible_subtotal,subtotal),1))::bigint -
        ((running-eligible_total) * discount / greatest(coalesce(eligible_subtotal,subtotal),1))::bigint discount_share
    from (
      select price*quantity line_total,tax_bps,eligible_total,sum(eligible_total) over(order by id)::bigint running
      from (
        select i.*,case when (coupon.product_id is null or i.product_id=coupon.product_id)
          and (coupon.collection_id is null or exists(select 1 from public.collection_products
            where product_id=i.product_id and collection_id=coupon.collection_id))
          then price*quantity else 0 end eligible_total
        from jsonb_to_recordset(snapshots) as i(id uuid,product_id uuid,price bigint,quantity integer,tax_bps integer)
      ) scoped
    ) lines
  ) allocated;
  total := subtotal + shipping + tax - discount;
  if p_key is null then
    return jsonb_build_object('subtotal', subtotal, 'shipping', shipping, 'tax', tax, 'discount', discount,
      'total', total, 'deliveryDays', shipping_days, 'cod', settings->'cod', 'prepaid', coalesce(settings->'prepaid','false'::jsonb));
  end if;

  if p_method='online' and total<100 then
    raise exception 'Online payment requires a total of at least ₹1' using errcode = 'P0001';
  end if;
  if total is distinct from p_expected_total then
    raise exception 'Your order total changed. Refresh the quote and try again.' using errcode = 'P0001';
  end if;

  insert into public.orders(
    idempotency_key,request_fingerprint,user_id,guest_token_hash,customer_name,customer_email,customer_phone,
    address,address_line_2,landmark,city,state,pincode,billing_address,subtotal,shipping_amount,discount_amount,
    tax_amount,total_amount,coupon_code,payment_method,payment_status,order_status,fulfillment_status,terms_accepted_at,payment_hold_expires_at,estimated_payment_fee
  ) values (
    p_key,p_fingerprint,p_user,p_token_hash,p_customer->>'name',p_customer->>'email',p_customer->>'phone',
    p_customer->>'address',coalesce(p_customer->>'addressLine2',''),coalesce(p_customer->>'landmark',''),
    p_customer->>'city',p_customer->>'state',p_customer->>'pincode',p_customer->'billing',subtotal,shipping,
    discount,tax,total,coupon.code,p_method,
    case when p_method='online' then 'pending' else 'unpaid' end,
    case when p_method='online' then 'pending_payment' else 'confirmed' end,
    case when p_method='online' then 'awaiting_payment' else 'awaiting_submission' end,
    case when p_admin is null then now() end,
    case when p_method='online' then now()+interval '45 minutes' end,
    case when p_method='cod' then (total*coalesce((settings->>'codFeeBps')::bigint,0)+5000)/10000
      else (total*(settings->>'onlineFeeBps')::bigint+5000)/10000 end
  ) returning * into inserted;
  for item in
    select * from jsonb_to_recordset(snapshots) as i(
      id uuid, sku text, size text, colour text, inventory_mode text,
      price bigint, cost bigint, name text, image text, quantity integer, estimated_cost bigint, hsn text)
  loop
    insert into public.order_items(order_id,external_sku,product_name_snapshot,product_image_snapshot,
      selected_variant,quantity,unit_price,total_price,variant_id,cost_price_snapshot,size_snapshot,
      colour_snapshot,inventory_mode_snapshot,estimated_cost_snapshot,hsn_snapshot)
    values (inserted.id,item.sku,item.name,item.image,concat_ws(' / ',item.size,nullif(item.colour,'')),
      item.quantity,item.price,item.price * item.quantity,item.id,item.cost,item.size,item.colour,item.inventory_mode,item.estimated_cost,item.hsn);
    if item.inventory_mode = 'stock' then
      update public.product_variants set stock = stock - item.quantity where id = item.id returning stock into balance;
      insert into public.inventory_movements(variant_id, order_id, delta, balance, reason)
      values (item.id, inserted.id, -item.quantity, balance, case when p_method='online' then 'Online payment hold' else 'Confirmed COD order' end);
      if p_method='online' then
        insert into public.inventory_reservations(order_id,variant_id,quantity,expires_at)
        values(inserted.id,item.id,item.quantity,inserted.payment_hold_expires_at);
      end if;
    end if;
  end loop;
  if p_user is not null then
    delete from public.saved_carts sc where sc.user_id=p_user and (select jsonb_agg(jsonb_build_object('sku',line->'sku','quantity',line->'quantity')) from jsonb_array_elements(case jsonb_typeof(sc.items) when 'array' then sc.items else '[]'::jsonb end) line)=p_items;
  end if;
  insert into public.order_status_history(order_id,actor_id,status) values(inserted.id,p_admin,inserted.order_status);
  if p_admin is not null then
    insert into public.order_admin_notes(order_id,actor_id,note) values(inserted.id,p_admin,p_note);
    insert into public.admin_audit(actor_id,action,target) values(p_admin,'create_manual_order',inserted.id::text);
  end if;
  return jsonb_build_object('id', inserted.id, 'orderNumber', inserted.order_number, 'replayed', false);
end $$;
revoke execute on function public.store_checkout(jsonb,text,uuid,text,uuid,jsonb,text,bigint,text,uuid,text) from public, anon, authenticated;
grant execute on function public.store_checkout(jsonb,text,uuid,text,uuid,jsonb,text,bigint,text,uuid,text) to service_role;

