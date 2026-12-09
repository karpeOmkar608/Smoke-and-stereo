create table public.request_limits (
  scope text not null,
  subject text not null,
  window_started timestamptz not null,
  hits integer not null,
  primary key (scope,subject,window_started)
);
create index request_limits_age on public.request_limits(window_started);
alter table public.request_limits enable row level security;
revoke all on public.request_limits from public,anon,authenticated;

create function public.store_allow_request(p_scope text,p_subject text,p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare bucket timestamptz := date_trunc('minute',now()); allowed integer;
begin
  insert into public.request_limits as r(scope,subject,window_started,hits)
  values (p_scope,p_subject,bucket,1)
  on conflict (scope,subject,window_started) do update set hits=r.hits+1 where r.hits<p_limit
  returning hits into allowed;
  return allowed is not null;
end $$;
create function public.store_cleanup_limits() returns void language sql security definer set search_path = '' as $$
  delete from public.request_limits where window_started < now()-interval '1 day'
$$;

alter table public.newsletter_subscribers
  add column consent_at timestamptz,
  add column source text,
  add column unsubscribe_hash text unique;
-- Existing subscribers retain their records. Their consent timestamp is unknown.
create function public.store_subscribe(p_email text,p_source text,p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  insert into public.newsletter_subscribers as subscriber(email,status,consent_at,source,unsubscribe_hash)
  values(p_email,'subscribed',now(),p_source,p_hash)
  on conflict(email) do update set status='subscribed',consent_at=now(),source=excluded.source,
    unsubscribe_hash=excluded.unsubscribe_hash
  where subscriber.status='unsubscribed' or subscriber.consent_at is null
  returning id into saved;
  return saved is not null;
end $$;

create function public.store_unsubscribe(p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.newsletter_subscribers set status='unsubscribed' where unsubscribe_hash=p_hash;
  return found;
end $$;

create function public.store_expire_unstarted_checkout() returns boolean
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders candidate
  where candidate.order_status='pending_payment' and candidate.payment_hold_expires_at<now()-interval '10 minutes'
    and not exists(select 1 from public.payment_links link where link.order_id=candidate.id)
  order by candidate.payment_hold_expires_at limit 1 for update skip locked;
  if not found then return false; end if;
  -- Recheck after acquiring the order lock. Link creation takes the same lock.
  if exists(select 1 from public.payment_links where order_id=o.id) then return false; end if;
  perform public.store_apply_payment_link(o.id,'razorpay',null,'unused:'||o.id,'expired','INR',o.total_amount,0,null,null);
  return true;
end $$;
revoke execute on function public.store_allow_request(text,text,integer),public.store_cleanup_limits(),
  public.store_subscribe(text,text,text),public.store_unsubscribe(text),public.store_expire_unstarted_checkout()
  from public,anon,authenticated;
grant execute on function public.store_allow_request(text,text,integer),public.store_cleanup_limits(),
  public.store_subscribe(text,text,text),public.store_unsubscribe(text),public.store_expire_unstarted_checkout() to service_role;

