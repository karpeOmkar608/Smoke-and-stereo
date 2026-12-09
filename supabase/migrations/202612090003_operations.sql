create function public.store_product(p_actor uuid, p_id uuid, p_product jsonb, p_collections uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved_id uuid; old_slug text; new_slug text := nullif(p_product->>'slug','');
begin
  perform pg_advisory_xact_lock(393429);
  if exists(select 1 from public.products where id is distinct from p_id and
    (lower(sku)=lower(p_product->>'sku') or lower(sku)=new_slug or slug in (new_slug,lower(p_product->>'sku'))))
    or exists(select 1 from public.product_slug_history where product_id is distinct from p_id and
      slug in (new_slug,lower(p_product->>'sku'))) then
    raise exception 'This SKU or slug is already reserved' using errcode='P0001';
  end if;
  if p_id is null then
    insert into public.products(sku,name,description,status,images,category_id,featured,fabric,fit,size_guide,price_paise,cost_paise)
    values(p_product->>'sku',p_product->>'name',p_product->>'description',p_product->>'status',p_product->'images',
      (p_product->>'category_id')::uuid,(p_product->>'featured')::boolean,p_product->>'fabric',
      p_product->>'fit',p_product->>'size_guide',(p_product->>'price_paise')::bigint,(p_product->>'cost_paise')::bigint)
    returning id into strict saved_id;
  else
    select slug into strict old_slug from public.products where id=p_id for update;
    update public.products p set name=p_product->>'name',description=p_product->>'description',
      status=p_product->>'status', images=p_product->'images',category_id=(p_product->>'category_id')::uuid,
      featured=(p_product->>'featured')::boolean,fabric=p_product->>'fabric',fit=p_product->>'fit',
      size_guide=p_product->>'size_guide',price_paise=(p_product->>'price_paise')::bigint,
      cost_paise=(p_product->>'cost_paise')::bigint
    where p.id=p_id and p.sku=p_product->>'sku' returning id into strict saved_id;
  end if;
  update public.products p set slug=new_slug,compare_at_paise=(p_product->>'compare_at_paise')::bigint,
    packaging_paise=coalesce((p_product->>'packaging_paise')::bigint,0),
    estimated_fulfillment_paise=coalesce((p_product->>'estimated_fulfillment_paise')::bigint,0),
    tax_bps=(p_product->>'tax_bps')::integer,hsn=nullif(p_product->>'hsn',''),size_guide_id=(p_product->>'size_guide_id')::uuid,attributes=coalesce(p_product->'attributes','{}'::jsonb)
  where p.id=saved_id;
  if old_slug is not null and old_slug is distinct from new_slug then
    insert into public.product_slug_history(slug,product_id) values(old_slug,saved_id) on conflict do nothing;
  end if;
  delete from public.collection_products cp where cp.product_id = saved_id;
  insert into public.collection_products(product_id, collection_id)
  select saved_id, id from unnest(p_collections) id
  on conflict do nothing;
  insert into public.admin_audit(actor_id,action,target)
  values(p_actor,'save_product',saved_id::text);
  return saved_id;
end $$;

create function public.store_variant(p_actor uuid,p_id uuid,p_variant jsonb,p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare saved public.product_variants; previous public.product_variants;
begin
  if p_id is null then
    insert into public.product_variants(product_id,sku,size,colour,colour_hex,price_paise,cost_paise,
      stock,inventory_mode,available,low_stock_threshold,order_limit,dispatch_days)
    values((p_variant->>'product_id')::uuid,p_variant->>'sku',p_variant->>'size',p_variant->>'colour',
      p_variant->>'colour_hex',(p_variant->>'price_paise')::bigint,(p_variant->>'cost_paise')::bigint,
      (p_variant->>'stock')::integer,p_variant->>'inventory_mode',(p_variant->>'available')::boolean,
      (p_variant->>'low_stock_threshold')::integer,(p_variant->>'order_limit')::integer,(p_variant->>'dispatch_days')::integer)
    returning * into strict saved;
  else
    select * into strict previous from public.product_variants where id=p_id for update;
    if previous.stock is distinct from (p_variant->>'expected_stock')::integer then
      raise exception 'Stock changed since this page loaded. Refresh before saving.' using errcode = 'P0001';
    end if;
    if previous.inventory_mode <> p_variant->>'inventory_mode' and exists (
      select 1 from public.order_items i join public.orders o on o.id=i.order_id
      where i.variant_id=p_id and o.order_status in ('confirmed','processing')
    ) then
      raise exception 'Finish open orders before changing inventory mode.' using errcode = 'P0001';
    end if;
    update public.product_variants v set size=p_variant->>'size',colour=p_variant->>'colour',
      colour_hex=p_variant->>'colour_hex',price_paise=(p_variant->>'price_paise')::bigint,
      cost_paise=(p_variant->>'cost_paise')::bigint,stock=(p_variant->>'stock')::integer,
      inventory_mode=p_variant->>'inventory_mode',available=(p_variant->>'available')::boolean,
      low_stock_threshold=(p_variant->>'low_stock_threshold')::integer,
      order_limit=(p_variant->>'order_limit')::integer,dispatch_days=(p_variant->>'dispatch_days')::integer
    where v.id=p_id and v.product_id=(p_variant->>'product_id')::uuid and v.sku=p_variant->>'sku'
    returning * into strict saved;
  end if;
  update public.product_variants set image_url=coalesce(p_variant->>'image_url','') where id=saved.id;
  if saved.stock <> coalesce(previous.stock,0) then
    if nullif(trim(p_reason),'') is null then raise exception 'A stock adjustment reason is required' using errcode = 'P0001'; end if;
    insert into public.inventory_movements(variant_id,actor_id,delta,balance,reason)
    values(saved.id,p_actor,saved.stock-coalesce(previous.stock,0),saved.stock,p_reason);
  end if;
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'save_variant',saved.id::text);
  return saved.id;
end $$;

create function public.store_cancel_order(p_actor uuid,p_order uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; line record; balance integer;
begin
  select * into strict o from public.orders where id=p_order for update;
  if o.order_status = 'cancelled' then return; end if;
  if o.order_status not in ('confirmed','processing') or o.payment_status <> 'unpaid'
    or o.fulfillment_status = 'legacy_review'
    or exists (select 1 from public.fulfillments where order_id=p_order and status not in ('failed','cancelled')) then
    raise exception 'This order is ineligible for cancellation' using errcode='P0001';
  end if;
  for line in select variant_id,quantity from public.order_items
    where order_id=p_order and inventory_mode_snapshot='stock' order by variant_id
  loop
    update public.product_variants set stock=stock+line.quantity where id=line.variant_id returning stock into strict balance;
    insert into public.inventory_movements(variant_id,order_id,actor_id,delta,balance,reason)
    values(line.variant_id,p_order,p_actor,line.quantity,balance,'Cancelled order');
  end loop;
  update public.orders set order_status='cancelled',fulfillment_status='cancelled' where id=p_order;
  insert into public.order_status_history(order_id,actor_id,status,reason) values(p_order,p_actor,'cancelled',p_reason);
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'cancel_order',p_order::text);
end $$;

create function public.store_fulfillment(p_actor uuid,p_order uuid,p_id uuid,p_data jsonb,p_items jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare o public.orders; f public.fulfillments; line record; ordered integer; assigned integer;
  total_qty bigint; shipped_qty bigint; delivered_qty bigint; order_state text; fulfillment_state text;
begin
  select * into strict o from public.orders where id=p_order for update;
  if o.order_status not in ('confirmed','processing','shipped','delivered') or o.fulfillment_status='legacy_review'
    or (o.payment_method <> 'cod' and o.payment_status <> 'paid') then
    raise exception 'This order is ineligible for fulfillment' using errcode='P0001';
  end if;
  if p_id is null then
    if o.order_status in ('shipped','delivered') or jsonb_array_length(p_items) < 1 then
      raise exception 'Select unassigned items to fulfill' using errcode='P0001';
    end if;
    insert into public.fulfillments(order_id,supplier_name,supplier_reference,notes,
      supplier_cost_paise,supplier_shipping_paise,estimated_dispatch,estimated_delivery,supplier_payment_status)
    values(p_order,p_data->>'supplier',p_data->>'reference',p_data->>'notes',
      (p_data->>'supplierCost')::bigint,(p_data->>'supplierShipping')::bigint,
      (p_data->>'estimatedDispatch')::date,(p_data->>'estimatedDelivery')::date,coalesce(p_data->>'supplierPayment','unpaid'))
    returning * into f;
    for line in select * from jsonb_to_recordset(p_items) as i(id uuid,quantity integer,reference text)
    loop
      select quantity into ordered from public.order_items where id=line.id and order_id=p_order;
      select coalesce(sum(fi.quantity),0) into assigned from public.fulfillment_items fi
      join public.fulfillments other on other.id=fi.fulfillment_id
      where fi.order_item_id=line.id and other.status not in ('failed','cancelled');
      if ordered is null or line.quantity < 1 or assigned+line.quantity>ordered then
        raise exception 'Fulfillment exceeds remaining quantity' using errcode='P0001';
      end if;
      insert into public.fulfillment_items(fulfillment_id,order_item_id,quantity,supplier_product_reference)
      values(f.id,line.id,line.quantity,nullif(line.reference,''));
    end loop;
  else
    select * into strict f from public.fulfillments where id=p_id and order_id=p_order;
    if not (
      f.status = p_data->>'status' or
      (f.status in ('submitted','accepted','in_production','ready','on_hold') and p_data->>'status' in ('on_hold','shipped','failed','cancelled')) or
      (f.status in ('submitted','on_hold') and p_data->>'status' in ('accepted','in_production','ready')) or
      (f.status='accepted' and p_data->>'status' in ('in_production','ready')) or
      (f.status='in_production' and p_data->>'status'='ready') or
      (f.status='shipped' and p_data->>'status'='delivered')
    ) then raise exception 'Invalid fulfillment transition' using errcode='P0001'; end if;
    if p_data->>'status' in ('shipped','delivered') and
      (nullif(p_data->>'courier','') is null or nullif(p_data->>'tracking','') is null) then
      raise exception 'Courier and tracking number are required' using errcode='P0001';
    end if;
    if (p_data->>'dispatchedAt')::timestamptz>now() or (p_data->>'deliveredAt')::timestamptz>now() or
      coalesce((p_data->>'deliveredAt')::timestamptz,f.delivered_at,now()) <
      coalesce((p_data->>'dispatchedAt')::timestamptz,f.dispatched_at,now()) then
      raise exception 'Check the actual shipment dates' using errcode='P0001';
    end if;
    update public.fulfillments set status=p_data->>'status',courier=nullif(p_data->>'courier',''),
      tracking_number=nullif(p_data->>'tracking',''),tracking_url=nullif(p_data->>'trackingUrl',''),
      supplier_payment_status=coalesce(p_data->>'supplierPayment',supplier_payment_status),
      dispatched_at=case when p_data->>'status' in ('shipped','delivered') then coalesce((p_data->>'dispatchedAt')::timestamptz,dispatched_at,now()) end,
      delivered_at=case when p_data->>'status'='delivered' then coalesce((p_data->>'deliveredAt')::timestamptz,delivered_at,now()) end
    where id=f.id returning * into f;
  end if;
  select sum(quantity) into total_qty from public.order_items where order_id=p_order;
  select coalesce(sum(fi.quantity) filter(where s.status in ('shipped','delivered')),0),
    coalesce(sum(fi.quantity) filter(where s.status='delivered'),0) into shipped_qty, delivered_qty
  from public.fulfillments s join public.fulfillment_items fi on fi.fulfillment_id=s.id where s.order_id=p_order;
  order_state := case when delivered_qty=total_qty then 'delivered' when shipped_qty=total_qty then 'shipped' else 'processing' end;
  fulfillment_state := case when delivered_qty=total_qty then 'delivered' when shipped_qty=total_qty then 'shipped'
    when shipped_qty>0 then 'partially_shipped'
    when exists(select 1 from public.fulfillments where order_id=p_order and status not in ('failed','cancelled')) then 'submitted'
    else 'awaiting_submission' end;
  update public.orders set order_status=order_state,fulfillment_status=fulfillment_state,
    delivered_at=case when order_state='delivered' then
      coalesce((select max(s.delivered_at) from public.fulfillments s where s.order_id=p_order),delivered_at,now())
      else delivered_at end
    where id=p_order;
  if o.order_status<>order_state or o.fulfillment_status<>fulfillment_state then
    insert into public.order_status_history(order_id,actor_id,status) values(p_order,p_actor,fulfillment_state);
  end if;
  insert into public.admin_audit(actor_id,action,target,details)
  values(p_actor,'save_fulfillment',f.id::text,jsonb_build_object('status',f.status));
  return f.id;
end $$;

create function public.store_dashboard(p_from timestamptz,p_to timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with orders_in_range as (select * from public.orders where created_at >= p_from and created_at < p_to),
  daily as (
    select (created_at at time zone 'Asia/Kolkata')::date as date, count(*) as orders,
      coalesce(sum(total_amount) filter(where payment_status='paid'),0) as paid
    from orders_in_range group by 1 order by 1
  )
  select jsonb_build_object(
    'orders',(select count(*) from orders_in_range),
    'customers',(select count(distinct lower(customer_email)) from orders_in_range),
    'products',(select count(*) from public.products where status='active'),
    'paid',(select coalesce(sum(total_amount),0) from orders_in_range where payment_status='paid'),
    'gross',(select coalesce(sum(subtotal),0) from orders_in_range where payment_status='paid'),
    'discounts',(select coalesce(sum(discount_amount),0) from orders_in_range where payment_status='paid'),
    'taxes',(select coalesce(sum(tax_amount),0) from orders_in_range where payment_status='paid'),
    'pending',(select count(*) from orders_in_range where order_status in ('confirmed','processing','pending_payment')),
    'awaiting',(select count(*) from orders_in_range where fulfillment_status='awaiting_submission'),
    'shipped',(select count(*) from orders_in_range where order_status='shipped'),
    'delivered',(select count(*) from orders_in_range where order_status='delivered'),
    'cancelled',(select count(*) from orders_in_range where order_status='cancelled'),
    'low',(select count(*) from public.product_variants v join public.products p on p.id=v.product_id
      where p.status='active' and v.inventory_mode='stock' and v.stock between 1 and v.low_stock_threshold),
    'out',(select count(*) from public.product_variants v join public.products p on p.id=v.product_id
      where p.status='active' and v.inventory_mode='stock' and v.stock=0),
    'daily',(select coalesce(jsonb_agg(to_jsonb(daily) order by date),'[]') from daily)
  )
$$;

revoke execute on function public.store_product(uuid,uuid,jsonb,uuid[]),
  public.store_variant(uuid,uuid,jsonb,text), public.store_cancel_order(uuid,uuid,text),
  public.store_fulfillment(uuid,uuid,uuid,jsonb,jsonb), public.store_dashboard(timestamptz,timestamptz)
  from public, anon, authenticated;
grant execute on function public.store_product(uuid,uuid,jsonb,uuid[]),
  public.store_variant(uuid,uuid,jsonb,text), public.store_cancel_order(uuid,uuid,text),
  public.store_fulfillment(uuid,uuid,uuid,jsonb,jsonb), public.store_dashboard(timestamptz,timestamptz)
  to service_role;

