create table public.accounts (
 id uuid primary key references auth.users(id) on delete cascade
);
create table public.account_roles (
 account_id uuid not null references public.accounts(id) on delete cascade,
 role text not null check(role in ('operator','licensee','platform_admin')),
 primary key(account_id,role)
);
create table public.organizations (
 id uuid primary key default gen_random_uuid(),
 name text not null
);
create table public.organization_memberships (
 organization_id uuid not null references public.organizations(id) on delete cascade,
 account_id uuid not null references public.accounts(id) on delete cascade,
 role text not null check(role in ('operator','licensee','enterprise_admin')),
 primary key(organization_id,account_id,role)
);
alter table public.accounts enable row level security;
alter table public.account_roles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
create policy account_self on public.accounts for select to authenticated using(id=auth.uid());
create policy roles_self on public.account_roles for select to authenticated using(account_id=auth.uid());
create policy membership_self on public.organization_memberships for select to authenticated using(account_id=auth.uid());
create policy organization_member on public.organizations for select to authenticated using(exists(select 1 from public.organization_memberships m where m.organization_id=id and m.account_id=auth.uid()));
revoke insert,update,delete on public.accounts,public.account_roles,public.organizations,public.organization_memberships from anon,authenticated;
grant select on public.accounts,public.account_roles,public.organizations,public.organization_memberships to authenticated;
-- Trusted onboarding service must create accounts and grant ordinary roles after consent.
-- Admin grants require separately authorized server-side workflows.
-- Existing operator policies remain owner-scoped; role-aware enforcement and migration of existing users are pending.
