-- Applied to dev Supabase as "tenant_isolation_keys" on 2026-12-15.
alter table public.settings drop constraint settings_pkey;
alter table public.settings add primary key (tenant_id, key);
drop policy if exists tenant_isolation_insert on public.settings;
drop policy if exists tenant_isolation_update on public.settings;

alter table public.products drop constraint products_shopify_product_id_key;
alter table public.products add constraint products_tenant_shopify_product_id_key unique (tenant_id, shopify_product_id);
alter table public.variants drop constraint variants_shopify_variant_id_key;
alter table public.variants add constraint variants_tenant_shopify_variant_id_key unique (tenant_id, shopify_variant_id);
alter table public.inventory_items drop constraint inventory_items_shopify_inventory_item_id_key;
alter table public.inventory_items add constraint inventory_items_tenant_shopify_inventory_item_id_key unique (tenant_id, shopify_inventory_item_id);
alter table public.locations drop constraint locations_shopify_location_id_key;
alter table public.locations add constraint locations_tenant_shopify_location_id_key unique (tenant_id, shopify_location_id);
