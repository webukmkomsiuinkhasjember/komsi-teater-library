-- Keep unreviewed community PDFs private until an administrator approves publication.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('theatre-submissions', 'theatre-submissions', false, 20971520, array['application/pdf'])
on conflict (id) do update
set public = false, file_size_limit = 20971520, allowed_mime_types = array['application/pdf'];

drop policy if exists "Members upload own submission PDFs" on storage.objects;
drop policy if exists "Admins read pending submission PDFs" on storage.objects;
drop policy if exists "Admins delete pending submission PDFs" on storage.objects;

create policy "Members upload own submission PDFs"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'theatre-submissions'
  and name like ('community-submissions/' || (select auth.uid())::text || '/%')
  and (metadata ->> 'mimetype') = 'application/pdf'
);

create policy "Admins read pending submission PDFs"
on storage.objects for select to authenticated
using (
  bucket_id = 'theatre-submissions'
  and coalesce((select auth.jwt() -> 'app_metadata' ->> 'role'), '') in ('admin', 'super_admin')
);

create policy "Admins delete pending submission PDFs"
on storage.objects for delete to authenticated
using (
  bucket_id = 'theatre-submissions'
  and coalesce((select auth.jwt() -> 'app_metadata' ->> 'role'), '') in ('admin', 'super_admin')
);
