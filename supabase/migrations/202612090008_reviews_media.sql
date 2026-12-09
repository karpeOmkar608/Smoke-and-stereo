create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  object_path text not null unique,
  url text not null unique,
  filename text not null,
  alt text not null default '',
  bytes integer not null check (bytes between 1 and 3145728),
  width integer not null check(width>0),
  height integer not null check(height>0),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index media_assets_date on public.media_assets(created_at desc,id);
alter table public.media_assets enable row level security;
revoke all on public.media_assets from public,anon,authenticated;
grant select on public.media_assets to service_role;

create function public.store_register_media(p_actor uuid,p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  insert into public.media_assets(object_path,url,filename,bytes,width,height,actor_id)
  values(p_data->>'path',p_data->>'url',p_data->>'filename',(p_data->>'bytes')::integer,
    (p_data->>'width')::integer,(p_data->>'height')::integer,p_actor)
  returning id into saved;
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'upload_media',saved::text);
  return saved;
end $$;

create table public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  user_id uuid references auth.users(id) on delete set null,
  rating smallint not null check(rating between 1 and 5),
  title text not null,
  body text not null,
  status text not null default 'pending' check(status in ('pending','approved','rejected','reported')),
  created_at timestamptz not null default now(),
  unique(product_id,user_id)
);
create index approved_product_reviews on public.product_reviews(product_id,created_at desc) where status='approved';
create index review_moderation on public.product_reviews(status,created_at desc,id);
alter table public.product_reviews enable row level security;
revoke all on public.product_reviews from public,anon,authenticated;
grant select on public.product_reviews to service_role;

create function public.store_submit_review(p_user uuid,p_sku text,p_rating smallint,p_title text,p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare product uuid; review uuid;
begin
  select id into product from public.products where sku=p_sku and status='active';
  if not found or not exists(
    select 1 from public.order_items i join public.product_variants v on v.id=i.variant_id
    join public.orders o on o.id=i.order_id
    where v.product_id=product and o.user_id=p_user and o.fulfillment_status='delivered'
      and o.order_status in ('delivered','return_requested','returned')
  ) then raise exception 'A delivered purchase on this account is required' using errcode='P0001'; end if;
  insert into public.product_reviews(product_id,user_id,rating,title,body)
  values(product,p_user,p_rating,p_title,p_body) returning id into review;
  return review;
end $$;

create function public.store_moderate_review(p_actor uuid,p_id uuid,p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('approved','rejected') then raise exception 'Invalid review status'; end if;
  update public.product_reviews set status=p_status where id=p_id;
  if not found then raise exception 'Review was not found' using errcode='P0001'; end if;
  insert into public.admin_audit(actor_id,action,target,details)
  values(p_actor,'moderate_review',p_id::text,jsonb_build_object('status',p_status));
end $$;

create function public.store_product_reviews(p_sku text) returns jsonb
language sql security definer stable set search_path = '' as $$
  with product as (select id from public.products where sku=p_sku and status='active')
  select jsonb_build_object(
    'count',(select count(*) from public.product_reviews where product_id=(select id from product) and status='approved'),
    'average',(select round(avg(rating),1) from public.product_reviews where product_id=(select id from product) and status='approved'),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (
      select id,rating,title,body,created_at from public.product_reviews
      where product_id=(select id from product) and status='approved' order by created_at desc,id limit 20
    ) r),'[]'::jsonb))
$$;
create table public.product_review_reports (
  review_id uuid not null references public.product_reviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(review_id,user_id)
);
alter table public.product_review_reports enable row level security;
revoke all on public.product_review_reports from public,anon,authenticated;
grant select on public.product_review_reports to service_role;

create function public.store_report_review(p_id uuid,p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.product_reviews where id=p_id and status='approved') then
    raise exception 'Review not available' using errcode='P0001';
  end if;
  insert into public.product_review_reports(review_id,user_id) values(p_id,p_user) on conflict do nothing;
  return true;
end $$;
revoke execute on function public.store_register_media(uuid,jsonb),public.store_submit_review(uuid,text,smallint,text,text),
  public.store_moderate_review(uuid,uuid,text),public.store_product_reviews(text),public.store_report_review(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.store_register_media(uuid,jsonb),public.store_submit_review(uuid,text,smallint,text,text),
  public.store_moderate_review(uuid,uuid,text),public.store_product_reviews(text),public.store_report_review(uuid,uuid)
  to service_role;

