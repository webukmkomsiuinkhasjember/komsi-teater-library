-- Member social features adapted from KOMSI RUPA LIBRARY for theatre scripts.
alter table public.profiles add column if not exists bio text not null default '';
alter table public.profiles add column if not exists avatar_url text;
create table if not exists public.theatre_script_likes (
 id uuid primary key default gen_random_uuid(), script_id uuid not null references public.theatre_scripts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(), unique(script_id,user_id)
);
create table if not exists public.theatre_script_favorites (
 id uuid primary key default gen_random_uuid(), script_id uuid not null references public.theatre_scripts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(), unique(script_id,user_id)
);
create table if not exists public.theatre_member_follows (
 id uuid primary key default gen_random_uuid(), follower_id uuid not null references auth.users(id) on delete cascade,
 following_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now(),
 unique(follower_id,following_id), check(follower_id <> following_id)
);
create table if not exists public.theatre_member_notifications (
 id uuid primary key default gen_random_uuid(), recipient_id uuid not null references auth.users(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null,
 notification_type text not null check(notification_type in ('script_like','member_follow')),
 script_id uuid references public.theatre_scripts(id) on delete cascade, is_read boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.theatre_script_likes enable row level security;
alter table public.theatre_script_favorites enable row level security;
alter table public.theatre_member_follows enable row level security;
alter table public.theatre_member_notifications enable row level security;
drop policy if exists "Public can read script like counts" on public.theatre_script_likes;
create policy "Public can read script like counts" on public.theatre_script_likes for select to anon,authenticated using(true);
drop policy if exists "Members manage own script likes" on public.theatre_script_likes;
create policy "Members manage own script likes" on public.theatre_script_likes for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
drop policy if exists "Members read own favorites" on public.theatre_script_favorites;
create policy "Members read own favorites" on public.theatre_script_favorites for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists "Members manage own favorites" on public.theatre_script_favorites;
create policy "Members manage own favorites" on public.theatre_script_favorites for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
drop policy if exists "Public can read follow counts" on public.theatre_member_follows;
create policy "Public can read follow counts" on public.theatre_member_follows for select to anon,authenticated using(true);
drop policy if exists "Members manage own follows" on public.theatre_member_follows;
create policy "Members manage own follows" on public.theatre_member_follows for all to authenticated using(follower_id=(select auth.uid())) with check(follower_id=(select auth.uid()));
drop policy if exists "Members read own notifications" on public.theatre_member_notifications;
create policy "Members read own notifications" on public.theatre_member_notifications for select to authenticated using(recipient_id=(select auth.uid()));
drop policy if exists "Members update own notifications" on public.theatre_member_notifications;
create policy "Members update own notifications" on public.theatre_member_notifications for update to authenticated using(recipient_id=(select auth.uid())) with check(recipient_id=(select auth.uid()));
drop policy if exists "Public can read member profile cards" on public.profiles;
create policy "Public can read member profile cards" on public.profiles for select to anon,authenticated using(true);
drop policy if exists "Users can create own profile" on public.profiles;
create policy "Users can create own profile" on public.profiles for insert to authenticated with check(id=(select auth.uid()));
grant select on public.theatre_script_likes,public.theatre_member_follows,public.profiles to anon,authenticated;
grant select,insert,delete on public.theatre_script_likes,public.theatre_script_favorites,public.theatre_member_follows to authenticated;
grant select,update on public.theatre_member_notifications to authenticated;
grant update(id,display_name,bio,avatar_url,updated_at) on public.profiles to authenticated;
insert into public.profiles(id,display_name) select id,coalesce(raw_user_meta_data->>'display_name',split_part(email,'@',1)) from auth.users on conflict(id) do nothing;
create or replace function public.notify_theatre_script_like() returns trigger language plpgsql security definer set search_path=public as $$
declare owner_id uuid; begin select created_by into owner_id from public.theatre_scripts where id=new.script_id;
if owner_id is not null and owner_id<>new.user_id then insert into public.theatre_member_notifications(recipient_id,actor_id,notification_type,script_id) values(owner_id,new.user_id,'script_like',new.script_id); end if; return new; end; $$;
drop trigger if exists theatre_like_notification on theatre_script_likes;
create trigger theatre_like_notification after insert on public.theatre_script_likes for each row execute function public.notify_theatre_script_like();
create or replace function public.notify_theatre_member_follow() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into public.theatre_member_notifications(recipient_id,actor_id,notification_type) values(new.following_id,new.follower_id,'member_follow'); return new; end; $$;
drop trigger if exists theatre_follow_notification on theatre_member_follows;
create trigger theatre_follow_notification after insert on public.theatre_member_follows for each row execute function public.notify_theatre_member_follow();
create or replace function public.create_theatre_member_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into public.profiles(id,display_name) values(new.id,coalesce(new.raw_user_meta_data->>'display_name',split_part(new.email,'@',1))) on conflict(id) do nothing; return new; end; $$;
drop trigger if exists create_theatre_member_profile_after_signup on auth.users;
create trigger create_theatre_member_profile_after_signup after insert on auth.users for each row execute function public.create_theatre_member_profile();
revoke all on function public.notify_theatre_script_like(),public.notify_theatre_member_follow(),public.create_theatre_member_profile() from public,anon,authenticated;
