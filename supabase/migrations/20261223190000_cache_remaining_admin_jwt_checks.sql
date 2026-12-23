-- Cache JWT role evaluation in RLS policies; preserve admin/super_admin access.
drop policy if exists "Admins manage categories" on public.theatre_categories;
create policy "Admins manage categories" on public.theatre_categories
for all to authenticated
using (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'))
with check (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'));

drop policy if exists "Admins delete scripts" on public.theatre_scripts;
create policy "Admins delete scripts" on public.theatre_scripts
for delete to authenticated
using (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'));

drop policy if exists "Admins insert scripts" on public.theatre_scripts;
create policy "Admins insert scripts" on public.theatre_scripts
for insert to authenticated
with check (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'));

drop policy if exists "Admins update scripts" on public.theatre_scripts;
create policy "Admins update scripts" on public.theatre_scripts
for update to authenticated
using (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'))
with check (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'));

drop policy if exists "Admins can read views" on public.theatre_view_events;
create policy "Admins can read views" on public.theatre_view_events
for select to authenticated
using (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'));

drop policy if exists "Admins manage theatre media" on public.theatre_media;
create policy "Admins manage theatre media" on public.theatre_media
for all to authenticated
using (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'))
with check (coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'));

drop policy if exists "Public can read published theatre media" on public.theatre_media;
create policy "Public can read published theatre media" on public.theatre_media
for select to anon, authenticated
using (is_published = true or coalesce(((select auth.jwt()) -> 'app_metadata' ->> 'role'), '') in ('admin','super_admin'));
