drop policy if exists "Members read own script submissions" on public.theatre_scripts;
create policy "Members read own script submissions"
on public.theatre_scripts for select to authenticated
using (
  created_by = (select auth.uid())
  and submission_status in ('pending','rejected','approved')
);
