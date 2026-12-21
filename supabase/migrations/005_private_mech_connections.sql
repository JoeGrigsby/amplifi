create table if not exists public.amplifi_private_mech_connections (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.amplifi_account_data(account_id) on delete cascade,
  mech_id uuid not null,
  release_version integer not null check (release_version > 0),
  token_hash text not null unique,
  snapshot jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  revoked_at timestamptz
);

create index if not exists amplifi_connection_owner_mech
  on public.amplifi_private_mech_connections (account_id, mech_id, release_version);

alter table public.amplifi_private_mech_connections enable row level security;
revoke all on public.amplifi_private_mech_connections from public, anon, authenticated;
grant select, insert, update on public.amplifi_private_mech_connections to service_role;
