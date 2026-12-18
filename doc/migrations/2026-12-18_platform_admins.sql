-- Master admin sign-in: platform operator accounts, separate from every store's users (app_users).
-- Run on the dev database only; production needs this applied separately.
create table if not exists public.platform_admins (
  id              uuid primary key default gen_random_uuid(),
  email           text not null,
  password_hash   text,
  status          text not null default 'invited' check (status in ('invited', 'active', 'disabled')),
  failed_attempts integer not null default 0,
  locked_until    timestamptz,
  last_login_at   timestamptz,
  created_at      timestamptz not null default now()
);
create unique index if not exists platform_admins_email_key on public.platform_admins (lower(email));

create table if not exists public.platform_admin_tokens (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid not null references public.platform_admins (id),
  token_hash  text not null unique,
  purpose     text not null check (purpose in ('set_password', 'reset_password')),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

-- Only the server (service role) reads these tables; no policies means the public API keys get nothing.
alter table public.platform_admins enable row level security;
alter table public.platform_admin_tokens enable row level security;
