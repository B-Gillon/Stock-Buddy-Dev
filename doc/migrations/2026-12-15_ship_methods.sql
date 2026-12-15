-- Ship Methods: the list a store offers (Settings -> Shipping) and which ones each supplier can use (Suppliers -> Shipping).
-- shipments.ship_method stays plain text (the method's name when the shipment was made).
-- Applied to the dev Supabase project on 2026-12-15 (migration name: ship_methods).
create table public.ship_methods (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  name text not null,
  description text,
  tracking_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index ship_methods_tenant_name_key on public.ship_methods (tenant_id, lower(name));
alter table public.ship_methods enable row level security;
create policy "Service role bypass" on public.ship_methods for all to service_role using (true);

create table public.supplier_ship_methods (
  tenant_id uuid not null references public.tenants(id),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  ship_method_id uuid not null references public.ship_methods(id) on delete cascade,
  is_default boolean not null default false,
  primary key (supplier_id, ship_method_id)
);
create unique index supplier_ship_methods_one_default on public.supplier_ship_methods (supplier_id) where is_default;
alter table public.supplier_ship_methods enable row level security;
create policy "Service role bypass" on public.supplier_ship_methods for all to service_role using (true);

-- Ship Method Code (per supplier), used by the "Ship Method Code" column in that supplier's ship file.
-- Applied to the dev Supabase project on 2026-12-15 (migration name: supplier_ship_method_code).
alter table public.supplier_ship_methods add column code text;
create unique index supplier_ship_methods_code_key on public.supplier_ship_methods (supplier_id, lower(code)) where code is not null;
