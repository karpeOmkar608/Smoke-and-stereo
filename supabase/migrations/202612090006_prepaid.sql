alter table public.orders drop constraint orders_fulfillment_status_check;
alter table public.orders add constraint orders_fulfillment_status_check
  check (fulfillment_status in ('legacy_review','awaiting_payment','awaiting_submission','submitted','partially_shipped','shipped','delivered','cancelled'));
alter table public.orders add column payment_hold_expires_at timestamptz;
create index orders_pending_payment_expiry on public.orders(payment_hold_expires_at) where order_status='pending_payment';

create table public.inventory_reservations (
  order_id uuid not null references public.orders(id),
  variant_id uuid not null references public.product_variants(id),
  quantity integer not null check (quantity between 1 and 10),
  expires_at timestamptz not null,
  state text not null default 'held' check (state in ('held','committed','released')),
  primary key (order_id,variant_id)
);
create index reservations_variant on public.inventory_reservations(variant_id) where state='held';
create table public.payment_links (
  order_id uuid primary key references public.orders(id),
  provider_link_id text unique,
  provider text not null,
  created_at timestamptz not null default now()
);
create table public.payment_events (
  provider text not null,
  event_id text not null,
  order_id uuid not null references public.orders(id),
  result text not null,
  created_at timestamptz not null default now(),
  primary key (provider,event_id)
);
alter table public.inventory_reservations enable row level security;
alter table public.payment_links enable row level security;
alter table public.payment_events enable row level security;
revoke all on public.inventory_reservations,public.payment_links,public.payment_events from public,anon,authenticated;
grant select on public.inventory_reservations,public.payment_links,public.payment_events to service_role;

create function public.store_prepare_payment_link(p_order uuid,p_provider text,p_create boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; link public.payment_links;
begin
  select * into strict o from public.orders where id=p_order for update;
  if o.order_status<>'pending_payment' or o.payment_method<>'online' or o.payment_hold_expires_at is null then
    raise exception 'Order is no longer awaiting online payment' using errcode='P0001';
  end if;
  select * into link from public.payment_links where order_id=p_order;
  if link.provider is not null and link.provider<>p_provider then raise exception 'Payment provider changed'; end if;
  if not found and p_create and o.payment_hold_expires_at > now()+interval '16 minutes' then
    insert into public.payment_links(order_id,provider) values(p_order,p_provider) returning * into link;
  end if;
  return jsonb_build_object('orderNumber',o.order_number,'total',o.total_amount,'expires',o.payment_hold_expires_at,
    'linkId',link.provider_link_id,'started',link.order_id is not null);
end $$;

create function public.store_apply_payment_link(
  p_order uuid,p_provider text,p_link text,p_event text,p_status text,p_currency text,p_amount bigint,p_paid bigint,p_payment text,p_method text
) returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders; link public.payment_links; r record; balance integer;
begin
  select * into strict o from public.orders where id=p_order for update;
  if o.payment_method<>'online' or o.payment_hold_expires_at is null or p_currency<>'INR' or p_amount<>o.total_amount then
    raise exception 'Payment amount or currency could not be verified' using errcode='P0001';
  end if;
  select * into link from public.payment_links where order_id=p_order;
  if p_link is not null then
    if link.order_id is null or link.provider<>p_provider or
      (link.provider_link_id is not null and link.provider_link_id<>p_link) then
      raise exception 'Payment link is not associated with the order' using errcode='P0001';
    end if;
    update public.payment_links set provider_link_id=p_link where order_id=p_order;
  elsif p_status<>'expired' or o.payment_hold_expires_at+interval '10 minutes'>now() or link.provider_link_id is not null then
    raise exception 'Unverified payment link expiry' using errcode='P0001';
  end if;

  insert into public.payment_events(provider,event_id,order_id,result) values(p_provider,p_event,p_order,p_status)
  on conflict do nothing;
  if not found then return 'replayed'; end if;
  if p_status='paid' then
    if nullif(p_payment,'') is null or p_paid<>o.total_amount then
      raise exception 'Captured payment is incomplete' using errcode='P0001';
    end if;
    if o.order_status<>'pending_payment' then
      if exists(select 1 from public.payment_transactions where order_id=p_order and provider_transaction_id=p_payment)
        then return 'already_paid'; end if;
      update public.payment_events set result='reconciliation_required' where provider=p_provider and event_id=p_event;
      insert into public.admin_audit(action,target,details)
      values('payment_reconciliation_required',p_order::text,jsonb_build_object('payment',p_payment,'amount',p_paid));
      return 'reconciliation_required';
    end if;
    insert into public.payment_transactions(order_id,provider,provider_transaction_id,amount,status,payment_response)
    values(p_order,p_provider,p_payment,p_paid,'paid',jsonb_build_object('method',p_method,'linkId',p_link));
    update public.inventory_reservations set state='committed' where order_id=p_order and state='held';
    update public.orders set payment_status='paid',order_status='confirmed',fulfillment_status='awaiting_submission' where id=p_order;
    insert into public.order_status_history(order_id,status) values(p_order,'payment_confirmed');
    return 'paid';
  elsif p_status in ('expired','cancelled') and o.order_status='pending_payment' then
    if p_paid<>0 then raise exception 'Cannot release stock for a payable balance'; end if;
    for r in select variant_id,quantity from public.inventory_reservations where order_id=p_order and state='held' order by variant_id
    loop
      update public.product_variants set stock=stock+r.quantity where id=r.variant_id returning stock into strict balance;
      insert into public.inventory_movements(variant_id,order_id,delta,balance,reason)
      values(r.variant_id,p_order,r.quantity,balance,'Online payment hold released');
    end loop;
    update public.inventory_reservations set state='released' where order_id=p_order and state='held';
    update public.orders set payment_status='failed',order_status='cancelled',fulfillment_status='cancelled' where id=p_order;
    insert into public.order_status_history(order_id,status) values(p_order,'payment_expired');
    return 'released';
  end if;
  return 'pending';
end $$;

revoke execute on function public.store_prepare_payment_link(uuid,text,boolean),
  public.store_apply_payment_link(uuid,text,text,text,text,text,bigint,bigint,text,text) from public,anon,authenticated;
grant execute on function public.store_prepare_payment_link(uuid,text,boolean),
  public.store_apply_payment_link(uuid,text,text,text,text,text,bigint,bigint,text,text) to service_role;

