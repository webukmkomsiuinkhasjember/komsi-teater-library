-- Require authenticated members for community script submissions and their PDF uploads.
drop policy if exists "Public can submit scripts for review" on public.theatre_scripts;
drop policy if exists "Public can upload submission PDFs" on storage.objects;

create policy "Members upload own submission PDFs"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'theatre-archive'
  and name like ('community-submissions/' || (select auth.uid())::text || '/%')
  and (metadata ->> 'mimetype') = 'application/pdf'
);
