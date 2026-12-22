drop policy if exists "Members can submit own scripts for review" on public.theatre_scripts;
create policy "Members can submit own scripts for review"
on public.theatre_scripts for insert to authenticated
with check (
  created_by = (select auth.uid())
  and is_published = false
  and submission_status = 'pending'
  and char_length(trim(title)) between 3 and 180
);
