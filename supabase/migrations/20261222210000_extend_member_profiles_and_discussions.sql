-- Extended member profiles, profile analytics and threaded discussions.
alter table public.theatre_comments add column if not exists author_id uuid references auth.users(id) on delete set null;
alter table public.theatre_comments add column if not exists parent_id uuid references public.theatre_comments(id) on delete cascade;
alter table public.theatre_comments add column if not exists updated_at timestamptz not null default now();

create table if not exists public.theatre_profile_views (
 id uuid primary key default gen_random_uuid(),
 profile_id uuid not null references auth.users(id) on delete cascade,
 visitor_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 check(visitor_id is null or visitor_id <> profile_id)
);
create index if not exists theatre_profile_views_profile_created_idx on public.theatre_profile_views(profile_id,created_at desc);
alter table public.theatre_profile_views enable row level security;
drop policy if exists "Public can record profile visits" on public.theatre_profile_views;
create policy "Public can record profile visits" on public.theatre_profile_views for insert to anon,authenticated with check(visitor_id is null or visitor_id=(select auth.uid()));
drop policy if exists "Members read own profile visits" on public.theatre_profile_views;
create policy "Members read own profile visits" on public.theatre_profile_views for select to authenticated using(profile_id=(select auth.uid()));
grant insert on public.theatre_profile_views to anon,authenticated;
grant select on public.theatre_profile_views to authenticated;

drop policy if exists "Members update own comments" on public.theatre_comments;
create policy "Members update own comments" on public.theatre_comments for update to authenticated using(author_id=(select auth.uid())) with check(author_id=(select auth.uid()));
drop policy if exists "Members insert comments" on public.theatre_comments;
create policy "Members insert comments" on public.theatre_comments for insert to authenticated with check(author_id=(select auth.uid()) and status='pending');
grant update(body,updated_at) on public.theatre_comments to authenticated;
grant insert(script_id,display_name,body,status,author_id,parent_id) on public.theatre_comments to authenticated;

drop policy if exists "Members upload own avatar" on storage.objects;
create policy "Members upload own avatar" on storage.objects for insert to authenticated with check(bucket_id='theatre-archive' and name like ('member-avatars/'||(select auth.uid())::text||'/%'));
drop policy if exists "Members update own avatar" on storage.objects;
create policy "Members update own avatar" on storage.objects for update to authenticated using(bucket_id='theatre-archive' and name like ('member-avatars/'||(select auth.uid())::text||'/%')) with check(bucket_id='theatre-archive' and name like ('member-avatars/'||(select auth.uid())::text||'/%'));
drop policy if exists "Members delete own avatar" on storage.objects;
create policy "Members delete own avatar" on storage.objects for delete to authenticated using(bucket_id='theatre-archive' and name like ('member-avatars/'||(select auth.uid())::text||'/%'));

create index if not exists theatre_comments_parent_idx on public.theatre_comments(parent_id);
create index if not exists theatre_comments_author_idx on public.theatre_comments(author_id);
