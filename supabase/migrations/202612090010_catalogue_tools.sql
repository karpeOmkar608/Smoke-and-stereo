create function public.store_apply_csv(p_actor uuid,p_dataset text,p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare row_data jsonb; row_variant jsonb; saved uuid; v public.product_variants; processed integer := 0;
begin
  if jsonb_array_length(p_rows) not between 1 and 250 then raise exception 'Select 1 to 250 rows' using errcode='P0001'; end if;
  if p_dataset='products' then
    for row_data in select * from jsonb_array_elements(p_rows) loop
      saved := public.store_product(p_actor,null,row_data->'product','{}'::uuid[]);
      for row_variant in select * from jsonb_array_elements(row_data->'variants') loop
        perform public.store_variant(p_actor,null,row_variant||jsonb_build_object('product_id',saved),'Initial stock imported');
        processed := processed+1;
      end loop;
    end loop;
  elsif p_dataset='inventory' then
    for row_data in select r from jsonb_array_elements(p_rows) r
      join public.product_variants found on found.sku=r->>'sku' order by found.id
    loop
      select * into strict v from public.product_variants where sku=row_data->>'sku' for update;
      if v.inventory_mode<>'stock' or v.stock<>(row_data->>'expected_stock')::integer then
        raise exception 'Stock or inventory mode changed for %',v.sku using errcode='P0001';
      end if;
      perform public.store_variant(p_actor,v.id,to_jsonb(v)||jsonb_build_object('stock',(row_data->>'stock')::integer,
        'expected_stock',v.stock),row_data->>'reason');
      processed := processed+1;
    end loop;
    if processed<>jsonb_array_length(p_rows) then raise exception 'Unknown inventory SKU' using errcode='P0001'; end if;
  else
    raise exception 'Invalid import dataset';
  end if;
  return processed;
end $$;

create function public.store_generate_variants(p_actor uuid,p_product uuid,p_options jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare parent public.products; option jsonb; generated text; affected integer; count_created integer := 0;
begin
  select * into strict parent from public.products where id=p_product for update;
  for option in select * from jsonb_array_elements(p_options) loop
    generated := parent.sku||'-'||upper(regexp_replace(option->>'size','[^A-Za-z0-9]+','-','g'))||
      case when option->>'colour'='' then '' else '-'||upper(regexp_replace(option->>'colour','[^A-Za-z0-9]+','-','g')) end;
    if length(generated)>100 then raise exception 'Generated SKU is too long' using errcode='P0001'; end if;
    insert into public.product_variants(product_id,sku,size,colour,available)
    values(p_product,generated,option->>'size',option->>'colour',false)
    on conflict (product_id,size,colour) do nothing;
    get diagnostics affected = row_count;
    count_created := count_created+affected;
  end loop;
  insert into public.admin_audit(actor_id,action,target,details)
  values(p_actor,'generate_variants',p_product::text,jsonb_build_object('created',count_created));
  return count_created;
end $$;

create function public.store_bulk_products(p_actor uuid,p_ids uuid[],p_status text,p_price bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare changed uuid;
begin
  if cardinality(p_ids) not between 1 and 100 or (p_status is null and p_price is null) then
    raise exception 'Select products and an action' using errcode='P0001';
  end if;
  for changed in select id from public.products where id=any(p_ids) order by id for update loop
    if p_status='active' and not exists(select 1 from public.product_variants where product_id=changed) then
      raise exception 'Add variants before publishing all selected products' using errcode='P0001';
    end if;
    update public.products set status=coalesce(p_status,status),price_paise=coalesce(p_price,price_paise)
    where id=changed;
    insert into public.admin_audit(actor_id,action,target,details)
    values(p_actor,'bulk_product_update',changed::text,jsonb_build_object('status',p_status,'price',p_price));
  end loop;
end $$;
revoke execute on function public.store_apply_csv(uuid,text,jsonb),public.store_generate_variants(uuid,uuid,jsonb),
  public.store_bulk_products(uuid,uuid[],text,bigint) from public,anon,authenticated;
grant execute on function public.store_apply_csv(uuid,text,jsonb),public.store_generate_variants(uuid,uuid,jsonb),
  public.store_bulk_products(uuid,uuid[],text,bigint) to service_role;


create function public.store_duplicate_product(p_actor uuid,p_id uuid,p_sku text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare current_product public.products; copied uuid; variant public.product_variants;
begin
  select * into strict current_product from public.products where id=p_id;
  copied := public.store_product(p_actor,null,to_jsonb(current_product)||jsonb_build_object(
    'sku',p_sku,'slug',null,'name',left(current_product.name,150)||' (copy)','status','draft','featured',false
  ),array(select cp.collection_id from public.collection_products cp where cp.product_id=p_id));
  for variant in select * from public.product_variants where product_id=p_id order by sku loop
    perform public.store_variant(p_actor,null,to_jsonb(variant)||jsonb_build_object(
      'sku',p_sku||'-'||left(replace(variant.id::text,'-',''),10),'product_id',copied,'stock',0,'available',false
    ),'Duplicated product');
  end loop;
  return copied;
end $$;

create function public.store_delete_unused_product(p_actor uuid,p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare current_product public.products;
begin
  select * into strict current_product from public.products where id=p_id for update;
  if current_product.status<>'draft' or exists(select 1 from public.product_slug_history where product_id=p_id)
    or exists(select 1 from public.product_variants where product_id=p_id) then
    raise exception 'Archive products with a publication history or variants. Only unused drafts without variants can be deleted.' using errcode='P0001';
  end if;
  delete from public.products where id=p_id;
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'delete_unused_product',p_id::text);
end $$;
revoke execute on function public.store_duplicate_product(uuid,uuid,text),public.store_delete_unused_product(uuid,uuid)
  from public,anon,authenticated;
grant execute on function public.store_duplicate_product(uuid,uuid,text),public.store_delete_unused_product(uuid,uuid) to service_role;

create function public.store_save_size_guide(p_actor uuid,p_id uuid,p_name text,p_content text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  if p_id is null then
    insert into public.size_guides(name,content) values(p_name,p_content) returning id into strict saved;
  else
    update public.size_guides set name=p_name,content=p_content where id=p_id returning id into strict saved;
  end if;
  insert into public.admin_audit(actor_id,action,target) values(p_actor,'save_size_guide',saved::text);
  return saved;
end $$;
revoke execute on function public.store_save_size_guide(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.store_save_size_guide(uuid,uuid,text,text) to service_role;
