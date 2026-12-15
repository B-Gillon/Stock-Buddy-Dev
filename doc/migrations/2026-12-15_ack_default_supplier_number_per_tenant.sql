-- Acknowledgement is on by default for new suppliers.
-- Supplier numbers only have to be unique within a store (the seed supplier "seed01" is created for every new install).
-- Applied to the dev Supabase project on 2026-12-15 (migration name: ack_default_and_supplier_number_per_tenant).
alter table public.supplier_transmission_settings alter column ack_required set default true;
alter table public.suppliers drop constraint suppliers_supplier_number_key;
alter table public.suppliers add constraint suppliers_tenant_supplier_number_key unique (tenant_id, supplier_number);
