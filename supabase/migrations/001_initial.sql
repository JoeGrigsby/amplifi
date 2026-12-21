-- Development only; apply to a dedicated Supabase project.
create table public.operators (
 id uuid primary key references auth.users(id) on delete cascade,
 profile jsonb not null default '{}'
);
create table public.expertise_assets (
 id uuid primary key default gen_random_uuid(),
 operator_id uuid not null references public.operators(id),
 content jsonb not null default '{}'
);
create table public.mechs (
 id uuid primary key default gen_random_uuid(),
 operator_id uuid not null references public.operators(id),
 draft jsonb not null default '{}'
);
create table public.mech_releases (
 id uuid primary key default gen_random_uuid(),
 mech_id uuid not null references public.mechs(id),
 version integer not null check(version > 0),
 visibility text not null check(visibility in ('private','marketplace','enterprise')),
 listing jsonb not null default '{}',
 snapshot jsonb not null,
 published_at timestamptz not null default now(),
 unique(mech_id,version)
);
alter table public.operators enable row level security;
alter table public.expertise_assets enable row level security;
alter table public.mechs enable row level security;
alter table public.mech_releases enable row level security;
create policy own_profile on public.operators for all to authenticated using (id=auth.uid()) with check(id=auth.uid());
create policy own_assets on public.expertise_assets for all to authenticated using(operator_id=auth.uid()) with check(operator_id=auth.uid());
create policy own_mechs on public.mechs for all to authenticated using(operator_id=auth.uid()) with check(operator_id=auth.uid());
create policy own_releases_read on public.mech_releases for select to authenticated using(exists(select 1 from public.mechs m where m.id=mech_id and m.operator_id=auth.uid()));
-- Publication is intentionally server-only until validation and entitlement checks exist.
revoke insert,update,delete on public.mech_releases from anon,authenticated;
-- Public catalog exposes only deliberately selected listing fields, never snapshots.
create view public.marketplace_catalog as
select id,mech_id,version,published_at,listing->>'name' as name,
listing->>'purpose' as purpose,listing->>'license_terms' as license_terms,
listing->>'price' as price
from public.mech_releases where visibility='marketplace';
revoke all on public.marketplace_catalog from public,anon,authenticated;
grant select on public.marketplace_catalog to anon,authenticated;
