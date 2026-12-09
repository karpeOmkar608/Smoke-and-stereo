alter table public.orders drop constraint orders_order_status_check;
alter table public.orders add constraint orders_order_status_check
  check (order_status in ('pending_payment','confirmed','processing','shipped','delivered','cancelled','refunded','return_requested','returned'));
alter table public.orders drop constraint orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid','pending','authorized','paid','failed','partially_refunded','refunded'));
alter table public.orders add column delivered_at timestamptz;

create table public.return_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  kind text not null check (kind in ('return','cancellation')),
  reason text not null,
  status text not null default 'requested'
    check (status in ('requested','under_review','approved','rejected','pickup_scheduled','in_transit','received','refund_initiated','completed')),
  pickup_details text not null default '',
  internal_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id,kind)
);
create table public.return_items (
  request_id uuid not null references public.return_requests(id),
  order_item_id uuid not null references public.order_items(id),
  quantity integer not null check (quantity between 1 and 10),
  primary key (request_id,order_item_id)
);
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  request_id uuid references public.return_requests(id),
  amount_paise bigint not null check (amount_paise > 0),
  method text not null,
  verified_reference text not null unique,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index refunds_order on public.refunds(order_id);
create index return_requests_created on public.return_requests(created_at desc,id);
create trigger touch_return_requests before update on public.return_requests for each row execute function public.touch_updated_at();

create table public.invoices (
  order_id uuid primary key references public.orders(id),
  invoice_number text not null unique,
  business jsonb not null,
  payment_status text not null,
  issued_at timestamptz not null default now()
);
create sequence public.store_invoice_number;

alter table public.return_requests enable row level security;
alter table public.return_items enable row level security;
alter table public.refunds enable row level security;
alter table public.invoices enable row level security;
revoke all on public.return_requests, public.return_items, public.refunds, public.invoices from public, anon, authenticated;
grant select on public.return_requests, public.return_items, public.refunds, public.invoices to service_role;
-- Authenticated permissions are explicit for Supabase projects with automatic exposure disabled.
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.wishlist to authenticated;
grant select, insert, update, delete on public.saved_addresses, public.saved_carts to authenticated;
grant select, insert, update, delete on public.wishlist, public.saved_addresses, public.saved_carts to service_role;

create function public.store_customer_request(
  p_order uuid, p_kind text, p_reason text, p_items jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare o public.orders; request uuid; days integer; line record; ordered_qty integer;
begin
  select * into strict o from public.orders where id=p_order for update;
  if p_kind='cancellation' then
    if o.order_status not in ('confirmed','processing') or o.fulfillment_status='legacy_review'
      or exists (select 1 from public.fulfillments where order_id=p_order and status not in ('failed','cancelled')) then
      raise exception 'This order is ineligible for cancellation' using errcode='P0001';
    end if;
  elsif p_kind='return' then
    select coalesce((setting_value->>'returnDays')::integer,0) into days
    from public.site_settings where setting_key='commerce';
    if coalesce(days,0)<=0 or o.order_status<>'delivered' or o.delivered_at is null
      or o.delivered_at+make_interval(days=>days)<now() or jsonb_array_length(p_items)<1 then
      raise exception 'This order is outside the configured return window' using errcode='P0001';
    end if;
  else
    raise exception 'Invalid request type' using errcode='P0001';
  end if;
  insert into public.return_requests(order_id,kind,reason) values(p_order,p_kind,p_reason) returning id into request;
  if p_kind='return' then
    for line in select * from jsonb_to_recordset(p_items) as i(id uuid, quantity integer)
    loop
      select quantity into ordered_qty from public.order_items where id=line.id and order_id=p_order;
      if ordered_qty is null or line.quantity not between 1 and ordered_qty then
        raise exception 'Invalid return item or quantity' using errcode='P0001';
      end if;
      insert into public.return_items values(request,line.id,line.quantity);
    end loop;
    update public.orders set order_status='return_requested' where id=p_order;
  end if;
  insert into public.order_status_history(order_id,status) values(p_order,p_kind || '_requested');
  return request;
end $$;

create function public.store_review_request(
  p_actor uuid,p_id uuid,p_status text,p_notes text,p_pickup text,p_restock boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare r public.return_requests; o public.orders; line record; balance integer;
begin
  select * into strict r from public.return_requests where id=p_id;
  select * into strict o from public.orders where id=r.order_id for update;
  select * into strict r from public.return_requests where id=p_id for update;
  if r.status=p_status and p_restock then raise exception 'Stock can only be restored at inspection' using errcode='P0001'; end if;
  if not (r.status=p_status or case r.status
    when 'requested' then p_status in ('under_review','approved','rejected')
    when 'under_review' then p_status in ('approved','rejected')
    when 'approved' then case when r.kind='cancellation' then p_status='completed'
      else p_status in ('pickup_scheduled','received') end
    when 'pickup_scheduled' then p_status in ('in_transit','received')
    when 'in_transit' then p_status='received'
    when 'received' then p_status in ('refund_initiated','completed')
    when 'refund_initiated' then p_status='completed'
    else false end) then
      raise exception 'Invalid request status transition' using errcode='P0001';
  end if;
  if p_restock then
    if r.kind<>'return' or p_status<>'received' then raise exception 'Restock only after inspection' using errcode='P0001'; end if;
    for line in select i.variant_id, ri.quantity from public.return_items ri join public.order_items i on i.id=ri.order_item_id
      join public.product_variants v on v.id=i.variant_id
      where ri.request_id=p_id and i.inventory_mode_snapshot='stock' and v.inventory_mode='stock' order by i.variant_id
    loop
      update public.product_variants set stock=stock+line.quantity where id=line.variant_id returning stock into strict balance;
      insert into public.inventory_movements(variant_id,order_id,actor_id,delta,balance,reason)
      values(line.variant_id,o.id,p_actor,line.quantity,balance,'Inspected return');
    end loop;
  end if;
  if r.status<>p_status then
    if r.kind='cancellation' and p_status in ('approved','completed') then
      perform public.store_cancel_order(p_actor,o.id,'Approved cancellation request');
    elsif r.kind='return' and p_status in ('rejected','completed') then
      update public.orders set order_status=case when p_status='completed' and
        (select sum(quantity) from public.return_items where request_id=p_id)=
        (select sum(quantity) from public.order_items where order_id=o.id)
        then 'returned' else 'delivered' end where id=o.id;
    end if;
    insert into public.order_status_history(order_id,actor_id,status) values(o.id,p_actor,r.kind||'_'||p_status);
  end if;
  update public.return_requests set status=p_status,internal_notes=p_notes,pickup_details=p_pickup where id=p_id;
  insert into public.admin_audit(actor_id,action,target,details)
  values(p_actor,'review_customer_request',p_id::text,jsonb_build_object('status',p_status,'restocked',p_restock));
end $$;

create function public.store_record_cod(p_actor uuid,p_order uuid,p_reference text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into strict o from public.orders where id=p_order for update;
  if o.payment_method<>'cod' or o.payment_status<>'unpaid' or o.fulfillment_status<>'delivered' then
    raise exception 'Only delivered, unpaid COD orders can be reconciled' using errcode='P0001';
  end if;
  insert into public.payment_transactions(order_id,provider,provider_transaction_id,amount,status)
  values(o.id,'manual_cod','cod:'||p_reference,o.total_amount,'paid');
  update public.orders set payment_status='paid' where id=o.id;
  insert into public.order_status_history(order_id,actor_id,status) values(o.id,p_actor,'cod_payment_recorded');
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'record_cod_collection',o.id::text);
end $$;

create function public.store_record_refund(
  p_actor uuid,p_order uuid,p_request uuid,p_amount bigint,p_method text,p_reference text,
  p_provider text default 'manual_cod',p_payment text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; r public.return_requests; returned_total bigint; saved_refunds bigint; paid bigint;
begin
  select * into strict o from public.orders where id=p_order for update;
  select * into strict r from public.return_requests where id=p_request and order_id=p_order and kind='return' for update;
  if (p_provider='manual_cod' and o.payment_method<>'cod') or
    (p_provider='razorpay' and (o.payment_method<>'online' or p_payment is null)) or
    p_provider not in ('manual_cod','razorpay') or o.payment_status not in ('paid','partially_refunded') or
    r.status not in ('received','refund_initiated','completed') then
    raise exception 'This refund is ineligible for recording' using errcode='P0001';
  end if;
  select coalesce(sum(amount),0) into paid from public.payment_transactions where order_id=o.id and status='paid' and provider=p_provider
    and (p_payment is null or provider_transaction_id=p_payment);
  select coalesce(sum(amount_paise),0) into saved_refunds from public.refunds where order_id=o.id;
  select coalesce(sum(i.unit_price*ri.quantity),0) into returned_total
    from public.return_items ri join public.order_items i on i.id=ri.order_item_id where ri.request_id=p_request;
  -- Partial refunds are bounded by the net item value attributable to returned units.
  if returned_total<o.subtotal then
    returned_total := returned_total * (o.subtotal-o.discount_amount+o.tax_amount) / greatest(o.subtotal,1);
  else
    returned_total := o.total_amount;
  end if;
  if p_amount<1 or saved_refunds+p_amount>least(paid,returned_total) then
    raise exception 'Refund exceeds the eligible recorded amount' using errcode='P0001';
  end if;
  insert into public.refunds(order_id,request_id,amount_paise,method,verified_reference,actor_id)
  values(o.id,r.id,p_amount,p_method,p_reference,p_actor);
  update public.orders set payment_status=case when saved_refunds+p_amount=paid then 'refunded' else 'partially_refunded' end where id=o.id;
  insert into public.order_status_history(order_id,actor_id,status) values(o.id,p_actor,'refund_recorded');
  insert into public.admin_audit(actor_id,action,target,details)
  values(p_actor,'record_refund',o.id::text,jsonb_build_object('amount',p_amount,'provider',p_provider));
end $$;

create function public.store_issue_invoice(p_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.invoices; o public.orders; business jsonb; n text;
begin
  select * into strict o from public.orders where id=p_order for update;
  select * into i from public.invoices where order_id=p_order;
  if found then return to_jsonb(i); end if;
  if o.payment_status not in ('paid','partially_refunded','refunded') then
    raise exception 'Invoice is available after payment is recorded' using errcode='P0001';
  end if;
  select setting_value into business from public.site_settings where setting_key='business';
  if nullif(business->>'name','') is null or nullif(business->>'address','') is null then
    raise exception 'Configure the business name and address before issuing invoices' using errcode='P0001';
  end if;
  n := nextval('public.store_invoice_number')::text;
  insert into public.invoices(order_id,invoice_number,business,payment_status)
  values(o.id,coalesce(nullif(business->>'invoicePrefix',''),'SSI')||'-'||lpad(n,greatest(6,length(n)),'0'),business,o.payment_status)
  returning * into i;
  return to_jsonb(i);
end $$;

revoke execute on function public.store_customer_request(uuid,text,text,jsonb),
  public.store_review_request(uuid,uuid,text,text,text,boolean), public.store_record_cod(uuid,uuid,text),
  public.store_record_refund(uuid,uuid,uuid,bigint,text,text,text,text), public.store_issue_invoice(uuid)
  from public,anon,authenticated;
grant execute on function public.store_customer_request(uuid,text,text,jsonb),
  public.store_review_request(uuid,uuid,text,text,text,boolean), public.store_record_cod(uuid,uuid,text),
  public.store_record_refund(uuid,uuid,uuid,bigint,text,text,text,text), public.store_issue_invoice(uuid) to service_role;


create table public.order_admin_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  actor_id uuid references auth.users(id) on delete set null,
  note text not null,
  created_at timestamptz not null default now()
);
create index order_admin_notes_order on public.order_admin_notes(order_id,created_at desc);
alter table public.order_admin_notes enable row level security;
revoke all on public.order_admin_notes from public,anon,authenticated;
grant select on public.order_admin_notes to service_role;
grant select on public.integration_attempts to service_role;

create function public.store_save_business(p_actor uuid,p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.site_settings(setting_key,setting_value) values('business',p_value)
  on conflict(setting_key) do update set setting_value=excluded.setting_value;
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'save_business','business');
end $$;

create function public.store_order_admin_note(p_actor uuid,p_order uuid,p_note text,p_adopt boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into strict o from public.orders where id=p_order for update;
  if p_adopt then
    if o.fulfillment_status<>'legacy_review' or o.order_status not in ('confirmed','processing') or
      (o.payment_method<>'cod' and o.payment_status<>'paid') then
      raise exception 'This legacy order is ineligible for handover' using errcode='P0001';
    end if;
    update public.orders set fulfillment_status='awaiting_submission' where id=p_order;
    insert into public.order_status_history(order_id,actor_id,status) values(p_order,p_actor,'legacy_handover');
  end if;
  insert into public.order_admin_notes(order_id,actor_id,note) values(p_order,p_actor,p_note);
  insert into public.admin_audit(actor_id,action,target)
  values(p_actor,case when p_adopt then 'adopt_legacy_order' else 'add_order_note' end,p_order::text);
end $$;
revoke execute on function public.store_save_business(uuid,jsonb),public.store_order_admin_note(uuid,uuid,text,boolean)
  from public,anon,authenticated;
grant execute on function public.store_save_business(uuid,jsonb),public.store_order_admin_note(uuid,uuid,text,boolean) to service_role;
