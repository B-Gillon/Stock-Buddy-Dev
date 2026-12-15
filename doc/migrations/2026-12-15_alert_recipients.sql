-- Who gets each alert email is now set once per store (Settings -> Emails), not per supplier.
-- supplier_alert_settings is left in place, unused. Existing enabled supplier settings were copied in.
-- Applied to the dev Supabase project on 2026-12-15 (migration name: alert_recipients).
create table public.alert_recipients (
  tenant_id uuid not null references public.tenants(id),
  alert_type text not null,
  enabled boolean not null default false,
  to_emails text not null default '',
  updated_at timestamptz not null default now(),
  primary key (tenant_id, alert_type)
);
alter table public.alert_recipients enable row level security;
create policy "Service role bypass" on public.alert_recipients for all to service_role using (true);

insert into public.alert_recipients (tenant_id, alert_type, enabled, to_emails)
select tenant_id, alert_type, true, string_agg(distinct emails, ', ')
from public.supplier_alert_settings
where enabled and emails <> ''
group by tenant_id, alert_type;
