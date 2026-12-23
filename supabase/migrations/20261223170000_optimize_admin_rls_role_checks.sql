-- Optimize admin role checks so JWT evaluation is cached per statement.
-- Keeps the existing admin/super_admin authorization boundary unchanged.

drop policy if exists "Admins can manage all comments" on public.theatre_comments;
create policy "Admins can manage all comments"
on public.theatre_comments
for all
to authenticated
using (
  coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin', 'super_admin')
)
with check (
  coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin', 'super_admin')
);

drop policy if exists "Admins can read all scripts" on public.theatre_scripts;
create policy "Admins can read all scripts"
on public.theatre_scripts
for select
to authenticated
using (
  coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin', 'super_admin')
);
