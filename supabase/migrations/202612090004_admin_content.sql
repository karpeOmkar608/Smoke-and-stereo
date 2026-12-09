create table public.website_section_versions (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  content jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.website_section_versions enable row level security;
revoke all on public.website_section_versions from public, anon, authenticated;
grant select on public.website_section_versions to service_role;

create function public.store_publish_content(p_actor uuid,p_content jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(493818);
  if not exists(select 1 from public.website_section_versions) then
    insert into public.website_section_versions(content,created_at)
    select setting_value,updated_at from public.site_settings where setting_key='content';
  end if;
  insert into public.site_settings(setting_key,setting_value) values('content',p_content)
  on conflict(setting_key) do update set setting_value=excluded.setting_value;
  insert into public.website_section_versions(actor_id,content) values(p_actor,p_content);
  delete from public.site_settings where setting_key='content_draft';
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'publish_content','content');
end $$;

create function public.store_taxonomy(p_actor uuid,p_table text,p_id uuid,p_value jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare saved uuid; slug text := p_value->>'slug'; name text := p_value->>'name';
begin
  if p_table not in ('categories','collections') then raise exception 'Invalid catalogue table'; end if;
  perform pg_advisory_xact_lock(393430);
  if p_id is null then
    execute format('insert into public.%I(slug,name,description,image_url,visible)
      values ($1,$2,$3,$4,$5) returning id',p_table)
    into strict saved using slug,name,p_value->>'description',p_value->>'image_url',(p_value->>'visible')::boolean;
  else
    execute format('update public.%I set slug=$1,name=$2,description=$3,image_url=$4,visible=$5
      where id=$6 returning id',p_table)
    into strict saved using slug,name,p_value->>'description',p_value->>'image_url',(p_value->>'visible')::boolean,p_id;
  end if;
  execute format('update public.%I set display_order=$1,seo_title=$2,seo_description=$3 where id=$4',p_table)
  using coalesce((p_value->>'display_order')::integer,0),coalesce(p_value->>'seo_title',''),coalesce(p_value->>'seo_description',''),saved;
  if p_table='collections' then
    update public.collections set campaign_url=coalesce(p_value->>'campaign_url',''),drop_number=coalesce(p_value->>'drop_number',''),
      featured=coalesce((p_value->>'featured')::boolean,false),launch_at=(p_value->>'launch_at')::timestamptz,end_at=(p_value->>'end_at')::timestamptz
    where id=saved;
  elsif nullif(p_value->>'parent_id','') is not null then
    if exists (
      with recursive ancestors as (
        select id,parent_id from public.categories where id=(p_value->>'parent_id')::uuid
        union
        select c.id,c.parent_id from public.categories c join ancestors a on c.id=a.parent_id
      ) select 1 from ancestors where id=saved
    ) then raise exception 'Category hierarchy cannot contain a cycle' using errcode='P0001'; end if;
    update public.categories set parent_id=(p_value->>'parent_id')::uuid where id=saved;
  else
    update public.categories set parent_id=null where id=saved;
  end if;
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'save_'||p_table,saved::text);
  return saved;
end $$;

create function public.store_save_settings(p_actor uuid,p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.site_settings(setting_key,setting_value) values('commerce',p_value)
  on conflict(setting_key) do update set setting_value=excluded.setting_value;
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'save_settings','commerce');
end $$;

create function public.store_save_coupon(p_actor uuid,p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.coupons(code,kind,value,min_subtotal_paise,active,usage_limit,starts_at,ends_at,per_customer_limit,first_order_only,max_discount_paise,product_id,collection_id)
  select code,kind,value,min_subtotal_paise,active,usage_limit,starts_at,ends_at,per_customer_limit,coalesce(first_order_only,false),max_discount_paise,product_id,collection_id from jsonb_populate_record(null::public.coupons,p_value)
  on conflict(code) do update set kind=excluded.kind,value=excluded.value,
    min_subtotal_paise=excluded.min_subtotal_paise,active=excluded.active,usage_limit=excluded.usage_limit,
    starts_at=excluded.starts_at,ends_at=excluded.ends_at,per_customer_limit=excluded.per_customer_limit,
    first_order_only=excluded.first_order_only,max_discount_paise=excluded.max_discount_paise,
    product_id=excluded.product_id,collection_id=excluded.collection_id;
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'save_coupon',p_value->>'code');
end $$;

create function public.store_admin_access(p_actor uuid,p_user uuid,p_value jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(823417);
  if not exists(select 1 from public.admin_users where user_id=p_actor and active and role='super_admin') then
    raise exception 'Super admin access required' using errcode='P0001';
  end if;
  if p_actor=p_user and (p_value->>'role' <> 'super_admin' or not (p_value->>'active')::boolean) then
    raise exception 'Use another super admin account to change your own access' using errcode='P0001';
  end if;
  insert into public.admin_users(user_id,role,active)
  values(p_user,p_value->>'role',(p_value->>'active')::boolean)
  on conflict(user_id) do update set role=excluded.role,active=excluded.active;
  insert into public.admin_audit(actor_id,action,target,details)
  values(p_actor,'save_admin_access',p_user::text,p_value);
end $$;

revoke execute on function public.store_publish_content(uuid,jsonb), public.store_taxonomy(uuid,text,uuid,jsonb),
  public.store_save_settings(uuid,jsonb), public.store_save_coupon(uuid,jsonb), public.store_admin_access(uuid,uuid,jsonb)
  from public, anon, authenticated;
grant execute on function public.store_publish_content(uuid,jsonb), public.store_taxonomy(uuid,text,uuid,jsonb),
  public.store_save_settings(uuid,jsonb), public.store_save_coupon(uuid,jsonb), public.store_admin_access(uuid,uuid,jsonb)
  to service_role;


create function public.store_save_content_draft(p_actor uuid,p_content jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(493818);
  insert into public.site_settings(setting_key,setting_value) values('content_draft',p_content)
  on conflict(setting_key) do update set setting_value=excluded.setting_value;
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'save_content_draft','content');
end $$;
revoke execute on function public.store_save_content_draft(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.store_save_content_draft(uuid,jsonb) to service_role;
