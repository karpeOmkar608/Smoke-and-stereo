create index payment_revenue_created on public.payment_transactions(created_at,order_id) where status='paid';
create index refunds_created on public.refunds(created_at,order_id);
create or replace function public.store_dashboard(p_from timestamptz,p_to timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with orders_in_range as (
    select * from public.orders where created_at>=p_from and created_at<p_to
  ),
  paid as (
    select p.order_id,sum(p.amount) amount,min(p.created_at) paid_at,
      min(coalesce(p.payment_response->>'method',p.provider)) method
    from public.payment_transactions p where p.status='paid' and p.created_at>=p_from and p.created_at<p_to group by p.order_id
  ),
  refunded as (
    select coalesce(sum(amount_paise),0) amount from public.refunds where created_at>=p_from and created_at<p_to
  ),
  daily_orders as (
    select (created_at at time zone 'Asia/Kolkata')::date as business_day,count(*) orders from orders_in_range group by 1
  ),
  daily_paid as (
    select (paid_at at time zone 'Asia/Kolkata')::date as business_day,sum(amount) paid from paid group by 1
  ),
  daily as (
    select d.business_day::date as date,coalesce(daily_orders.orders,0) orders,coalesce(daily_paid.paid,0) paid
    from generate_series((p_from at time zone 'Asia/Kolkata')::date,
      ((p_to - interval '1 microsecond') at time zone 'Asia/Kolkata')::date,interval '1 day') d(business_day)
    left join daily_orders on daily_orders.business_day=d.business_day::date
    left join daily_paid on daily_paid.business_day=d.business_day::date
    where p_to>p_from and p_to-p_from<=interval '370 days'
  ),
  totals as (
    select coalesce(sum(o.subtotal),0) gross,coalesce(sum(o.discount_amount),0) discounts,
      coalesce(sum(o.tax_amount),0) taxes,coalesce(sum(p.amount),0) receipts,count(*) paid_orders
    from paid p join public.orders o on o.id=p.order_id
  ),
  costs as (
    select i.order_id,case when count(i.estimated_cost_snapshot)=count(*) then sum(i.estimated_cost_snapshot*i.quantity) end cost
    from paid p join public.order_items i on i.order_id=p.order_id group by 1
  ),
  contribution as (
    select coalesce(sum(o.subtotal-o.discount_amount-coalesce(o.estimated_payment_fee,0)-costs.cost),0) estimate,
      count(*) filter(where costs.cost is not null) included,
      count(*) filter(where costs.cost is not null and o.estimated_payment_fee is null) fee_unknown
    from paid p join public.orders o on o.id=p.order_id join costs on costs.order_id=o.id
  ),
  item_totals as (
    select i.external_sku sku,max(i.product_name_snapshot) name,
      sum(i.quantity) quantity,sum(i.total_price) gross
    from paid p join public.order_items i on i.order_id=p.order_id group by i.external_sku
    order by quantity desc,i.external_sku limit 25
  ),
  category_totals as (
    select coalesce(c.name,'Uncategorized') label,sum(i.quantity) quantity,sum(i.total_price) gross
    from paid p join public.order_items i on i.order_id=p.order_id
    left join public.product_variants v on v.id=i.variant_id
    left join public.products product on v.product_id=product.id
    left join public.categories c on c.id=product.category_id
    group by 1 order by 3 desc,1 limit 25
  ),
  collection_totals as (
    select c.name label,sum(i.quantity) quantity,sum(i.total_price) gross
    from paid p join public.order_items i on i.order_id=p.order_id
    join public.product_variants v on v.id=i.variant_id
    join public.collection_products cp on v.product_id=cp.product_id
    join public.collections c on c.id=cp.collection_id
    group by 1 order by 3 desc,1 limit 25
  ),
  states as (select order_status status,count(*) count from orders_in_range group by 1 order by 2 desc,1),
  methods as (select method,count(*) count from paid group by 1 order by 2 desc,1),
  customers as (
    select distinct lower(customer_email) email from orders_in_range where order_status not in ('cancelled','pending_payment')
  ),
  repeat_customers as (
    select count(*) amount from customers c where exists(select 1 from public.orders o
      where lower(o.customer_email)=c.email and o.created_at<p_from and o.order_status not in ('cancelled','pending_payment'))
  )
  select jsonb_build_object(
    'orders',(select count(*) from orders_in_range),
    'customers',(select count(*) from customers),
    'returning',(select amount from repeat_customers),
    'products',(select count(*) from public.products where status='active'),
    'paid',totals.receipts,'gross',totals.gross,'discounts',totals.discounts,'taxes',totals.taxes,
    'refunds',refunded.amount,'estimate',contribution.estimate,'costedOrders',contribution.included,'feeUnknown',contribution.fee_unknown,'average',coalesce(totals.receipts/nullif(totals.paid_orders,0),0),
    'pending',(select count(*) from orders_in_range where order_status in ('confirmed','processing','pending_payment')),
    'awaiting',(select count(*) from orders_in_range where fulfillment_status='awaiting_submission'),
    'shipped',(select count(*) from orders_in_range where order_status='shipped'),
    'delivered',(select count(*) from orders_in_range where order_status='delivered'),
    'cancelled',(select count(*) from orders_in_range where order_status='cancelled'),
    'low',(select count(*) from public.product_variants v join public.products p on p.id=v.product_id
      where p.status='active' and v.inventory_mode='stock' and v.stock between 1 and v.low_stock_threshold),
    'out',(select count(*) from public.product_variants v join public.products p on p.id=v.product_id
      where p.status='active' and v.inventory_mode='stock' and v.stock=0),
    'daily',(select coalesce(jsonb_agg(to_jsonb(daily) order by date),'[]') from daily),
    'items',(select coalesce(jsonb_agg(to_jsonb(item_totals)),'[]') from item_totals),
    'categories',(select coalesce(jsonb_agg(to_jsonb(category_totals)),'[]') from category_totals),
    'collections',(select coalesce(jsonb_agg(to_jsonb(collection_totals)),'[]') from collection_totals),
    'states',(select coalesce(jsonb_agg(to_jsonb(states)),'[]') from states),
    'methods',(select coalesce(jsonb_agg(to_jsonb(methods)),'[]') from methods)
  ) from totals cross join refunded cross join contribution
$$;
create index orders_email_prior on public.orders(lower(customer_email),created_at);


create function public.store_customer_summary(p_query text,p_segment text,p_offset integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with settled as (
    select order_id,sum(amount) paid from public.payment_transactions where status='paid' group by order_id
  ),
  refunds as (select order_id,sum(amount_paise) amount from public.refunds group by order_id),
  contacts as (
    select lower(o.customer_email) email,count(*) orders,max(o.created_at) last_order,
      (array_agg(o.customer_name order by o.created_at desc,o.id))[1] name,
      (array_agg(o.customer_phone order by o.created_at desc,o.id))[1] phone,
      coalesce(sum(settled.paid),0)-coalesce(sum(refunds.amount),0) spending
    from public.orders o left join settled on settled.order_id=o.id left join refunds on refunds.order_id=o.id
    where o.order_status not in ('cancelled','pending_payment')
    group by 1
  ),
  records as (
    select coalesce(c.email,lower(p.email)) email,coalesce(nullif(p.full_name,''),c.name,'') name,
      coalesce(nullif(p.phone,''),c.phone,'') phone,p.id as profile_id,
      p.created_at as registered,c.last_order,coalesce(c.orders,0) orders,coalesce(c.spending,0) spending
    from contacts c full outer join public.profiles p on lower(p.email)=c.email
    where coalesce(c.email,p.email) is not null
  ),
  matching as (
    select * from records where (
      nullif(trim(p_query),'') is null or position(lower(p_query) in lower(email))>0 or
      position(lower(p_query) in lower(name))>0 or position(p_query in phone)>0
    ) and (
      coalesce(p_segment,'')='' or (p_segment='registered' and profile_id is not null)
      or (p_segment='guest' and profile_id is null) or (p_segment='returning' and orders>1)
    )
  )
  select jsonb_build_object('count',(select count(*) from matching),'rows',
    coalesce((select jsonb_agg(to_jsonb(page)) from (select * from matching order by last_order desc nulls last,email limit 25 offset greatest(0,p_offset)) page),'[]'::jsonb))
$$;
revoke execute on function public.store_customer_summary(text,text,integer) from public,anon,authenticated;
grant execute on function public.store_customer_summary(text,text,integer) to service_role;
