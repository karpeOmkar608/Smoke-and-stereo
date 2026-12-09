-- Retain the original orders, attempts and merchandising records.
create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin','store_manager','order_manager','content_manager')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
-- Preserve trusted legacy administrator access without trusting user_metadata.
insert into public.admin_users(user_id, role)
select id, 'super_admin' from auth.users where raw_app_meta_data->>'role' = 'admin'
on conflict do nothing;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text not null default '',
  image_url text not null default '',
  visible boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.collections (like public.categories including all);
alter table public.categories add column parent_id uuid references public.categories(id),
  add column display_order integer not null default 0, add column seo_title text not null default '',
  add column seo_description text not null default '';
alter table public.collections add column display_order integer not null default 0,
  add column seo_title text not null default '', add column seo_description text not null default '',
  add column campaign_url text not null default '', add column drop_number text not null default '',
  add column featured boolean not null default false, add column launch_at timestamptz, add column end_at timestamptz,
  add constraint collection_release_dates check(end_at is null or launch_at is null or end_at>launch_at);
create table public.size_guides (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.size_guides enable row level security;
revoke all on public.size_guides from public,anon,authenticated;
grant select on public.size_guides to service_role;
create trigger touch_size_guides before update on public.size_guides for each row execute function public.touch_updated_at();
create table public.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  name text not null,
  status text not null default 'draft' check (status in ('draft','active','archived')),
  description text not null default '',
  category_id uuid references public.categories(id) on delete set null,
  images jsonb not null default '[]' check (jsonb_typeof(images) = 'array'),
  featured boolean not null default false,
  fabric text not null default '',
  fit text not null default '',
  size_guide text not null default '',
  size_guide_id uuid references public.size_guides(id) on delete set null,
  price_paise bigint not null check (price_paise between 0 and 100000000),
  cost_paise bigint not null default 0 check (cost_paise between 0 and 100000000),
  slug text unique check(slug is null or slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  compare_at_paise bigint check(compare_at_paise is null or compare_at_paise >= price_paise),
  packaging_paise bigint not null default 0 check(packaging_paise between 0 and 100000000),
  estimated_fulfillment_paise bigint not null default 0 check(estimated_fulfillment_paise between 0 and 100000000),
  tax_bps integer check(tax_bps between 0 and 10000),
  hsn text,
  attributes jsonb not null default '{}' check(jsonb_typeof(attributes)='object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.product_slug_history (
  slug text primary key,
  product_id uuid not null references public.products(id)
);
create index slug_history_product on public.product_slug_history(product_id);
alter table public.product_slug_history enable row level security;
revoke all on public.product_slug_history from public,anon,authenticated;
grant select on public.product_slug_history to service_role;
create table public.collection_products (
  collection_id uuid not null references public.collections(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  primary key (product_id, collection_id)
);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  sku text not null unique,
  size text not null,
  colour text not null default '',
  colour_hex text not null default '' check (colour_hex = '' or colour_hex ~ '^#[0-9a-fA-F]{6}$'),
  price_paise bigint check (price_paise between 0 and 100000000),
  cost_paise bigint check (cost_paise between 0 and 100000000),
  stock integer not null default 0 check (stock >= 0),
  inventory_mode text not null default 'stock' check (inventory_mode in ('stock','made_to_order')),
  available boolean not null default true,
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  order_limit integer check (order_limit between 1 and 10),
  dispatch_days integer check (dispatch_days between 0 and 365),
  image_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(product_id, size, colour)
);
create index products_status_created on public.products(status, created_at desc, id);
create index collection_products_collection on public.collection_products(collection_id);
create index variants_product on public.product_variants(product_id);

-- Materialize legacy merchandising as drafts on explicit product import.
-- The prior adapter deliberately failed before mapping and stored no product catalogue.
-- Only the known presentation overrides can be carried forward.
create function public.apply_legacy_merchandising() returns trigger
language plpgsql set search_path = '' as $$
declare legacy public.product_merchandising;
begin
  select * into legacy from public.product_merchandising where external_sku = new.sku;
  if found then
    new.featured := new.featured or legacy.featured;
    if new.description = '' then new.description := coalesce(legacy.editorial_description, ''); end if;
    if new.size_guide = '' then new.size_guide := coalesce(legacy.size_guide, ''); end if;
    if legacy.hidden then new.status := 'draft'; end if;
  end if;
  return new;
end $$;
create trigger apply_legacy_merchandising before insert on public.products
for each row execute function public.apply_legacy_merchandising();
create trigger touch_products before update on public.products for each row execute function public.touch_updated_at();
create trigger touch_variants before update on public.product_variants for each row execute function public.touch_updated_at();

create table public.inventory_movements (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants(id),
  order_id uuid references public.orders(id),
  actor_id uuid references auth.users(id) on delete set null,
  delta integer not null check (delta <> 0),
  balance integer not null check (balance >= 0),
  reason text not null,
  created_at timestamptz not null default now()
);
create index inventory_movements_variant on public.inventory_movements(variant_id, id desc);

alter table public.orders drop constraint orders_order_number_check;
alter table public.orders add constraint orders_order_number_check
  check (order_number ~ '^(W-[0-9]+|SS-[0-9]{4}-[0-9]{6,})$');
-- Preserve the old order number sequence and every previously issued number.
create function public.next_store_order_number() returns text language sql set search_path = '' as $$
  select 'SS-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' ||
    lpad(n, greatest(6, length(n)), '0')
  from (select nextval('public.website_order_number')::text n) as number
$$;
alter table public.orders alter column order_number set default public.next_store_order_number();
alter table public.orders
  add column fulfillment_status text not null default 'legacy_review'
    check (fulfillment_status in ('legacy_review','awaiting_submission','submitted','partially_shipped','shipped','delivered','cancelled')),
  add column address_line_2 text not null default '',
  add column landmark text not null default '',
  add column billing_address jsonb,
  add column tax_amount bigint not null default 0 check (tax_amount >= 0),
  add column estimated_payment_fee bigint check (estimated_payment_fee >= 0);
alter table public.orders drop constraint orders_check;
alter table public.orders add constraint orders_total_check
  check (total_amount = subtotal + shipping_amount + tax_amount - discount_amount);
alter table public.order_items
  add column variant_id uuid references public.product_variants(id),
  add column cost_price_snapshot bigint check (cost_price_snapshot >= 0),
  add column estimated_cost_snapshot bigint check(estimated_cost_snapshot >= 0),
  add column hsn_snapshot text,
  add column size_snapshot text,
  add column colour_snapshot text,
  add column inventory_mode_snapshot text check (inventory_mode_snapshot in ('stock','made_to_order'));

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id),
  actor_id uuid references auth.users(id) on delete set null,
  status text not null,
  reason text,
  created_at timestamptz not null default now()
);
create index order_history_order on public.order_status_history(order_id, id desc);
create index orders_created on public.orders(created_at desc, id);
create index orders_fulfillment on public.orders(fulfillment_status, created_at desc);

-- Supplier submission is recorded manually. Tracking is entered per fulfillment.
create table public.fulfillments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  supplier_name text not null,
  supplier_reference text not null,
  supplier_payment_status text not null default 'unpaid' check(supplier_payment_status in ('unpaid','paid','partially_paid')),
  status text not null default 'submitted' check (status in ('submitted','accepted','in_production','ready','shipped','delivered','on_hold','failed','cancelled')),
  courier text,
  tracking_number text,
  tracking_url text,
  supplier_cost_paise bigint check (supplier_cost_paise between 0 and 100000000),
  supplier_shipping_paise bigint check (supplier_shipping_paise between 0 and 100000000),
  notes text,
  estimated_dispatch date,
  dispatched_at timestamptz,
  estimated_delivery date,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index fulfillment_supplier_reference on public.fulfillments(lower(supplier_name), lower(supplier_reference));
create index fulfillments_order on public.fulfillments(order_id, created_at);
create trigger touch_fulfillments before update on public.fulfillments for each row execute function public.touch_updated_at();
create table public.fulfillment_items (
  fulfillment_id uuid not null references public.fulfillments(id),
  order_item_id uuid not null references public.order_items(id),
  quantity integer not null check (quantity between 1 and 10),
  supplier_product_reference text,
  primary key (fulfillment_id, order_item_id)
);
create index fulfillment_items_item on public.fulfillment_items(order_item_id);

alter table public.admin_users enable row level security;
alter table public.categories enable row level security;
alter table public.collections enable row level security;
alter table public.products enable row level security;
alter table public.collection_products enable row level security;
alter table public.product_variants enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.order_status_history enable row level security;
alter table public.fulfillments enable row level security;
alter table public.fulfillment_items enable row level security;
revoke all on public.admin_users, public.categories, public.collections, public.products,
  public.collection_products, public.product_variants, public.inventory_movements,
  public.order_status_history, public.fulfillments, public.fulfillment_items from anon, authenticated;
grant select, insert, update, delete on public.admin_users, public.categories, public.collections,
  public.products, public.collection_products, public.product_variants, public.inventory_movements,
  public.order_status_history, public.fulfillments, public.fulfillment_items to service_role;
grant select, insert, update, delete on public.orders, public.order_items, public.site_settings,
  public.admin_audit, public.newsletter_subscribers, public.product_merchandising,
  public.profiles, public.payment_transactions to service_role;
grant usage on sequence public.website_order_number, public.inventory_movements_id_seq,
  public.order_status_history_id_seq to service_role;
revoke execute on function public.next_store_order_number() from public, anon, authenticated;
grant execute on function public.next_store_order_number() to service_role;
revoke execute on function public.create_checkout_order(uuid,text,uuid,jsonb,bigint,bigint,text,jsonb) from service_role;
revoke select on public.orders, public.order_items from authenticated;
grant select (id,user_id,order_number,total_amount,order_status,fulfillment_status,payment_status,created_at)
  on public.orders to authenticated;
grant select (id,order_id,external_sku,product_name_snapshot,product_image_snapshot,selected_variant,quantity,unit_price,total_price,size_snapshot,colour_snapshot)
  on public.order_items to authenticated;

-- Exclusive products are released by a visible, live collection.
create function public.store_product_released(p_product uuid,p_attributes jsonb) returns boolean
language sql stable set search_path = '' as $$
  select not coalesce((p_attributes->>'dropExclusive')::boolean,false) or exists(
    select 1 from public.collection_products cp join public.collections c on c.id=cp.collection_id
    where cp.product_id=p_product and c.visible and c.drop_number<>'' and c.launch_at<=now() and
      (c.end_at is null or c.end_at>now())
  )
$$;
revoke execute on function public.store_product_released(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.store_product_released(uuid,jsonb) to service_role;

-- Public read model. Explicit columns keep internal prices and costs private.
create function public.published_catalogue(p_offset integer default 0) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb)
  from (
    select p.sku, p.slug, p.name, p.description, p.images, p.featured, p.fabric, p.fit, coalesce(nullif(p.size_guide,''),g.content,'') size_guide, p.attributes,
      p.compare_at_paise,
      array(select h.slug from public.product_slug_history h where h.product_id=p.id and h.slug is distinct from p.slug order by h.slug) aliases,
      p.created_at, c.name category,
      array(select c2.name from public.collection_products cp join public.collections c2 on c2.id = cp.collection_id
        where cp.product_id = p.id and c2.visible order by c2.name) collections,
      coalesce((select jsonb_agg(jsonb_build_object(
          'sku', v.sku, 'label', concat_ws(' / ', v.size, nullif(v.colour, '')),
          'size', v.size, 'colour', v.colour, 'colourHex', v.colour_hex,
          'price', coalesce(v.price_paise, p.price_paise),
          'available', v.available and (v.inventory_mode = 'made_to_order' or v.stock > 0),
          'stock', case when v.inventory_mode = 'stock' then v.stock end,
          'orderLimit', v.order_limit, 'dispatchDays', v.dispatch_days, 'imageUrl', nullif(v.image_url,'')) order by v.created_at, v.sku)
        from public.product_variants v where v.product_id = p.id), '[]'::jsonb) variants
    from public.products p left join public.categories c on c.id = p.category_id and c.visible
    left join public.size_guides g on g.id=p.size_guide_id
    where p.status = 'active' and public.store_product_released(p.id,p.attributes) and exists(select 1 from public.product_variants v where v.product_id=p.id)
    order by p.created_at desc, p.id
    limit 100 offset greatest(p_offset, 0)
  ) p
$$;
revoke execute on function public.published_catalogue(integer) from public;
grant execute on function public.published_catalogue(integer) to service_role;

-- Browser uploads are denied. The catalogue/content authorizes publication via the server.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('catalogue-media','catalogue-media',true,3145728,array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

