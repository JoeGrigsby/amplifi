create table if not exists public.amplifi_account_data (
  account_id uuid primary key,
  profile jsonb,
  workspace jsonb,
  workspace_revision integer not null default 0 check (workspace_revision >= 0)
);

alter table public.amplifi_account_data enable row level security;
revoke all on public.amplifi_account_data from public, anon, authenticated;
grant select, insert, update on public.amplifi_account_data to service_role;
