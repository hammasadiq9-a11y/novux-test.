-- Enforce per-user row ownership even if an older permissive policy exists.
-- Service-role server routes continue to work because service_role bypasses RLS.

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.leads enable row level security;
alter table public.deployments enable row level security;
alter table public.siteiq_reports enable row level security;

-- Profiles are readable by their owner. Plan and usage changes stay server-only.
drop policy if exists novux_owner_guard on public.profiles;
create policy novux_owner_guard on public.profiles
  as restrictive for all to public
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists novux_owner_access on public.profiles;
create policy novux_owner_access on public.profiles
  as permissive for select to authenticated
  using (id = (select auth.uid()));

revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;

-- Projects: each signed-in user can only access rows they own.
drop policy if exists novux_owner_guard on public.projects;
create policy novux_owner_guard on public.projects
  as restrictive for all to public
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists novux_owner_access on public.projects;
create policy novux_owner_access on public.projects
  as permissive for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.projects from public, anon, authenticated;
grant select, delete on public.projects to authenticated;

-- Saved leads: users can only read or modify their own saved leads.
drop policy if exists novux_owner_guard on public.leads;
create policy novux_owner_guard on public.leads
  as restrictive for all to public
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists novux_owner_access on public.leads;
create policy novux_owner_access on public.leads
  as permissive for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.leads from public, anon, authenticated;
grant select, insert, update, delete on public.leads to authenticated;

-- Deployment records are visible only to their owner.
drop policy if exists novux_owner_guard on public.deployments;
create policy novux_owner_guard on public.deployments
  as restrictive for all to public
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists novux_owner_access on public.deployments;
create policy novux_owner_access on public.deployments
  as permissive for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.deployments from public, anon, authenticated;
grant select on public.deployments to authenticated;

-- SiteIQ reports inherit ownership from their parent project.
drop policy if exists novux_owner_guard on public.siteiq_reports;
create policy novux_owner_guard on public.siteiq_reports
  as restrictive for all to public
  using (
    exists (
      select 1 from public.projects p
      where p.id = siteiq_reports.project_id
        and p.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.projects p
      where p.id = siteiq_reports.project_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists novux_owner_access on public.siteiq_reports;
create policy novux_owner_access on public.siteiq_reports
  as permissive for select to authenticated
  using (
    exists (
      select 1 from public.projects p
      where p.id = siteiq_reports.project_id
        and p.user_id = (select auth.uid())
    )
  );

revoke all on public.siteiq_reports from public, anon, authenticated;
grant select on public.siteiq_reports to authenticated;

create index if not exists projects_user_id_created_at_idx
  on public.projects (user_id, created_at desc);
create index if not exists leads_user_id_idx
  on public.leads (user_id);
create index if not exists deployments_user_id_idx
  on public.deployments (user_id);
