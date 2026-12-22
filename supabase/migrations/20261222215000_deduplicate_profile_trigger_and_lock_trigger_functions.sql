drop trigger if exists on_auth_user_created_theatre_profile on auth.users;
drop function if exists public.handle_new_theatre_profile();

revoke execute on function public.create_theatre_member_profile() from public, anon, authenticated;
revoke execute on function public.notify_theatre_member_follow() from public, anon, authenticated;
revoke execute on function public.notify_theatre_script_like() from public, anon, authenticated;
