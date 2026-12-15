-- An email address can have one account per store (was: one account across all stores).
-- Sign-in finds the account by email + password; when the same email and password belong to accounts in more than one
-- store, the person chooses which store to sign in to.
drop index if exists public.app_users_email_unique;
create unique index if not exists app_users_tenant_email_unique on public.app_users (tenant_id, lower(email));
