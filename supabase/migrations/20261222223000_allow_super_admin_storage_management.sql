alter policy "Admins upload theatre archive files" on storage.objects
with check (
  bucket_id = 'theatre-archive'
  and (select auth.jwt() -> 'app_metadata' ->> 'role') = any (array['admin','super_admin'])
);
alter policy "Admins update theatre archive files" on storage.objects
using (
  bucket_id = 'theatre-archive'
  and (select auth.jwt() -> 'app_metadata' ->> 'role') = any (array['admin','super_admin'])
)
with check (
  bucket_id = 'theatre-archive'
  and (select auth.jwt() -> 'app_metadata' ->> 'role') = any (array['admin','super_admin'])
);
alter policy "Admins delete theatre archive files" on storage.objects
using (
  bucket_id = 'theatre-archive'
  and (select auth.jwt() -> 'app_metadata' ->> 'role') = any (array['admin','super_admin'])
);
