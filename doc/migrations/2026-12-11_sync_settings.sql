-- Per-store sync settings. A store with no row uses the default (2048).
-- Applied to the dev Supabase project on 2026-12-11 (migration name: sync_settings_max_variants).
create table public.sync_settings (
  tenant_id uuid primary key references public.tenants(id),
  max_variants_per_product integer not null default 2048
    check (max_variants_per_product between 100 and 2048),
  updated_at timestamptz not null default now()
);
alter table public.sync_settings enable row level security;
create policy "Service role bypass" on public.sync_settings
  for all to service_role using (true);
