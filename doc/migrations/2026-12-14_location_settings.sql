-- Per-location putaway settings and notes (Stock Buddy only; never sent to Shopify).
-- A location with no row uses the defaults: putaway_method 'separate', mixed_locations_allowed false, no notes.
-- Applied to the dev Supabase project on 2026-12-14 (migration name: location_settings).
create table public.location_settings (
  tenant_id uuid not null references public.tenants(id),
  location_id uuid not null references public.locations(id) on delete cascade,
  putaway_method text not null default 'separate'
    check (putaway_method in ('during_receiving', 'separate', 'none')),
  mixed_locations_allowed boolean not null default false,
  notes text,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, location_id)
);
alter table public.location_settings enable row level security;
create policy "Service role bypass" on public.location_settings
  for all to service_role using (true);
