create table public.mech_deployments (
 id uuid primary key default gen_random_uuid(),
 release_id uuid not null references public.mech_releases(id),
 platform text not null,
 label text not null,
 status text not null default 'registered' check(status in ('registered','active','revoked')),
 created_at timestamptz not null default now(),
 last_seen_at timestamptz
);
create table public.mech_usage_daily (
 deployment_id uuid not null references public.mech_deployments(id),
 usage_date date not null,
 requests bigint not null default 0 check(requests>=0),
 successes bigint not null default 0 check(successes>=0 and successes<=requests),
 primary key(deployment_id,usage_date)
);
alter table public.mech_deployments enable row level security;
alter table public.mech_usage_daily enable row level security;
create policy owner_deployments_read on public.mech_deployments for select to authenticated using(exists(select 1 from public.mech_releases r join public.mechs m on m.id=r.mech_id where r.id=release_id and m.operator_id=auth.uid()));
create policy owner_usage_read on public.mech_usage_daily for select to authenticated using(exists(select 1 from public.mech_deployments d where d.id=deployment_id));
revoke insert,update,delete on public.mech_deployments,public.mech_usage_daily from anon,authenticated;
grant select on public.mech_deployments,public.mech_usage_daily to authenticated;
-- Trusted execution service must authenticate deployment credentials and aggregate usage.
-- Do not record raw prompts, outputs or client confidential information here.
