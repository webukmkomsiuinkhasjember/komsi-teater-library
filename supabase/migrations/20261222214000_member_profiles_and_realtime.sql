create or replace function public.handle_new_theatre_profile()
returns trigger language plpgsql security definer set search_path = public
as $$
declare suggested_name text;
begin
  suggested_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Anggota KOMSI'
  );
  insert into public.profiles(id, display_name)
  values(new.id, suggested_name)
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_theatre_profile() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_theatre_profile on auth.users;
create trigger on_auth_user_created_theatre_profile after insert on auth.users
for each row execute function public.handle_new_theatre_profile();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='theatre_comments') then
      alter publication supabase_realtime add table public.theatre_comments;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='theatre_member_notifications') then
      alter publication supabase_realtime add table public.theatre_member_notifications;
    end if;
  end if;
end;
$$;
