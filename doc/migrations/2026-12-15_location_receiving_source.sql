-- Receiving Source per location: who updates Shopify's available quantity for stock received at this location.
-- 'stock_buddy' (default): Stock Buddy updates Shopify. 'external': a warehouse / 3PL does; Stock Buddy leaves Shopify alone.
-- Applied to the dev Supabase project on 2026-12-15 (migration name: location_settings_receiving_source).
alter table public.location_settings
  add column receiving_source text not null default 'stock_buddy'
    check (receiving_source in ('stock_buddy', 'external'));
