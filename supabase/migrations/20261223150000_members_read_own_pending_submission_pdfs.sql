-- Let authenticated members preview only PDFs stored under their own pending-submission folder.
drop policy if exists "Members read own pending submission PDFs" on storage.objects;
create policy "Members read own pending submission PDFs"
on storage.objects for select to authenticated
using (
  bucket_id = 'theatre-submissions'
  and name like ('pending-submissions/' || (select auth.uid())::text || '/%')
);