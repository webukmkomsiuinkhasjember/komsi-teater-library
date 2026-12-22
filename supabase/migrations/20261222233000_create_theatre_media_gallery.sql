create table if not exists public.theatre_media (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  media_type text not null check (media_type in ('photo','poster','youtube')),
  media_path text,
  youtube_url text,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint theatre_media_source_check check (
    (media_type in ('photo','poster') and media_path is not null and youtube_url is null)
    or (media_type='youtube' and youtube_url is not null and media_path is null)
  )
);
create index if not exists theatre_media_public_order_idx on public.theatre_media(is_published,sort_order,created_at desc);
alter table public.theatre_media enable row level security;
drop policy if exists "Public can read published theatre media" on public.theatre_media;
create policy "Public can read published theatre media" on public.theatre_media for select to anon,authenticated using (is_published=true or coalesce((select auth.jwt()->'app_metadata'->>'role'),'') in ('admin','super_admin'));
drop policy if exists "Admins manage theatre media" on public.theatre_media;
create policy "Admins manage theatre media" on public.theatre_media for all to authenticated using (coalesce((select auth.jwt()->'app_metadata'->>'role'),'') in ('admin','super_admin')) with check (coalesce((select auth.jwt()->'app_metadata'->>'role'),'') in ('admin','super_admin'));
